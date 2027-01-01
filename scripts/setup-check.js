#!/usr/bin/env node
// Looks at a site's settings and says what is still missing. It changes nothing.
//
// The first-time setup runs single parts of it in a separate process (--json), so every answer is
// checked with the settings and code Dash itself would use, before it is saved.
if (require.main === module) require('./service-account')();
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');
const env = require('../src/env');
const db = require('../src/db');
const discord = require('../src/services/discord');
const discordCheck = require('../src/services/discordCheck');
const loginSettings = require('../src/services/loginSettings');
const { panelRequest } = require('../src/services/panelRequest');
const { openDatabase, tableNames } = require('../src/database');
const { isLoopbackHost } = require('../src/database/mysqlOptions');
const { panelAway, panelProblem, translator } = require('./setup-text');
const { version } = require('../package.json');

// The documents of the installed version, so they match what this site runs.
const DOCS = `https://github.com/speedtwcloud/SCResDash/blob/v${version}/docs`;
const GUIDES = {
  service: ['setup/service.md', 'SETUP.en.md#3-start-dash-as-a-service'],
  webserver: ['setup/webserver.md', 'SETUP.en.md#4-set-up-https'],
  firstLogin: ['setup/first-login.md', 'SETUP.en.md#5-sign-in-and-open-the-site'],
  release: ['RELEASE.md', 'SETUP.en.md#updates'],
};
const guide = (name) => `${DOCS}/${GUIDES[name][env.branding.defaultLanguage === 'en-US' ? 1 : 0]}`;
const MARKS = { ok: '✓', warn: '!', fail: '✗', unknown: '?', todo: '○' };
const t = translator(env.branding.defaultLanguage);
const item = (status, text, values, fix) => ({ status, text: t(text, values), ...(fix ? { fix } : {}) });
const settings = (category) => `npm run environment:${category}`;

function checkWebsite() {
  const items = [];
  const setup = 'npm run setup';
  items.push(env.isProduction ? item('ok', 'Production mode')
    : item('fail', 'NODE_ENV is {mode}, not production.', { mode: env.nodeEnv }, setup));
  if (!env.isProduction && env.allowDevLogin) items.push(item('warn', 'The shared demo sign-in is switched on (ALLOW_DEV_LOGIN).', {}, setup));

  const address = URL.canParse(env.appUrl) ? new URL(env.appUrl) : null;
  if (address?.protocol === 'https:') items.push(item('ok', 'Public address: {url}', { url: env.appUrl }));
  else if (address && isLoopbackHost(address.hostname)) items.push(item('warn', 'The address {url} only works on this computer.', { url: env.appUrl }, setup));
  else items.push(item('fail', 'The public address {url} must start with https://. Signing in does not work without it.', { url: env.appUrl }, setup));

  const secret = process.env.SESSION_SECRET || '';
  if (secret.length < 32 || secret.startsWith('change-me')) items.push(item('fail', 'SESSION_SECRET is missing or too short, so a restart signs everyone out.', {}, settings('app')));

  if (isLoopbackHost(env.listenHost)) items.push(item('ok', 'Port {port} only accepts connections from this computer.', { port: env.port }));
  else items.push(item('warn', 'Port {port} accepts connections from other computers. Block it in the firewall, or set LISTEN_HOST to 127.0.0.1 when the web server runs here.', { port: env.port }, settings('app')));

  if (process.platform !== 'win32') {
    const file = path.resolve('.env');
    if (fs.existsSync(file) && fs.statSync(file).mode & 0o077) items.push(item('warn', 'Other accounts on this computer can read .env.', {}, 'chmod 600 .env'));
  }
  return items;
}

// Somebody is waiting for the answer, so a short rate limit is waited out instead of reported.
async function askDiscord(request, refused) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return { value: await request({ timeoutMs: 5000 }) };
    } catch (error) {
      if (error.kind !== 'rate_limited' || error.retryAfter > 5 || attempt === 3) return discordCheck.failure(error, refused);
      await sleep(error.retryAfter * 1000);
    }
  }
}

// For the setup: the servers the bot is in.
async function discordServers() {
  const { value, reason } = await askDiscord(discord.fetchBotGuilds);
  if (reason === 'token_invalid') return { problem: t('Discord does not accept this bot token. Reset it on the Bot page and copy the new one.') };
  if (reason) return { problem: t('The bot’s servers could not be read: {reason}. Press Enter to try again.', { reason: t(discordCheck.LOG_REASONS[reason]) }) };
  return { servers: value.map(({ id, name }) => ({ id, name })) };
}

