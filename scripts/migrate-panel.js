#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createPrompts } = require('./panel-prompts');

const legacyKeys = [
  'PTERODACTYL_PANEL_URL', 'PTERODACTYL_APPLICATION_API_KEY',
  'PTERODACTYL_DEFAULT_LOCATION_ID', 'PTERODACTYL_SERVER_START_ON_COMPLETION',
  'PELICAN_PANEL_URL', 'PELICAN_APPLICATION_API_KEY', 'PELICAN_SERVER_START_ON_COMPLETION',
];

function updateEnv(text, values, removeKeys = []) {
  const newline = text.includes('\r\n') ? '\r\n' : '\n';
  const pending = new Map(Object.entries(values));
  const removed = new Set(removeKeys);
  const encode = (value) => {
    const raw = String(value);
    if (/[\r\n]/.test(raw)) throw new Error('Invalid multiline environment value.');
    return /^["']|["']$/.test(raw) ? `"${raw}"` : raw;
  };
  const lines = text.split(/\r?\n/).flatMap((line) => {
    const key = line.match(/^\s*([A-Z_0-9]+)\s*=/)?.[1];
    if (removed.has(key)) return [];
    if (!Object.hasOwn(values, key)) return [line];
    if (!pending.has(key)) return [];
    pending.delete(key);
    if (/[\r\n]/.test(String(values[key]))) throw new Error(`Invalid multiline value for ${key}.`);
    return [`${key}=${encode(values[key])}`];
  });
  while (lines.at(-1) === '') lines.pop();
  for (const [key, value] of pending) {
    if (/[\r\n]/.test(String(value))) throw new Error(`Invalid multiline value for ${key}.`);
    lines.push(`${key}=${encode(value)}`);
  }
  return lines.join(newline) + newline;
}

function normalizeUrl(value) {
  const address = String(value || '').trim().replace(/\/+$/, '');
  if (!address || /[\r\n]/.test(address)) throw new Error('Enter a panel address such as https://panel.example.com.');
  let parsed;
  try { parsed = new URL(address); } catch { throw new Error('Enter a valid panel address such as https://panel.example.com.'); }
  if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash || !['', '/'].includes(parsed.pathname)) {
    throw new Error('Use the HTTP(S) panel root address without credentials, path, query or fragment.');
  }
  return parsed.origin;
}

function answerBoolean(value, fallback) {
  const normalized = String(value).trim().toLowerCase();
  if (!normalized) return fallback;
  if (['y', 'yes', 'true', '1'].includes(normalized)) return true;
  if (['n', 'no', 'false', '0'].includes(normalized)) return false;
  throw new Error('Enter yes or no.');
}

