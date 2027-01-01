#!/usr/bin/env node
// First-time setup in one command: website, Discord, database and hosting panel.
//
// Every part is checked and saved before the next one starts. There is no progress file: what is
// complete is read from .env and the database, so running it again continues where it stopped, also
// when some of the settings were made with environment:<category> or by hand.
if (require.main === module) require('./service-account')({ write: true });
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { parseEnv } = require('../src/envFile');
const { databaseConfig } = require('../src/database/config');
const { isLoopbackHost } = require('../src/database/mysqlOptions');
const { readOptionalEnvFile, replaceEnvFile, updateEnv, withEnvLock } = require('./env-file');
const { categories, databaseFields } = require('./env-settings');
const { createPrompts } = require('./panel-prompts');
const { askSetting, initializeDatabase, legacyPlaceholder, newSecret } = require('./setup-env');
const { translator } = require('./setup-text');

const exampleFile = path.join(__dirname, '..', '.env.example');
const envFile = path.resolve('.env');
const isOn = (value) => /^(1|true|yes|on)$/i.test(value ?? '');
const field = (category, key, changes) => ({ ...(databaseFields[category] || categories[category].fields).find((item) => item.key === key), ...changes });

// Why Dash cannot listen on this port, or nothing when it can. Windows lets a program take 127.0.0.1
// while another one listens on every address, so both are tried.
async function portProblem(port) {
  for (const host of ['127.0.0.1', undefined]) {
    const code = await new Promise((resolve) => {
      const server = net.createServer().once('error', (error) => resolve(error.code));
      server.listen(port, host, () => server.close(() => resolve('')));
    });
    // Linux keeps the ports below 1024 for root, and Dash runs under its own account.
    if (code) return code === 'EACCES' ? 'The system does not let Dash use port {port}. Choose one from 1024 to 65535.' : 'Port {port} is already in use. If that is Dash itself, stop it first. Otherwise choose another port.';
  }
  return '';
}

// The three ways to sign in, in the order they are offered.
const JOIN = 0;
const MEMBERS = 1;
const OPEN = 2;

// Written out instead of left to the automatic rules, so .env says who may sign in.
const signInRules = (rule, { DISCORD_TERMS_ROLE_ID: role } = {}) => ({
  DISCORD_REQUIRE_GUILD: String(rule !== OPEN), DISCORD_AUTO_JOIN: String(rule === JOIN), DISCORD_REQUIRE_ROLE: String(rule !== OPEN && Boolean(role)),
});
// Names come from Discord and are printed in a terminal.
const plain = (name) => String(name).replace(/[\x00-\x1f\x7f-\x9f]/g, ' ').trim();
// The same letter can be stored in two ways, and a role may be entered with or without its @.
const roleName = (name) => plain(name).normalize('NFC').replace(/^@/, '').toLowerCase();

class Setup {
  constructor(prompts) {
    this.prompts = prompts;
    // Loading src/env for the panel puts the settings of that moment into process.env.
    this.environment = { ...process.env };
    this.defaults = parseEnv(fs.readFileSync(exampleFile, 'utf8'));
    this.load();
    this.t = translator(this.values.DASH_DEFAULT_LANGUAGE);
  }

  load() {
    this.original = readOptionalEnvFile(envFile);
    this.values = { ...parseEnv(this.original ?? '') };
    if (this.values.SESSION_SECRET === legacyPlaceholder) this.values.SESSION_SECRET = '';
  }

  async save(changes, before) {
    this.prompts.assertActive?.();
    await withEnvLock(envFile, async () => {
      if (readOptionalEnvFile(envFile) !== this.original) throw new Error(this.t('.env changed during setup. Run the wizard again.'));
      await before?.();
      const base = this.original ?? fs.readFileSync(exampleFile, 'utf8');
      const secret = this.values.SESSION_SECRET ? {} : { SESSION_SECRET: newSecret() };
      replaceEnvFile(envFile, this.original, updateEnv(base, { ...secret, ...changes }));
    });
    this.load();
  }