// For the setup: the roles of the server in DISCORD_GUILD_ID.
async function discordRoles() {
  const { value, reason } = await askDiscord(discord.fetchGuild, { not_found: 'bot_not_in_guild', forbidden: 'bot_not_in_guild' });
  if (reason === 'token_invalid') return { problem: t('The bot token no longer works. Press Enter to leave this empty, then enter the new token.') };
  if (reason) return { problem: t('The server’s roles could not be read: {reason}. Enter the role again.', { reason: t(discordCheck.LOG_REASONS[reason]) }) };
  return { roles: value.roles.map((role) => ({ id: role.id, name: role.name, usable: discordCheck.canBeRequired(role, env.discord.guildId) })) };
}

const DISCORD_ITEMS = {
  token: 'The bot token works.',
  application: 'The bot belongs to the same application as the client ID.',
  guild: 'The bot is in the Discord server “{name}”.',
  role: 'The terms role “{name}” exists.',
  invite: 'The bot may add people to the server.',
};

// Discord lists the registered addresses with the application, but only to its own bot.
async function redirectItems() {
  if (!env.discord.botToken) return [];
  const { value: application, reason } = await askDiscord(discord.fetchApplication);
  // A token Discord does not accept is a problem of its own, and only where the rules need the bot.
  if (reason && reason !== 'token_invalid') return [{ part: 'redirect', ...item('unknown', 'The Redirects were not checked: {reason}.', { reason: t(discordCheck.LOG_REASONS[reason]) }) }];
  if (application?.id !== env.discord.clientId || !Array.isArray(application.redirect_uris) || application.redirect_uris.includes(env.discord.redirectUri)) return [];
  return [{ part: 'redirect', ...item('fail', 'This address is not among the application’s Redirects, so Discord will refuse to sign anyone in. Add it in the Developer Portal under OAuth2: {url}',
    { url: env.discord.redirectUri }, 'https://discord.com/developers/applications') }];
}

async function checkDiscord({ ready }) {
  const items = [];
  const fix = settings('discord');
  if (!discord.isConfigured()) return [item('fail', 'The Discord client ID or secret is missing, so nobody can sign in.', {}, fix)];
  const client = await discord.checkClient();
  items.push({ part: 'client', ...{
    ok: item('ok', 'Discord accepts the client ID and secret.'),
    rejected: item('fail', 'Discord does not accept the client ID and secret. Copy both again from OAuth2 in the Developer Portal.', {}, fix),
    unknown: item('unknown', 'Discord gave no usable answer, so the client ID and secret were not checked.'),
  }[client] });

  // Rules saved in the admin console win over .env, as they do for a real sign-in.
  const rules = await loginSettings.current(ready ? undefined : loginSettings.FOLLOW_ENV);
  if (rules.blocked) return [...items, item('fail', 'Nobody can sign in until this is fixed: {reason}.', { reason: loginSettings.describe(rules.errors, t) }, fix)];
  if (!rules.requireGuild) items.push(item('warn', 'Any Discord account can sign in and receive the default resources.'));
  else {
    const result = await discordCheck.check(rules);
    for (const { key, status, reason, name } of result.items) {
      if (status === 'ok') items.push(item('ok', DISCORD_ITEMS[key], { name }));
      else if (status === 'fail') items.push(item('fail', 'Discord sign-in problem: {reason}.', { reason: t(discordCheck.LOG_REASONS[reason]) }, fix));
      else if (status === 'unknown') items.push(item('unknown', 'Not checked: {reason}.', { reason: t(discordCheck.LOG_REASONS[reason]) }));
    }
  }
  return [...items, ...await redirectItems()];
}

async function readDatabase(config) {
  const connection = await openDatabase(config, { readOnly: true });
  try {
    const version = config.driver === 'mysql' ? (await connection.prepare('SELECT VERSION() AS version').get()).version : '';
    const tables = [...await tableNames(connection)].filter((name) => config.driver === 'mysql' || !name.startsWith('sqlite_'));
    // Dash creates all tables, panel_binding first, before it writes a row. So only a creation that was
    // interrupted leaves this table and no row at all. Anything else may be a site with data.
    let interrupted = tables.includes('panel_binding');
    for (const name of interrupted ? tables : []) {
      if (await connection.prepare(`SELECT 1 AS found FROM \`${name}\` LIMIT 1`).get()) { interrupted = false; break; }
    }
    return { version, tables, interrupted };
  } finally { await connection.close(); }
}

