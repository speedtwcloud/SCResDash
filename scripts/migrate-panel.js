#!/usr/bin/env node
if (require.main === module) require('./service-account')();
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { setTimeout: sleep } = require('node:timers/promises');
const { createPrompts } = require('./panel-prompts');
const { updateEnv, withEnvLock } = require('./env-file');
const { panelAway, panelProblem, translator } = require('./setup-text');

const legacyKeys = [
  'PTERODACTYL_PANEL_URL', 'PTERODACTYL_APPLICATION_API_KEY',
  'PTERODACTYL_DEFAULT_LOCATION_ID', 'PTERODACTYL_SERVER_START_ON_COMPLETION',
  'PELICAN_PANEL_URL', 'PELICAN_APPLICATION_API_KEY', 'PELICAN_SERVER_START_ON_COMPLETION',
];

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
    console.log(`Usage: npm run environment:panel
       npm run environment:panel -- [--dry-run | --apply] [--non-interactive]
         [--url https://panel.example.com] [--key-env VARIABLE]
         [--location ID] [--start-on-completion true|false]

In a terminal, ask for the panel address and hidden Application API key, detect
its provider, request only relevant settings, and verify existing Dash data.
The final confirmation backs up and migrates the database, then replaces only panel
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
  if (!fs.existsSync(envPath)) throw new Error('There is no .env yet. Start with npm run setup.');
  const originalEnv = fs.readFileSync(envPath, 'utf8');
  const env = require('../src/env');
  const migration = require('../src/services/panelMigration');
  const prompts = interactive ? options.prompts || createPrompts() : null;
  // The first-time setup reports the outcome itself, in the language chosen there.
  const t = options.t || translator('en-US');
  let quiet = Boolean(options.setup);
  const report = (text) => { if (!quiet) console.log(`[environment:panel] ${text}`); };
  let apiKey = '';
  let applying = false;
  const wait = async (seconds) => {
    console.log(t('The panel is limiting requests. Continuing in {seconds} seconds.', { seconds }));
    // The prompts are closed while the settings are applied, which ends their signal as well.
    await sleep(seconds * 1000, undefined, { signal: applying ? undefined : prompts?.signal }).catch(() => {});
  };
  const assertActive = () => { if (!applying) prompts?.assertActive?.(); };
  try {
    let savedUrl = '';
    try { savedUrl = normalizeUrl(env.activePanel.panelUrl); } catch { /* No usable default. */ }
    let savedKey = env.activePanel.apiKey || '';
    let panelUrl;
    let detected;
    while (!detected) {
      panelUrl = '';
      apiKey = '';
      if (interactive && !url) {
        while (!panelUrl) {
          const answer = await prompts.ask(`${t('Panel address')}${savedUrl ? ` (${savedUrl})` : ''}: `);
          try { panelUrl = normalizeUrl(answer.trim() || savedUrl); } catch (error) { console.log(t(error.message)); }
        }
      } else panelUrl = normalizeUrl(url || savedUrl);
      if (keyEnv) apiKey = String(process.env[keyEnv] || '').trim();
      else if (interactive) {
        while (!apiKey) {
          apiKey = String(await prompts.secret(`${t('Application API Key')} (${savedKey ? '************' : t('hidden')}): `)).trim() || savedKey;
          if (!apiKey) console.log(t('An Application API key is required.'));
        }
      } else {
        if (panelUrl !== savedUrl) throw new Error('A different target address requires --key-env.');
        apiKey = savedKey;
      }
      if (!apiKey || /[\r\n]/.test(apiKey)) throw new Error('Provide a single-line Application API key.');
      report('Checking the Application API...');
      try { detected = await migration.inspectPanelSetup({ panelUrl, apiKey, wait, assertActive }); } catch (error) {
        if (!interactive || keyEnv) throw error;
        prompts.assertActive?.();
        console.log(panelProblem(error, t).replaceAll(apiKey, '[redacted]'));
        // Enter repeats the last answer, except for a key the panel turned down.
        savedUrl = panelUrl;
        savedKey = [401, 403].includes(error.statusCode) ? '' : apiKey;
      }
    }
    const config = { panelUrl, apiKey, wait, assertActive };
    report(`Detected: ${detected.provider} (${panelUrl})`);
    if (detected.provider === 'pterodactyl') {
      const ids = detected.locations.map((item) => Number(item.id));
      if (!ids.every((id) => Number.isSafeInteger(id) && id > 0)) throw new Error('Panel returned invalid Location IDs.');
      const savedId = env.activePanel.defaultLocationId;
      if (location === undefined && ids.length === 1 && [undefined, ids[0]].includes(savedId)) location = ids[0];
      if (interactive && location === undefined) {
        const defaultId = savedId ?? ids[0];
        for (const item of detected.locations) console.log(`  Location ${item.id}: ${item.short || item.long || item.name || ''}`);
        while (location === undefined) {
          const answer = await prompts.ask(`${t('Default Location ID')} (${defaultId}): `);
          const selected = Number(answer.trim() || defaultId);
          if (ids.includes(selected)) location = selected;
          else console.log(t('Choose one of the listed Location IDs.'));
        }
      } else location = Number(location ?? savedId);
      if (Number.isNaN(location)) throw new Error('This panel has several Locations. Choose one with --location.');
      if (!ids.includes(Number(location))) throw new Error('The selected Location ID is not available on this panel.');
    } else if (location !== undefined) throw new Error('Pelican does not use a default Location ID. Remove --location.');
    if (interactive && start === undefined) {
      while (start === undefined) {
        const answer = await prompts.ask(`Start new servers after installation? (${env.activePanel.startOnCompletion === false ? 'no' : 'yes'}) [y/n]: `);
        try { start = answerBoolean(answer, env.activePanel.startOnCompletion !== false); } catch (error) { console.log(error.message); }
      }
    }
    start ??= env.activePanel.startOnCompletion !== false;
    const plan = await migration.prepareMigration(env.database, config, env.branding.name);
    if (plan.config.provider !== detected.provider) throw new Error('Panel type changed during setup. Run the wizard again.');
    // Only a site with nothing to lose is set up without another question.
    const nothingToLose = plan.empty && !plan.clearsCatalog;
    if (!nothingToLose) quiet = false;
    report(`Verified accounts: ${plan.users.length}; account updates: ${plan.users.filter((item) => item.update).length}; verified servers: ${plan.servers.length}.`);
    if (plan.empty) report('This Dash has no members or servers yet, so there is nothing to migrate.');
    const rootAdmins = plan.users.filter((item) => item.rootAdmin).length;
    if (rootAdmins) report(`Root admins to link without profile updates: ${rootAdmins}.`);
    report(`Start on completion: ${start}${detected.provider === 'pterodactyl' ? `; Location ID: ${location}` : ''}.`);
    if (plan.clearsCatalog) report('Old node/Egg catalog will be cleared. Sync it in Dash admin after migration.');
    if (dryRun || (!interactive && !apply)) {
      report('Read-only preflight passed. Nothing was changed. Use --apply to save after stopping Dash.');
      return;
    }
    if (!apply && !(options.setup && nothingToLose)) {
      const confirmed = await prompts.ask(`${t(plan.empty ? 'Save the panel settings?' : 'Stop ALL Dash processes before continuing. Back up, migrate and save panel settings?')} [y/N]: `);
      if (!['y', 'yes'].includes(confirmed.trim().toLowerCase())) {
        console.log(`[environment:panel] ${t('Cancelled. No settings or data were changed.')}`);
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
    await withEnvLock(envPath, async () => {
      if (fs.readFileSync(envPath, 'utf8') !== originalEnv) throw new Error('.env changed during preflight; run again.');
      const databaseDirectory = env.database.driver === 'mysql' ? path.resolve('data') : path.dirname(env.database.path);
      const directory = path.join(databaseDirectory, 'backups', `panel-${new Date().toISOString().replace(/[:.]/g, '-')}-${crypto.randomBytes(4).toString('hex')}`);
      fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
      fs.writeFileSync(path.join(directory, '.env'), originalEnv, { flag: 'wx', mode: 0o600 });
      const temporaryEnv = `${envPath}.panel-${crypto.randomUUID()}.tmp`;
      try {
        fs.writeFileSync(temporaryEnv, newEnv, { flag: 'wx', mode: 0o600 });
        report(`Backup: ${directory}`);
        applying = true;
        await migration.applyMigration(env.database, plan, directory);
        applying = false;
        if (fs.readFileSync(envPath, 'utf8') !== originalEnv) throw new Error(`Database migrated but .env changed. Keep Dash stopped; set PANEL_PROVIDER=${plan.config.provider} and its URL/key, or restore the backup.`);
        try { fs.renameSync(temporaryEnv, envPath); } catch {
          throw new Error(`Database migrated but .env could not be replaced. Keep Dash stopped; set PANEL_PROVIDER=${plan.config.provider} and its URL/key, or restore the backup.`);
        }
      } finally {
        fs.rmSync(temporaryEnv, { force: true });
      }
    });
    report('Setup complete. Common PANEL_* settings saved; legacy provider settings removed. Passwords, balances and quotas were preserved.');
    if (plan.catalogChanged) report('Sessions and pending initial credentials were cleared for the new panel binding.');
    report('Restart Dash; sync and review nodes/Eggs if the panel binding changed.');
    report('Update any service/Docker environment overrides to match the common PANEL_* settings too.');
    return { provider: detected.provider, panelUrl };
  } catch (error) {
    const message = panelAway(error) ? panelProblem(error, t) : String(error.message);
    const safeMessage = apiKey ? message.replaceAll(apiKey, '[redacted]') : message;
    const recovery = applying ? '\n[environment:panel] Keep Dash stopped. Some panel updates may have been applied. Resolve the error and rerun.' : '';
    throw new Error(safeMessage + recovery);
  } finally { prompts?.close(); }
}

if (require.main === module) main().catch((error) => {
  console.error(`[environment:panel] ${error.message}`);
  process.exitCode = 1;
});

module.exports = { main, updateEnv, normalizeUrl };