  heading(number, title) {
    console.log(`\n[${number}/4] ${this.t(title)}`);
  }

  done(text, values) {
    console.log(`✓ ${this.t(text, values)}`);
  }

  ask(item, values = this.values) {
    return askSetting(this.prompts, item, values, this.defaults, this.t);
  }

  async choose(question, options, fallback = 0) {
    console.log(this.t(question));
    options.forEach((text, index) => console.log(`  ${index + 1}. ${this.t(text)}`));
    for (;;) {
      const answer = String(await this.prompts.ask(`${this.t('Your choice')} (${fallback + 1}): `)).trim();
      if (!answer) return fallback;
      if (/^\d+$/.test(answer) && options[Number(answer) - 1]) return Number(answer) - 1;
      console.log(this.t('Choose a listed number.'));
    }
  }

  // Runs setup-check.js with settings that are not saved yet. Its own process reads them exactly
  // like Dash will, and this one never holds on to settings from an earlier answer.
  check(section, changes = {}) {
    return new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(__dirname, 'setup-check.js'), '--json', section], {
        env: { ...this.environment, ...changes, DASH_DEFAULT_LANGUAGE: this.language }, stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true,
      });
      const { signal } = this.prompts;
      const stop = () => child.kill();
      signal?.addEventListener('abort', stop, { once: true });
      let output = '';
      child.stdout.on('data', (data) => { output += data; });
      child.once('error', reject);
      child.once('close', (code) => {
        signal?.removeEventListener('abort', stop);
        try {
          this.prompts.assertActive?.();
          // The code is null when the system ended the process, for example without free memory.
          if (code !== 0) throw new Error('The settings could not be checked.');
          resolve(JSON.parse(output)[section]);
        } catch (error) { reject(error); }
      });
    });
  }

  async chooseLanguage() {
    this.language = this.values.DASH_DEFAULT_LANGUAGE;
    if (this.language) return;
    console.log('語言 / Language\n  1. 繁體中文\n  2. English');
    for (;;) {
      const answer = String(await this.prompts.ask('(1): ')).trim() || '1';
      this.language = { 1: 'zh-TW', 2: 'en-US' }[answer];
      if (this.language) break;
      console.log('請輸入 1 或 2 / Enter 1 or 2');
    }
    this.t = translator(this.language);
  }

  async website() {
    this.heading(1, 'Website');
    const { values } = this;
    if (values.NODE_ENV === 'production' && /^https:/i.test(values.APP_URL) && !isOn(values.ALLOW_DEV_LOGIN) && values.SESSION_SECRET) {
      return this.done('Already set: {value}', { value: values.APP_URL });
    }
    const address = await this.ask(field('app', 'APP_URL', {
      label: 'Public address of the site, for example https://dash.example.com',
      required: true, clear: false, fallback: undefined,
      validate: (value) => {
        const origin = categories.app.fields.find(({ key }) => key === 'APP_URL').validate(value);
        if (!origin.startsWith('https:') && !isLoopbackHost(new URL(origin).hostname)) throw new Error('Use an https:// address. Discord sign-in does not work without HTTPS.');
        return origin;
      },
    }));
    const changes = {
      APP_URL: address ?? values.APP_URL, NODE_ENV: 'production', ALLOW_DEV_LOGIN: 'false',
      ...(values.DASH_DEFAULT_LANGUAGE ? {} : { DASH_DEFAULT_LANGUAGE: this.language }),
    };
    let port = values.PORT || this.defaults.PORT;
    for (let problem; (problem = await portProblem(Number(port)));) {
      console.log(this.t(problem, { port }));
      port = await this.ask(field('app', 'PORT', { label: 'Port for Dash' }), { PORT: port }) ?? port;
    }
    if (port !== values.PORT) changes.PORT = port;
    await this.save(changes);
    this.done('Saved. Production mode is on and a session key was generated.');
  }

  async discord() {
    this.heading(2, 'Discord sign-in');
    const { values } = this;
    const hasClient = Boolean(values.DISCORD_CLIENT_ID && values.DISCORD_CLIENT_SECRET);
    const hasRules = Boolean(values.DISCORD_REQUIRE_GUILD || (values.DISCORD_GUILD_ID && values.DISCORD_BOT_TOKEN));
    if (hasClient && hasRules) return this.done('Already set.');
    if (!hasClient) await this.discordClient();
    if (!hasRules) await this.discordRules();
  }

  async discordClient() {
    const redirect = this.values.DISCORD_REDIRECT_URI || `${this.values.APP_URL.replace(/\/+$/, '')}/auth/discord/callback`;
    console.log(this.t('1. Create an application at https://discord.com/developers/applications\n2. Under OAuth2, add this address to Redirects and save:\n   {url}\n3. Copy the Client ID and Client Secret from the same page.', { url: redirect }));
    const answers = {};
    for (;;) {
      await this.askRequired('discord', 'DISCORD_CLIENT_ID', answers);
      await this.askRequired('discord', 'DISCORD_CLIENT_SECRET', answers);
      const [client] = await this.check('discord', { ...answers, ...signInRules(OPEN) });
      this.show([client]);
      if (client.status !== 'fail') break;
      delete answers.DISCORD_CLIENT_SECRET;
    }
    await this.save(answers);
  }

  async discordRules() {
    const answers = { DISCORD_GUILD_ID: this.values.DISCORD_GUILD_ID, DISCORD_BOT_TOKEN: this.values.DISCORD_BOT_TOKEN, DISCORD_TERMS_ROLE_ID: this.values.DISCORD_TERMS_ROLE_ID };
    let rule = 0;
    for (;;) {
      rule = await this.choose('Who may sign in?', [
        'Everyone, and Dash adds them to your Discord server (needs a bot)',
        'Only people who are already in your Discord server (needs a bot)',
        'Any Discord account, without a server. One person can use several accounts to claim resources again',
      ], rule);
      if (rule === OPEN) break;
      const permissions = rule === JOIN ? 1 : 0; // 1 is Create Invite, which adding people needs.
      console.log(this.t('1. Open this address and invite the bot to your server:\n   {url}\n2. On the Bot page of the same application, choose Reset Token and copy the token.', {
        url: `https://discord.com/oauth2/authorize?client_id=${this.values.DISCORD_CLIENT_ID}&scope=bot&permissions=${permissions}`,
      }));
      await this.discordServer(answers);
      const items = (await this.check('discord', { ...answers, ...signInRules(rule, answers) })).filter(({ part }) => part !== 'client');
      this.show(items);
      // Another answer cannot repair the Redirects, and the check at the end names them again.
      if (!items.some(({ status, part }) => status === 'fail' && part !== 'redirect')) break;
      console.log(this.t('Fix this in Discord and press Enter to keep an answer, or enter it again.'));
    }
    const changes = { ...(rule === OPEN ? {} : answers), ...signInRules(rule, answers) };
    if (rule === MEMBERS) {
      const invite = await this.ask(field('links', 'DISCORD_INVITE_URL', { label: 'Discord invite link for people who are not in the server yet (optional)', clear: false }));
      if (invite) changes.DISCORD_INVITE_URL = invite;
    }
    await this.save(changes);
    this.done('Saved.');
  }

  // The server and the role are looked up with the bot, because copying an ID needs Discord's developer mode.
  async discordServer(answers) {
    let found;
    for (;;) {
      await this.askRequired('discord', 'DISCORD_BOT_TOKEN', answers);
      found = await this.check('discord-servers', answers);
      if (found.servers?.length) break;
      console.log(`✗ ${found.problem || this.t('The bot is not in any Discord server yet. Invite it with the address above and press Enter.')}`);
    }
    const { servers } = found;
    const saved = Math.max(0, servers.findIndex(({ id }) => id === answers.DISCORD_GUILD_ID));
    const server = servers[servers.length > 1 ? await this.choose('Which Discord server?', servers.map(({ name }) => plain(name)), saved) : 0];
    if (servers.length === 1) this.done('Using the Discord server “{name}”, the only one the bot is in.', { name: plain(server.name) });
    answers.DISCORD_GUILD_ID = server.id;
    answers.DISCORD_TERMS_ROLE_ID = await this.ask({
      ...field('discord', 'DISCORD_TERMS_ROLE_ID'), label: 'Name or ID of a role people must have, for example for accepting your terms (optional)',
      validate: (value) => this.findRole(value, answers, plain(server.name)),
    }, answers) ?? answers.DISCORD_TERMS_ROLE_ID ?? '';
  }

  // The roles are read for every answer, because a missing one may have been created in the meantime.
  async findRole(value, answers, server) {
    const { roles, problem } = await this.check('discord-roles', answers);
    if (problem) throw new Error(problem);
    const matches = roles.filter(({ id, name }) => [id, roleName(name)].includes(roleName(value)));
    if (!matches.length) throw new Error(this.t('The server “{name}” has no such role. To use another server, invite the bot there, press Ctrl+C and run the setup again.', { name: server }));
    const usable = matches.filter((role) => role.usable);
    if (!usable.length) throw new Error('This role belongs to a bot or to everyone in the server, so it cannot be required.');
    if (usable.length > 1) throw new Error('Several roles have this name. Enter the ID of the role instead.');
    return usable[0].id;
  }

  async askRequired(category, key, answers) {
    answers[key] = await this.ask(field(category, key, { required: true, clear: false }), answers) ?? answers[key];
  }

  show(items) {
    for (const { status, text } of items) console.log(`${{ ok: '✓', fail: '✗' }[status] || '!'} ${text}`);
  }

  async database() {
    this.heading(3, 'Database');
    const [saved] = await this.check('database');
    // A new .env already names the default SQLite file, so only an existing database counts as set.
    if (['ready', 'unbound'].includes(saved.state)) return this.done('Already set.');
    if (saved.state === 'outdated') throw new Error(`${saved.text}\n${this.t('Back up this database, then run npm run db:init and start the setup again.')}`);
    const values = { ...this.values };
    for (;;) {
      const driver = await this.choose('Which database?', ['SQLite, a file on this computer. Right for most sites', 'MySQL 8.0.19 or MariaDB 10.6, or newer'], values.DATABASE_DRIVER === 'mysql' ? 1 : 0) ? 'mysql' : 'sqlite';
      const changes = { DATABASE_DRIVER: driver, DATABASE_AUTO_INIT: 'false' };
      if (driver === 'sqlite') changes.DATABASE_PATH = values.DATABASE_PATH || this.defaults.DATABASE_PATH;
      else {
        for (const [key, options] of [['MYSQL_HOST'], ['MYSQL_PORT'], ['MYSQL_DATABASE', { fallback: () => 'dash' }], ['MYSQL_USER', { fallback: () => 'dash' }], ['MYSQL_PASSWORD', { clear: false }]]) {
          const item = field('mysql', key, { required: false, ...options });
          changes[key] = await this.ask(item, values) ?? (values[key] || item.fallback?.() || this.defaults[key]);
        }
        changes.MYSQL_TLS = String(!isLoopbackHost(changes.MYSQL_HOST));
        changes.MYSQL_TLS_CA = values.MYSQL_TLS_CA || '';
        if (changes.MYSQL_TLS === 'true') {
          console.log(this.t('A MySQL server on another computer needs TLS with a certificate for its host name.'));
          changes.MYSQL_TLS_CA = await this.ask(field('mysql', 'MYSQL_TLS_CA'), values) ?? changes.MYSQL_TLS_CA;
        }
      }
      databaseConfig(changes);
      Object.assign(values, changes);
      const [{ state, text }] = await this.check('database', changes);
      if (state === 'outdated') {
        await this.save(changes); // db:init works on the saved database.
        throw new Error(`${text}\n${this.t('Back up this database, then run npm run db:init and start the setup again.')}`);
      }
      if (['foreign', 'unsupported', 'unreachable'].includes(state)) { console.log(`✗ ${text}`); continue; }
      const exists = ['ready', 'unbound'].includes(state);
      try {
        await this.save(changes, exists ? undefined : () => initializeDatabase({ ...changes, DASH_DEFAULT_LANGUAGE: this.language }, 'ignore'));
      } catch (error) {
        if (error.code !== 'DATABASE_NOT_CREATED' || error.stopped) throw error;
        console.log(`✗ ${this.t('The database could not be created. Fix the reason above, then choose again.')}`);
        continue;
      }
      return this.done(exists ? 'This database already holds a Dash site. Its data was kept.' : 'The database was created.');
    }
  }

  async panel() {
    this.heading(4, 'Hosting panel');
    const { values } = this;
    // Like src/env.js: once the common key is there, even empty, the older names no longer count, and
    // those of the other panel never do.
    const older = String(values.PANEL_PROVIDER || '').trim().toLowerCase() === 'pelican' ? 'PELICAN' : 'PTERODACTYL';
    const common = Object.hasOwn(values, 'PANEL_APPLICATION_API_KEY');
    const url = common ? values.PANEL_URL : values[`${older}_PANEL_URL`] || (older === 'PTERODACTYL' && values.PANEL_URL);
    const key = common ? values.PANEL_APPLICATION_API_KEY : values[`${older}_APPLICATION_API_KEY`];
    if (url && key) {
      return this.done('Already set: {value}', { value: url });
    }
    console.log(this.t('Create an Application API key in the admin area of Pterodactyl or Pelican. It must read nodes, allocations and Eggs, and read and write users and servers. Pterodactyl also needs to read locations, and version 1.x nests as well.'));
    const result = await require('./migrate-panel').main(['--start-on-completion', isOn(values.PANEL_SERVER_START_ON_COMPLETION || 'true') ? 'true' : 'false'], { prompts: this.prompts, setup: true, t: this.t });
    if (!result) return false;
    this.done('Connected to {provider}: {url}', { provider: result.provider === 'pelican' ? 'Pelican' : 'Pterodactyl', url: result.panelUrl });
  }

  async run() {
    console.log('SCResDash');
    await this.chooseLanguage();
    console.log(this.t('Every part is saved when it is finished. Press Ctrl+C to stop, and run the same command to continue.'));
    await this.website();
    await this.discord();
    await this.database();
    if (await this.panel() === false) return;
    this.prompts.close();
    const check = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(__dirname, 'setup-check.js')], {
      env: { ...this.environment, DASH_DEFAULT_LANGUAGE: this.language }, stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true,
    });
    process.exitCode = await new Promise((resolve, reject) => check.once('error', reject).once('close', resolve));
    console.log(`\n${this.t('Run this again at any time to see what is left to do:')}\n  npm run setup:check`);
  }
}