// Some MariaDB servers put 5.5.5- in front of their version for old clients.
function unsupportedVersion(version) {
  const [major, minor, patch] = version.replace(/^5\.5\.5-/, '').split('.').map((part) => Number.parseInt(part, 10));
  return Boolean(version) && major * 1e6 + minor * 1e3 + patch < (/mariadb/i.test(version) ? 10006000 : 8000019);
}

const MYSQL_REASONS = {
  ER_ACCESS_DENIED_ERROR: 'MySQL does not accept this user and password',
  ER_DBACCESS_DENIED_ERROR: 'this MySQL user may not use the database',
  ECONNREFUSED: 'no MySQL server answers at this address',
};

// missing or empty: may be initialized. ready: a Dash database this version can use. outdated: a
// Dash database that needs db:init. unbound: its accounts belong to another panel than the one in
// .env. partial: Dash started to create it and was interrupted. foreign: someone else's tables, or a damaged site.
// unsupported: a server Dash cannot use. unreachable: no answer.
async function databaseState() {
  const { database: config } = env;
  if (config.driver === 'sqlite' && !fs.existsSync(config.path)) return { state: 'missing' };
  let found;
  let missing = false;
  try {
    found = await readDatabase(config).catch((error) => {
      if (error.code !== 'ER_BAD_DB_ERROR') throw error;
      missing = true;
      return readDatabase({ ...config, database: 'information_schema' }); // Every account may open it.
    });
  } catch (error) {
    return { state: 'unreachable', reason: MYSQL_REASONS[error.code] || error.message };
  }
  const { tables, version, interrupted } = found;
  if (unsupportedVersion(version)) return { state: 'unsupported', reason: version };
  if (missing || !tables.length) return { state: missing ? 'missing' : 'empty' };
  if (interrupted) return { state: 'partial' };
  if (!['config', 'users', 'server_records'].every((name) => tables.includes(name))) return { state: 'foreign' };
  try {
    await db.init({ initialize: false });
    return { state: 'ready' };
  } catch (error) {
    // A connection that broke off says nothing about the tables.
    if (/^(?:E[A-Z]+|PROTOCOL_\w+|ER_CON_COUNT_ERROR|ER_TOO_MANY_USER_CONNECTIONS)$/.test(error.code)) return { state: 'unreachable', reason: MYSQL_REASONS[error.code] || error.message };
    const unbound = /^(?:Existing panel IDs|Initialize the Dash panel binding|Panel provider or URL)/.test(error.message);
    return { state: unbound ? 'unbound' : 'outdated', reason: error.message };
  }
}

function checkDatabase({ state, reason }) {
  const { database: config } = env;
  const name = config.driver === 'mysql' ? `MySQL ${config.host}:${config.port}/${config.database}` : `SQLite ${config.path}`;
  const result = {
    ready: ['ok', '{name} is ready.'],
    missing: ['fail', '{name} does not exist yet.', 'npm run setup'],
    empty: ['fail', '{name} is empty.', 'npm run setup'],
    partial: ['fail', '{name} was not created completely.', 'npm run setup'],
    outdated: ['fail', '{name} cannot be used by this version: {reason}', guide('release')],
    unbound: ['fail', '{name} belongs to another panel than the one in .env: {reason}', settings('panel')],
    foreign: ['fail', '{name} holds tables, but is not a complete Dash database. Give Dash a database of its own. If this was your site, restore its backup.', settings('database')],
    unsupported: ['fail', '{name} runs {reason}. Dash needs MySQL 8.0.19, MariaDB 10.6 or newer, or SQLite.', settings('database')],
    unreachable: ['fail', '{name} cannot be opened: {reason}', settings('database')],
  }[state];
  return [{ ...item(result[0], result[1], { name, reason: t(reason || '') }, result[2]), state }];
}