async function main(args = process.argv.slice(2), options = {}) {
  if (args.includes('--help') || args.includes('-h')) {
    console.log(`Usage: npm run panel:setup
       npm run panel:migrate -- [--dry-run | --apply] [--non-interactive]
         [--url https://panel.example.com] [--key-env VARIABLE]
         [--location ID] [--start-on-completion true|false]

In a terminal, ask for the panel address and hidden Application API key, detect
its provider, request only relevant settings, and verify existing Dash data.
The final confirmation backs up and migrates SQLite, then replaces only panel
settings in .env with common PANEL_* fields. Stop all Dash processes first.
--dry-run never writes. --apply skips final confirmation. Non-terminal use
requires --non-interactive and a configured key or --key-env (a variable NAME).
Migrate the hosting panel itself first. This tool does not move hosted servers.`);
    return;
  }
  let apply = false, dryRun = false, nonInteractive = false, url, keyEnv, location, start;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--apply') apply = true;
    else if (arg === '--dry-run') dryRun = true;
    else if (arg === '--non-interactive') nonInteractive = true;
    else if (['--url', '--key-env', '--location', '--start-on-completion'].includes(arg)) {
      const value = args[++index];
      if (!value || value.startsWith('--')) throw new Error(`Missing value for ${arg}.`);
      if (arg === '--url') url = value;
      else if (arg === '--key-env') keyEnv = value;
      else if (arg === '--location') location = value;
      else start = answerBoolean(value);
    } else throw new Error(`Unknown argument: ${arg}`);
  }
  if (apply && dryRun) throw new Error('Choose --apply or --dry-run.');
  if (keyEnv && !/^[A-Za-z_][A-Za-z_0-9]*$/.test(keyEnv)) throw new Error('Invalid --key-env variable name.');
  const interactive = !nonInteractive && Boolean(options.prompts || (process.stdin.isTTY && process.stdout.isTTY));
  if (!interactive && !nonInteractive) throw new Error('Use a terminal for the setup wizard, or pass --non-interactive for automation.');
  const envPath = path.resolve('.env');
  if (!fs.existsSync(envPath)) throw new Error('Create .env and initialize Dash with npm run setup first.');
  const originalEnv = fs.readFileSync(envPath, 'utf8');
  const env = require('../src/env');
  const migration = require('../src/services/panelMigration');
  const prompts = interactive ? options.prompts || createPrompts() : null;
  let apiKey = '';
  try {
    let existingUrl = '';
    try { existingUrl = normalizeUrl(env.activePanel.panelUrl); } catch { /* No usable default. */ }
    let panelUrl;
    if (interactive && !url) {
      while (!panelUrl) {
        const answer = await prompts.ask(`Panel address (${existingUrl || 'not configured'}; Enter to keep): `);
        try { panelUrl = normalizeUrl(answer.trim() || existingUrl); } catch (error) { console.log(error.message); }
      }
    } else panelUrl = normalizeUrl(url || existingUrl);
    if (keyEnv) apiKey = String(process.env[keyEnv] || '').trim();
    else if (interactive) {
      const existingKey = env.activePanel.apiKey || '';
      while (!apiKey) {
        apiKey = String(await prompts.secret(`Application API Key (${existingKey ? '************; Enter to keep' : 'not configured; required'}; input hidden): `)).trim() || existingKey;
        if (!apiKey) console.log('An Application API key is required.');
      }
    } else {
      if (panelUrl !== existingUrl) throw new Error('A different target address requires --key-env.');
      apiKey = env.activePanel.apiKey;
    }
    if (!apiKey || /[\r\n]/.test(apiKey)) throw new Error('Provide a single-line Application API key.');
    console.log('[panel:setup] Checking the Application API...');
    const config = { panelUrl, apiKey };
    const detected = await migration.inspectPanelSetup(config);
    console.log(`[panel:setup] Detected: ${detected.provider} (${panelUrl})`);
    if (detected.provider === 'pterodactyl') {
      const ids = detected.locations.map((item) => Number(item.id));
      if (!ids.every((id) => Number.isSafeInteger(id) && id > 0)) throw new Error('Panel returned invalid Location IDs.');
      const defaultId = env.activePanel.defaultLocationId ?? ids[0];
      if (interactive && location === undefined) {
        for (const item of detected.locations) console.log(`  Location ${item.id}: ${item.short || item.long || item.name || ''}`);
        while (location === undefined) {
          const answer = await prompts.ask(`Default Location ID (${defaultId}; Enter to keep): `);
          const selected = Number(answer.trim() || defaultId);
          if (ids.includes(selected)) location = selected;
          else console.log('Choose one of the listed Location IDs.');
        }
      } else location = Number(location ?? env.activePanel.defaultLocationId ?? defaultId);
      if (!ids.includes(Number(location))) throw new Error('The selected Location ID is not available on this panel.');
    } else if (location !== undefined) throw new Error('Pelican does not use a default Location ID. Remove --location.');
    if (interactive && start === undefined) {
      while (start === undefined) {
        const answer = await prompts.ask(`Start new servers after installation? (${env.activePanel.startOnCompletion === false ? 'no' : 'yes'}; Enter to keep) [y/n]: `);
        try { start = answerBoolean(answer, env.activePanel.startOnCompletion !== false); } catch (error) { console.log(error.message); }
      }
    }
    start ??= env.activePanel.startOnCompletion !== false;
    const plan = await migration.prepareMigration(env.databasePath, config, env.branding.name);
    if (plan.config.provider !== detected.provider) throw new Error('Panel type changed during setup. Run the wizard again.');
    console.log(`[panel:setup] Verified accounts: ${plan.users.length}; account updates: ${plan.users.filter((item) => item.update).length}; verified servers: ${plan.servers.length}.`);
    console.log(`[panel:setup] Start on completion: ${start}${detected.provider === 'pterodactyl' ? `; Location ID: ${location}` : ''}.`);
    if (plan.catalogChanged) console.log('[panel:setup] Old node/Egg catalog will be cleared. Sync it in Dash admin after migration.');
    if (dryRun || (!interactive && !apply)) {
      console.log('[panel:setup] Read-only preflight passed. Nothing was changed. Use --apply to save after stopping Dash.');
      return;
    }
    if (!apply) {
      const confirmed = await prompts.ask('Stop ALL Dash processes before continuing. Back up, migrate and save panel settings? [y/N]: ');
      if (!['y', 'yes'].includes(confirmed.trim().toLowerCase())) {
        console.log('[panel:setup] Cancelled. No settings or data were changed.');
        return;
      }
    }
    prompts?.assertActive?.();
    prompts?.close();
    const values = {
      PANEL_PROVIDER: plan.config.provider, PANEL_URL: panelUrl, PANEL_APPLICATION_API_KEY: apiKey,
      PANEL_SERVER_START_ON_COMPLETION: String(start),
      ...(detected.provider === 'pterodactyl' ? { PANEL_DEFAULT_LOCATION_ID: Number(location) } : {}),
    };
    const newEnv = updateEnv(originalEnv, values, [...legacyKeys, ...(detected.provider === 'pelican' ? ['PANEL_DEFAULT_LOCATION_ID'] : [])]);
    const directory = path.join(path.dirname(env.databasePath), 'backups', `panel-${new Date().toISOString().replace(/[:.]/g, '-')}-${crypto.randomBytes(4).toString('hex')}`);
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(directory, '.env'), originalEnv, { flag: 'wx', mode: 0o600 });
    const temporaryEnv = `${envPath}.panel-${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(temporaryEnv, newEnv, { flag: 'wx', mode: 0o600 });
    console.log(`[panel:setup] Backup: ${directory}`);
    try {
      if (fs.readFileSync(envPath, 'utf8') !== originalEnv) throw new Error('.env changed during preflight; run again.');
      await migration.applyMigration(env.databasePath, plan, directory);
      if (fs.readFileSync(envPath, 'utf8') !== originalEnv) throw new Error(`Database migrated but .env changed. Keep Dash stopped; set PANEL_PROVIDER=${plan.config.provider} and its URL/key, or restore the backup.`);
      try { fs.renameSync(temporaryEnv, envPath); } catch {
        throw new Error(`Database migrated but .env could not be replaced. Keep Dash stopped; set PANEL_PROVIDER=${plan.config.provider} and its URL/key, or restore the backup.`);
      }
    } finally {
      if (fs.existsSync(temporaryEnv)) fs.unlinkSync(temporaryEnv);
    }
    console.log('[panel:setup] Setup complete. Common PANEL_* settings saved; legacy provider settings removed. Passwords, balances and quotas were preserved.');
    if (plan.catalogChanged) console.log('[panel:setup] Sessions and pending initial credentials were cleared for the new panel binding.');
    console.log('[panel:setup] Restart Dash; sync and review nodes/Eggs if the panel binding changed.');
    console.log('[panel:setup] Update any service/Docker environment overrides to match the common PANEL_* settings too.');
  } catch (error) {
    const message = String(error.message);
    throw new Error(apiKey ? message.replaceAll(apiKey, '[redacted]') : message);
  } finally { prompts?.close(); }
}

if (require.main === module) main().catch((error) => {
  console.error(`[panel:setup] ${error.message}`);
  console.error('[panel:setup] If applying failed, keep Dash stopped. Remote updates may be partial; resolve the error and rerun.');
  process.exitCode = 1;
});

module.exports = { main, updateEnv, normalizeUrl };