async function main(args = process.argv.slice(2), options = {}) {
  if (args.length) {
    console.log(`Usage: npm run setup

Set up a new site: website address, Discord sign-in, database and hosting panel.
Finished parts are skipped, so run it again to continue. To change a setting later,
use npm run environment:setup.`);
    if (!['--help', '-h'].includes(args[0])) process.exitCode = 1;
    return;
  }
  if (!options.prompts && !(process.stdin.isTTY && process.stdout.isTTY)) throw new Error('請在終端機執行。/ Run this in a terminal.');
  process.umask(0o077);
  // The service gets its settings from .env. A variable that happens to be set in this terminal must
  // not hide what is saved there, neither here nor in the processes started from here.
  for (const key of Object.keys(parseEnv(fs.readFileSync(exampleFile, 'utf8')))) delete process.env[key];
  const prompts = options.prompts || createPrompts(process.stdin, process.stdout, '已停止，執行同一個指令會接著做。/ Setup stopped. Run the same command to continue.');
  const setup = new Setup(prompts);
  try { await setup.run(); } catch (error) { throw new Error(setup.t(error.message)); } finally { prompts.close(); }
}

if (require.main === module) main().catch((error) => {
  console.error(`[setup] ${error.message}`);
  process.exitCode = 1;
});

module.exports = { main };