async function checkPanel() {
  const provider = env.panelProvider === 'pelican' ? 'Pelican' : 'Pterodactyl';
  const fix = settings('panel');
  if (!env.activePanel.panelUrl || !env.activePanel.apiKey) return [item('fail', 'No hosting panel is connected yet.', {}, 'npm run setup')];
  const config = { ...env.activePanel, provider: env.panelProvider };
  const first = async (endpoint) => {
    const data = (await panelRequest(config, 'GET', endpoint, null, { per_page: 1 }))?.data;
    if (!Array.isArray(data)) throw new Error('Panel did not return a list.');
    return data;
  };
  const endpoints = ['/users', '/servers', '/nodes', ...(env.panelProvider === 'pelican' ? ['/eggs'] : ['/nests', '/locations'])];
  // Pterodactyl 2.0 lists Eggs without Nests.
  const read = (endpoint) => first(endpoint).then((data) => ({ endpoint, data }),
    (error) => (endpoint === '/nests' && error.statusCode === 404 ? read('/eggs') : { endpoint, error }));
  const answers = await Promise.all(endpoints.map(read));
  const node = answers.find(({ endpoint }) => endpoint === '/nodes').data?.[0];
  const nodeId = (node?.attributes || node)?.id;
  if (nodeId) answers.push(await first(`/nodes/${nodeId}/allocations`).then((data) => ({ data }), (error) => ({ endpoint: '/allocations', error })));

  // The panel refuses in JSON. A page comes from something in front of it, such as Cloudflare.
  const refused = (error) => error?.statusCode === 403 && !error.details?.raw;
  const denied = answers.filter(({ error }) => refused(error));
  const broken = answers.find(({ error }) => error && !refused(error));
  if (denied.length === endpoints.length || broken) {
    const { error } = broken || denied[0];
    // A panel or the proxy in front of it may repeat the request in its answer.
    const reason = panelProblem(error, t).replaceAll(config.apiKey, '[redacted]');
    return [item(panelAway(error) ? 'unknown' : 'fail', '{provider} ({url}): {reason}', { provider, url: config.panelUrl, reason }, fix)];
  }
  if (denied.length) return [item('fail', 'The {provider} API key may not read {list}. Create a key with these permissions.', { provider, list: denied.map(({ endpoint }) => endpoint.slice(1)).join(', ') }, fix)];
  // Dash v1.0.0 and older took Pterodactyl 2.0 for Pelican. Only Pterodactyl has Locations.
  const locations = provider === 'Pelican' ? await first('/locations').then(() => ({}), (error) => ({ error })) : {};
  if (locations.error && panelAway(locations.error)) return [item('unknown', '{provider} ({url}): {reason}', { provider, url: config.panelUrl, reason: panelProblem(locations.error, t).replaceAll(config.apiKey, '[redacted]') }, fix)];
  if (provider === 'Pelican' && (!locations.error || refused(locations.error))) {
    return [item('fail', 'The settings say Pelican, but this panel is Pterodactyl. Stop Dash and connect the panel again.', {}, 'npm run environment:panel')];
  }
  return [
    item('ok', '{provider} answers and the API key can read everything Dash needs.', { provider }),
    ...(config.panelUrl.startsWith('https:') || isLoopbackHost(new URL(config.panelUrl).hostname) ? []
      : [item('warn', 'The panel address uses http://, so the API key can be read on the way. Use https:// unless this is a private network.', {}, fix)]),
    ...(nodeId ? [] : [item('todo', '{provider} has no nodes yet. Create one with Wings running and free allocations.', { provider })]),
  ];
}

// Dash answers "/" with a redirect to its dashboard, without creating a session.
async function answersAsDash(address) {
  try {
    const response = await fetch(new URL('/', address), { redirect: 'manual', signal: AbortSignal.timeout(5000) });
    if (response.status === 302 && response.headers.get('location') === '/dashboard') return '';
    return `HTTP ${response.status}`;
  } catch (error) {
    return error?.name === 'TimeoutError' ? 'timeout' : error?.cause?.code || 'no answer';
  }
}

function serviceCommands() {
  const file = '/etc/systemd/system/dash.service';
  if (process.platform !== 'linux') return guide('service');
  // A service that is already there may have been changed by hand, so it is not replaced.
  if (fs.existsSync(file)) return 'systemctl enable --now dash\njournalctl -u dash -n 50 --no-pager';
  return 'npm run setup:service';
}

async function checkLaunch({ ready }) {
  const items = [];
  const own = !env.listenHost || ['0.0.0.0', '::'].includes(env.listenHost) ? '127.0.0.1' : env.listenHost;
  const local = await answersAsDash(`http://${own.includes(':') ? `[${own}]` : own}:${env.port}`);
  // Dash itself answers with 503 during an update.
  items.push(/^HTTP (?!5)/.test(local) ? item('fail', 'Another program answers on port {port} ({reason}), so Dash cannot start. Stop that program or choose another port.', { port: env.port, reason: local }, settings('app'))
    : local ? item('todo', 'Dash is not running on port {port} yet ({reason}). Set up its service.', { port: env.port, reason: local }, serviceCommands())
    : item('ok', 'Dash is running on port {port}.', { port: env.port }));
  if (env.appUrl.startsWith('https://')) {
    const remote = await answersAsDash(env.appUrl);
    items.push(remote ? item('todo', '{url} does not lead to Dash yet, as seen from this computer ({reason}). Set up DNS, HTTPS and the web server.', { url: env.appUrl, reason: remote }, guide('webserver'))
      : item('ok', '{url} leads to Dash.', { url: env.appUrl }));
  }
  if (!ready) return items;
  const [administrators, nodes, eggs] = [await db.listAdministrators(), await db.listNodes(), await db.listEggs()];
  items.push(administrators.length ? item('ok', 'Administrators: {count}', { count: administrators.length })
    : item('todo', 'There is no administrator yet. Sign in to Dash once, then run this and choose Add admin.', {}, 'npm run admin'));
  items.push(nodes.length && eggs.length ? item('ok', 'Open to members: {nodes} nodes, {eggs} Eggs', { nodes: nodes.length, eggs: eggs.length })
    : item('todo', 'Members cannot create servers yet. Sync the nodes and Eggs in the admin console.', {}, guide('firstLogin')));
  return items;
}

const sections = {
  website: ['Website', checkWebsite],
  discord: ['Discord sign-in', checkDiscord],
  database: ['Database', checkDatabase],
  panel: ['Hosting panel', checkPanel],
  launch: ['Going live', checkLaunch],
};
const lookups = { 'discord-servers': discordServers, 'discord-roles': discordRoles };

async function main(args = process.argv.slice(2)) {
  if (args.includes('--help') || args.includes('-h')) {
    console.log(`Usage: npm run setup:check

Check the website, Discord, database and panel settings and what is left to do before
the site can open. Nothing is changed. Ends with code 1 when something is set up wrong.`);
    return;
  }
  const json = args[0] === '--json';
  const names = json ? args.slice(1) : Object.keys(sections);
  if (json && Object.hasOwn(lookups, args[1])) return process.stdout.write(JSON.stringify({ [args[1]]: await lookups[args[1]]() }));
  if ((!json && args.length) || !names.every((name) => Object.hasOwn(sections, name))) throw new Error('Use --help to see available options.');
  // Without any settings every line would be a problem, so only the first step is named.
  if (!json && !fs.existsSync('.env') && !process.env.SESSION_SECRET) {
    console.log(`${t('Dash is not set up yet. Start with:')}\n  npm run setup`);
    process.exitCode = 1;
    return;
  }
  try {
    // The sign-in rules saved in the database do not concern answers that are still being checked.
    const database = json && !names.includes('database') ? { state: 'unread' } : await databaseState();
    const context = { ...database, ready: database.state === 'ready' };
    // Everything that waits for another server is asked at the same time.
    const results = await Promise.all(names.map(async (name) => ({ name, items: await sections[name][1](context) })));
    if (json) return process.stdout.write(JSON.stringify(Object.fromEntries(results.map(({ name, items }) => [name, items]))));
    for (const { name, items } of results) {
      console.log(`\n${t(sections[name][0])}`);
      for (const { status, text, fix } of items) console.log(`  ${MARKS[status]} ${text}${fix ? `\n${fix.split('\n').map((line) => `      → ${line}`).join('\n')}` : ''}`);
    }
    const count = (status) => results.flatMap(({ items }) => items).filter((entry) => entry.status === status).length;
    const result = ['fail', 'unknown', 'todo', 'ok'].find(count);
    console.log(`\n${t({
      fail: 'To fix: {count}', todo: 'The settings are complete. Still to do: {count}', unknown: 'Not everything could be checked ({count}). Run this again later.', ok: 'Everything is ready.',
    }[result], { count: count(result) })}`);
    if (count('fail')) process.exitCode = 1;
  } finally {
    await db.close();
  }
}

if (require.main === module) main().catch((error) => {
  console.error(`[setup:check] ${error.message}`);
  process.exitCode = 1;
});

module.exports = { main, unsupportedVersion };
