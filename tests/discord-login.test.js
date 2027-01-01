// Signs in through the real routes while Discord itself is simulated at the network layer.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { once } = require('node:events');
const { spawnSync } = require('node:child_process');
const { databaseFixture } = require('./database-fixture');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-discord-login-test-'));
const fixture = databaseFixture(path.join(directory, 'test.sqlite'));
for (const [, name] of fs.readFileSync(path.join(__dirname, '../src/env.js'), 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)) process.env[name] = '';
Object.assign(process.env, {
  NODE_ENV: 'test', SESSION_SECRET: crypto.randomBytes(32).toString('hex'), APP_URL: 'http://localhost:3000',
  ALLOW_DEV_LOGIN: 'false', DISCORD_CLIENT_ID: '900', DISCORD_CLIENT_SECRET: 'oauth-client-secret',
  DASH_PLUGINS_DIR: path.join(directory, 'plugins'),
});
const db = require('../src/db');
const env = require('../src/env');
const apiKeys = require('../src/services/apiKeys');
const discordCheck = require('../src/services/discordCheck');

const GUILD = '111';
const ROLE = '222';
const BOT_TOKEN = 'bot-token-value';
const BOT_USER = '901';
const ADMIN = '280000000000000002';
const FULL = { guildId: GUILD, termsRoleId: ROLE, botToken: BOT_TOKEN };
const unconfigured = { ...env.discord };
const nativeFetch = globalThis.fetch;
let server, base, nextId = 1, discordId, calls, answers;

const json = (status, body, headers = {}) => new Response(body === undefined ? null : JSON.stringify(body),
  { status, headers: { 'Content-Type': 'application/json', ...headers } });
const timeout = () => { throw new DOMException('The operation was aborted due to timeout', 'TimeoutError'); };
const member = (...roles) => json(200, { user: { id: discordId }, roles });
const unknownMember = () => json(404, { message: 'Unknown Member', code: 10007 });

// `answers` holds the replies for this test; a list is used up one reply per call.
function discordReply(name) {
  const answer = Array.isArray(answers[name]) ? answers[name].shift() : answers[name];
  assert.ok(answer, `Unexpected Discord request: ${name}`);
  return typeof answer === 'function' ? answer() : answer;
}

before(async () => {
  await fixture.setup();
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(input);
    if (url.hostname !== 'discord.com') {
      assert.ok(['localhost', '127.0.0.1'].includes(url.hostname), 'Tests must not contact external services');
      return nativeFetch(input, options);
    }
    const endpoint = `${options.method || 'GET'} ${url.pathname.replace('/api/v10', '')}`;
    calls.push({ endpoint, authorization: options.headers?.Authorization, body: options.body });
    if (endpoint === 'POST /oauth2/token') return json(200, { access_token: 'user-access-token' });
    if (endpoint === 'GET /users/@me') return json(200, { id: discordId, username: `member.${discordId}`, global_name: 'Member', email: `${discordId}@example.test` });
    if (endpoint === `GET /guilds/${GUILD}/members/${discordId}`) return discordReply('member');
    if (endpoint === `PUT /guilds/${GUILD}/members/${discordId}`) return discordReply('join');
    if (endpoint === 'GET /applications/@me') return discordReply('application');
    if (endpoint === `GET /guilds/${GUILD}`) return discordReply('guild');
    if (endpoint === `GET /guilds/${GUILD}/members/${BOT_USER}`) return discordReply('bot');
    if (endpoint === `GET /guilds/${GUILD}/members/${ADMIN}`) return discordReply('admin');
    throw new Error(`Unexpected Discord request: ${endpoint}`);
  };
  const createServer = http.createServer;
  http.createServer = (...args) => {
    server = createServer(...args);
    const listen = server.listen;
    server.listen = () => listen.call(server, 0, '127.0.0.1');
    return server;
  };
  try { require('../src/server'); } finally { http.createServer = createServer; }
  if (!server.listening) await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
  discordId = String(300000000000000000n + BigInt(nextId++));
  calls = [];
  answers = {};
  Object.assign(env.discord, unconfigured);
  discordCheck.reset();
  await db.saveLoginRules({});
});

after(async () => {
  globalThis.fetch = nativeFetch;
  if (server) { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
  await db.close();
  await fixture.cleanup();
  assert.ok(path.basename(directory).startsWith('dash-discord-login-test-'));
  fs.rmSync(directory, { recursive: true, force: true });
});

async function start() {
  const response = await nativeFetch(`${base}/auth/discord`, { redirect: 'manual' });
  return { cookie: response.headers.get('set-cookie')?.split(';')[0], location: response.headers.get('location') };
}

// Runs the whole sign-in and reports where it ended, what was stored and what Discord was asked.
async function login(t) {
  const logged = [];
  t.mock.method(console, 'error', (...args) => logged.push(args.map((item) => item?.stack || String(item)).join(' ')));
  const { cookie, location } = await start();
  const authorize = new URL(location);
  const callback = await nativeFetch(`${base}/auth/discord/callback?state=${authorize.searchParams.get('state')}&code=code`, {
    headers: { Cookie: cookie }, redirect: 'manual',
  });
  const result = new URL(callback.headers.get('location'), base);
  const user = await db.getUser(discordId);
  for (const secret of [BOT_TOKEN, 'oauth-client-secret', 'user-access-token']) {
    assert.ok(!logged.join('\n').includes(secret), 'Logs must not contain secrets');
    assert.ok(!result.href.includes(secret));
  }
  return {
    path: result.pathname, error: result.searchParams.get('auth_error'), scope: authorize.searchParams.get('scope'),
    flags: user ? [user.in_dc_server, user.agree_terms] : null, logged,
    bot: calls.filter((call) => call.authorization?.startsWith('Bot ')).map((call) => call.endpoint.split(' ')[0]),
  };
}

async function inspectSession(cookie) {
  const token = cookie.split('=')[1];
  return await db.findSessionByTokenHash(crypto.createHmac('sha256', env.sessionSecret).update(token).digest('hex'));
}

function outcome({ path: where, error, flags, bot }) {
  return { where, error, flags, bot };
}

test('without a server ID or bot token any Discord account signs in and the bot is never asked', async (t) => {
  for (const settings of [{}, { termsRoleId: ROLE }, { guildId: GUILD, termsRoleId: ROLE }, { botToken: BOT_TOKEN, termsRoleId: ROLE }]) {
    discordId = String(300000000000000000n + BigInt(nextId++));
    calls = [];
    Object.assign(env.discord, unconfigured, settings);
    assert.deepEqual(outcome(await login(t)), { where: '/dashboard', error: null, flags: [1, 1], bot: [] }, JSON.stringify(settings));
  }
});

test('a server member signs in, with the terms role checked only when one is configured', async (t) => {
  Object.assign(env.discord, FULL);
  answers.member = () => member(ROLE, '999');
  assert.deepEqual(outcome(await login(t)), { where: '/dashboard', error: null, flags: [1, 1], bot: ['GET'] });
  assert.equal(calls.find((call) => call.authorization?.startsWith('Bot ')).authorization, `Bot ${BOT_TOKEN}`);

  env.discord.termsRoleId = '';
  answers.member = () => member();
  assert.deepEqual(outcome(await login(t)), { where: '/dashboard', error: null, flags: [1, 1], bot: ['GET', 'GET'] });
});

test('a server member without the terms role is refused and recorded as such', async (t) => {
  Object.assign(env.discord, FULL);
  answers.member = () => member('999');
  assert.deepEqual(outcome(await login(t)), { where: '/auth/login', error: 'terms', flags: [1, 0], bot: ['GET'] });
});

test('someone outside the server is added with their own access token and checked again', async (t) => {
  Object.assign(env.discord, FULL);
  for (const joined of [() => json(201, {}), () => json(204)]) {
    calls = [];
    answers = { member: [unknownMember, () => member(ROLE)], join: joined };
    const result = await login(t);
    assert.deepEqual(outcome(result), { where: '/dashboard', error: null, flags: [1, 1], bot: ['GET', 'PUT', 'GET'] });
    assert.ok(result.scope.split(' ').includes('guilds.join'));
    const join = calls.find((call) => call.endpoint.startsWith('PUT'));
    assert.deepEqual(JSON.parse(join.body), { access_token: 'user-access-token' });
  }
  // Joined, but the terms role is still missing.
  answers = { member: [unknownMember, () => member()], join: () => json(201, {}) };
  assert.equal((await login(t)).error, 'terms');
  // Discord accepted the request but still does not list the member.
  answers = { member: unknownMember, join: () => json(204) };
  const missing = await login(t);
  assert.equal(missing.error, 'not_in_discord');
  assert.deepEqual(missing.flags, [0, 0]);
});

test('a failed automatic join or second lookup is reported as a join failure without storing the user', async (t) => {
  Object.assign(env.discord, FULL);
  for (const [name, reply] of Object.entries({
    forbidden: () => json(403, { message: 'Missing Permissions', code: 50013 }),
    banned: () => json(403, { message: 'The user is banned from this guild.', code: 40007 }),
    'rate limited': () => json(429, { message: 'You are being rate limited.', retry_after: 2, global: false }),
    'empty error': () => json(500),
    timeout,
  })) {
    answers = { member: unknownMember, join: reply };
    const result = await login(t);
    assert.deepEqual([result.path, result.error, result.flags], ['/auth/login', 'discord_join_failed', null], name);
    assert.equal(result.logged.length, 1, name);
  }
  answers = { member: [unknownMember, () => json(500)], join: () => json(201, {}) };
  assert.equal((await login(t)).error, 'discord_join_failed');
});

test('a lookup Discord cannot answer refuses the sign-in without storing the user or trying to join', async (t) => {
  Object.assign(env.discord, FULL);
  for (const [name, reply] of Object.entries({
    'unknown guild': () => json(404, { message: 'Unknown Guild', code: 10004 }),
    'invalid token': () => json(401, { message: '401: Unauthorized', code: 0 }),
    forbidden: () => json(403, { message: 'Missing Access', code: 50001 }),
    'rate limited': () => json(429, { message: 'You are being rate limited.', retry_after: 2, global: false }),
    timeout,
    'network failure': () => { throw new TypeError('fetch failed', { cause: Object.assign(new Error('connect'), { code: 'ECONNREFUSED' }) }); },
  })) {
    calls = [];
    answers = { member: reply };
    const result = await login(t);
    assert.deepEqual([result.error, result.flags, result.bot], ['discord_check_failed', null, ['GET']], name);
    assert.equal(result.logged.length, 1, name);
  }
});

test('a banned account is told so before any membership result', async (t) => {
  Object.assign(env.discord, FULL);
  await db.upsertUserFromDiscord({ discord_id: discordId, discord_name: 'Banned', email: 'banned@example.test' }, { inDiscord: true, agreeTerms: true });
  await db.setUserBan(discordId, { ban: true, ban_reason: 'spam', ban_expiry: 'never' });
  answers.member = () => member();
  assert.equal((await login(t)).error, 'banned');
});

test('the admin list, its status filter, the external API and panel access agree on every account state', async () => {
  const { cookie } = await start();
  const session = await inspectSession(cookie);
  const adminId = '290000000000000001';
  const save = async (id, inDiscord, agreeTerms) => await db.upsertUserFromDiscord({ discord_id: id, discord_name: `State ${id}`, email: `${id}@example.test` }, { inDiscord, agreeTerms });
  await save(adminId, true, true);
  await db.updateUserAdmin(adminId, true);
  const key = await apiKeys.createKey({ name: 'State test', scopes: ['users:read'], rate_limit: 600 }, adminId);
  const bans = { none: null, active: { ban: true, ban_reason: 'spam', ban_expiry: 'never' }, ended: { ban: true, ban_reason: 'spam', ban_expiry: '2020-01-01T00:00:00.000Z' } };
  const expected = { normal: [], incomplete: [], banned: [] };
  let number = 10;
  for (const [ban, values] of Object.entries(bans)) {
    for (const [inDiscord, agreeTerms] of [[true, true], [true, false], [false, true], [false, false]]) {
      const id = `2900000000000000${number++}`;
      await save(id, inDiscord, agreeTerms);
      if (values) await db.setUserBan(id, values);
      const state = ban === 'active' ? 'banned' : inDiscord && agreeTerms ? 'normal' : 'incomplete';
      expected[state].push(id);

      const external = await nativeFetch(`${base}/api/v1/users/${id}`, { headers: { Authorization: `Bearer ${key.token}` } });
      const { user } = await external.json();
      assert.equal(user.status.key, state, `${ban} ${inDiscord} ${agreeTerms}`);
      assert.deepEqual([user.flags.in_dc_server, user.flags.agree_terms, user.flags.banned], [inDiscord, agreeTerms, ban === 'active']);

      await db.attachSessionUser(session.id, id);
      const credentials = await nativeFetch(`${base}/api/panel/initial-credentials`, { headers: { Cookie: cookie } });
      assert.equal(credentials.status, { normal: 200, incomplete: 403, banned: 401 }[state], `${ban} ${inDiscord} ${agreeTerms}`);
    }
  }
  await db.attachSessionUser(session.id, adminId);
  for (const [state, ids] of Object.entries(expected)) {
    const response = await nativeFetch(`${base}/api/admin/users?q=State&size=100&status=${state}`, { headers: { Cookie: cookie } });
    const { users } = await response.json();
    assert.deepEqual(users.filter((user) => user.discord_id !== adminId).map((user) => user.discord_id).sort(), ids.sort(), state);
    assert.ok(users.every((user) => user.status.key === state), state);
  }
});

test('each switch changes who may sign in, what Discord is asked and which scope is requested', async (t) => {
  const outside = { member: unknownMember, join: () => json(201, {}) };
  const noRole = { member: () => member('999') };
  for (const [name, switches, replies, expected, scope] of [
    ['membership off', { requireGuild: 'false' }, {}, { where: '/dashboard', error: null, flags: [1, 1], bot: [] }, 'identify email'],
    ['automatic join off', { autoJoin: 'false' }, outside, { where: '/auth/login', error: 'guild_required', flags: [0, 0], bot: ['GET'] }, 'identify email'],
    ['automatic join off for a member', { autoJoin: 'false' }, { member: () => member(ROLE) }, { where: '/dashboard', error: null, flags: [1, 1], bot: ['GET'] }, 'identify email'],
    ['role off', { requireRole: 'false' }, noRole, { where: '/dashboard', error: null, flags: [1, 1], bot: ['GET'] }, 'identify email guilds.join'],
    ['only the role asked for', { requireRole: 'true' }, noRole, { where: '/auth/login', error: 'terms', flags: [1, 0], bot: ['GET'] }, 'identify email guilds.join'],
    ['automatic join without membership', { requireGuild: 'false', autoJoin: 'true' }, {}, { where: '/dashboard', error: null, flags: [1, 1], bot: [] }, 'identify email'],
    ['everything on', { requireGuild: 'true', autoJoin: 'true', requireRole: 'true' }, { member: () => member(ROLE) }, { where: '/dashboard', error: null, flags: [1, 1], bot: ['GET'] }, 'identify email guilds.join'],
  ]) {
    discordId = String(300000000000000000n + BigInt(nextId++));
    calls = [];
    answers = replies;
    Object.assign(env.discord, unconfigured, FULL, switches);
    const result = await login(t);
    assert.deepEqual(outcome(result), expected, name);
    assert.equal(result.scope, scope, name);
  }
});

test('a required check that cannot run refuses the sign-in before and after Discord, administrators included', async (t) => {
  const logged = [];
  t.mock.method(console, 'error', (...args) => logged.push(args.join(' ')));
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 3600000 });
  for (const [settings, reason] of [
    [{ requireGuild: 'true' }, /DISCORD_GUILD_ID is empty/],
    [{ guildId: GUILD, requireGuild: 'true' }, /DISCORD_BOT_TOKEN is empty/],
    [{ guildId: GUILD, botToken: BOT_TOKEN, requireRole: 'true' }, /DISCORD_TERMS_ROLE_ID is empty/],
    [{ ...FULL, requireGuild: 'false', requireRole: 'true' }, /DISCORD_REQUIRE_GUILD is off/],
    [{ ...FULL, requireGuild: 'treu' }, /DISCORD_REQUIRE_GUILD must be true, false or empty/],
  ]) {
    t.mock.timers.tick(61000);
    logged.length = 0;
    Object.assign(env.discord, unconfigured, settings);
    const refused = await start();
    // Nothing about the setup reaches the visitor.
    assert.equal(refused.location, '/auth/login?auth_error=login_rules_invalid');
    assert.match(logged.join(), reason);
    assert.ok(!logged.join().includes(BOT_TOKEN) && !logged.join().includes('treu'));
    await start();
    assert.equal(logged.length, 1, 'Repeated attempts do not repeat the log line');

    // The settings broke while an administrator was at Discord.
    Object.assign(env.discord, unconfigured);
    await db.upsertUserFromDiscord({ discord_id: discordId, discord_name: 'Admin', email: 'admin@example.test' }, { inDiscord: true, agreeTerms: true });
    await db.updateUserAdmin(discordId, true);
    const { cookie, location } = await start();
    Object.assign(env.discord, settings);
    calls = [];
    const callback = await nativeFetch(`${base}/auth/discord/callback?state=${new URL(location).searchParams.get('state')}&code=code`, { headers: { Cookie: cookie }, redirect: 'manual' });
    assert.equal(callback.headers.get('location'), '/auth/login?auth_error=login_rules_invalid');
    assert.deepEqual(calls, []);
    assert.equal((await inspectSession(cookie)).discord_id, null);
  }
});

// Signs in a stored account directly, for the parts of the site behind the login.
async function signedIn(id, { admin = false } = {}) {
  await db.upsertUserFromDiscord({ discord_id: id, discord_name: 'Signed in', email: `${id}@example.test` }, { inDiscord: true, agreeTerms: true });
  await db.updateUserAdmin(id, admin);
  const { cookie } = await start();
  const session = await inspectSession(cookie);
  await db.attachSessionUser(session.id, id);
  return async (pathname, { method = 'GET', csrf = session.csrf_token, body } = {}) => {
    const response = await nativeFetch(`${base}${pathname}`, {
      method, headers: { Cookie: cookie, ...(csrf ? { 'X-CSRF-Token': csrf } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const text = await response.text();
    for (const secret of [BOT_TOKEN, 'oauth-client-secret']) assert.ok(!text.includes(secret), 'Responses must not contain secrets');
    return { status: response.status, body: JSON.parse(text) };
  };
}

const CHECK = '/api/admin/settings/discord/check';
const guild = (extra = {}) => json(200, { id: GUILD, name: 'Players', owner_id: '1', roles: [
  { id: GUILD, name: '@everyone', permissions: '1024' }, { id: ROLE, name: 'Terms', permissions: '0' }, { id: '7', name: 'Bot', permissions: '1' },
], ...extra });
const working = () => ({ application: () => json(200, { id: '900', bot: { id: BOT_USER } }), guild: () => guild(), bot: () => json(200, { roles: ['7'] }) });
const summary = ({ body: { check } }) => ({ state: check.state, items: check.items.map(({ key, status, reason }) => [key, reason || status].join(':')) });

test('the Discord page explains the rules, and only an administrator can read or run the check', async () => {
  Object.assign(env.discord, FULL, { autoJoin: 'false' });
  answers = working();
  const visitor = await nativeFetch(`${base}${CHECK}`);
  assert.equal(visitor.status, 401);
  const asMember = await signedIn('280000000000000001');
  for (const method of ['GET', 'POST']) assert.equal((await asMember(CHECK, { method })).status, 403);
  const asAdmin = await signedIn(ADMIN, { admin: true });
  assert.equal((await asAdmin(CHECK, { method: 'POST', csrf: '' })).status, 419);
  assert.deepEqual(calls, []);

  const { body } = await asAdmin('/api/admin/settings/discord');
  assert.deepEqual(calls, [], 'The page itself never waits for Discord');
  assert.deepEqual(body.rules, {
    stored: { requireGuild: null, autoJoin: null, requireRole: null },
    fallback: { requireGuild: true, autoJoin: false, requireRole: true },
    requireGuild: { enabled: true, source: 'auto', variable: 'DISCORD_REQUIRE_GUILD' },
    autoJoin: { enabled: false, source: 'env', variable: 'DISCORD_AUTO_JOIN' },
    requireRole: { enabled: true, source: 'auto', variable: 'DISCORD_REQUIRE_ROLE' },
    blocked: false, errors: [], warnings: [],
  });
  env.discord.requireRole = 'maybe';
  const broken = (await asAdmin('/api/admin/settings/discord')).body.rules;
  assert.deepEqual([broken.blocked, broken.errors], [true, [{ code: 'SWITCH_INVALID', setting: 'requireRole', variable: 'DISCORD_REQUIRE_ROLE' }]]);
  assert.deepEqual(summary(await asAdmin(CHECK)), { state: 'blocked', items: [] });
});

test('the Discord check covers only what the rules need', async () => {
  const asAdmin = await signedIn(ADMIN, { admin: true });
  for (const [switches, items] of [
    [{}, ['token:ok', 'application:ok', 'guild:ok', 'role:ok', 'invite:ok']],
    [{ autoJoin: 'false' }, ['token:ok', 'guild:ok', 'role:ok']],
    [{ requireRole: 'false' }, ['token:ok', 'application:ok', 'guild:ok', 'invite:ok']],
    [{ autoJoin: 'false', requireRole: 'false' }, ['token:ok', 'guild:ok']],
  ]) {
    Object.assign(env.discord, unconfigured, FULL, switches);
    answers = working();
    calls = [];
    assert.deepEqual(summary(await asAdmin(CHECK)), { state: 'ok', items });
    assert.equal(calls.some((call) => call.endpoint.endsWith(`/members/${BOT_USER}`)), items.includes('invite:ok'));
  }
  Object.assign(env.discord, unconfigured, FULL, { requireGuild: 'false' });
  calls = [];
  assert.deepEqual(summary(await asAdmin(CHECK)), { state: 'not_needed', items: [] });
  assert.deepEqual(calls, []);
});

test('the Discord check tells setup problems from Discord being unreachable', async () => {
  const asAdmin = await signedIn(ADMIN, { admin: true });
  const limited = () => json(429, { message: 'You are being rate limited.', retry_after: 30, global: false });
  for (const [name, replies, state, items] of [
    ['invalid token', { application: () => json(401, {}), guild: () => json(401, {}) }, 'problem', ['token:token_invalid', 'application:skipped', 'guild:skipped', 'role:skipped', 'invite:skipped']],
    ['another application', { application: () => json(200, { id: '555', bot: { id: BOT_USER } }) }, 'problem', ['token:ok', 'application:application_mismatch', 'guild:ok', 'role:ok', 'invite:ok']],
    ['bot not in the server', { guild: () => json(404, { code: 10004, message: 'Unknown Guild' }) }, 'problem', ['token:ok', 'application:ok', 'guild:bot_not_in_guild', 'role:skipped', 'invite:skipped']],
    ['no access to the server', { guild: () => json(403, { code: 50001, message: 'Missing Access' }) }, 'problem', ['token:ok', 'application:ok', 'guild:bot_not_in_guild', 'role:skipped', 'invite:skipped']],
    ['server ID refused', { guild: () => json(400, { code: 50035, message: 'Invalid Form Body' }) }, 'problem', ['token:ok', 'application:ok', 'guild:guild_id_invalid', 'role:skipped', 'invite:skipped']],
    ['role deleted', { guild: () => guild({ roles: [{ id: GUILD, permissions: '1' }] }) }, 'problem', ['token:ok', 'application:ok', 'guild:ok', 'role:role_missing', 'invite:ok']],
    ['role of a bot', { guild: () => guild({ roles: [{ id: GUILD, permissions: '1' }, { id: ROLE, name: 'Dash', permissions: '0', managed: true, tags: { bot_id: BOT_USER } }] }) }, 'problem', ['token:ok', 'application:ok', 'guild:ok', 'role:role_unusable', 'invite:ok']],
    ['role from another integration', { guild: () => guild({ roles: [{ id: GUILD, permissions: '1' }, { id: ROLE, name: 'Booster', permissions: '0', managed: true, tags: { premium_subscriber: null } }] }) }, 'ok', ['token:ok', 'application:ok', 'guild:ok', 'role:ok', 'invite:ok']],
    ['no invite permission', { bot: () => json(200, { roles: [ROLE] }) }, 'problem', ['token:ok', 'application:ok', 'guild:ok', 'role:ok', 'invite:invite_permission_missing']],
    ['administrator role', { guild: () => guild({ roles: [{ id: GUILD, permissions: '0' }, { id: ROLE, name: 'Terms', permissions: '0' }, { id: '7', permissions: '8' }] }) }, 'ok', ['token:ok', 'application:ok', 'guild:ok', 'role:ok', 'invite:ok']],
    ['server owner', { guild: () => guild({ owner_id: BOT_USER }), bot: undefined }, 'ok', ['token:ok', 'application:ok', 'guild:ok', 'role:ok', 'invite:ok']],
    ['timeouts', { application: timeout, guild: timeout }, 'unavailable', ['token:timeout', 'application:timeout', 'guild:timeout', 'role:timeout', 'invite:timeout']],
    ['outage', { application: () => json(502), guild: () => json(503) }, 'unavailable', ['token:unavailable', 'application:unavailable', 'guild:unavailable', 'role:unavailable', 'invite:unavailable']],
    ['rate limited', { application: limited, guild: limited }, 'unavailable', ['token:rate_limited', 'application:rate_limited', 'guild:rate_limited', 'role:rate_limited', 'invite:rate_limited']],
  ]) {
    Object.assign(env.discord, unconfigured, FULL);
    answers = { ...working(), ...replies };
    discordCheck.reset();
    const result = await asAdmin(CHECK);
    assert.deepEqual(summary(result), { state, items }, name);
    assert.equal(result.body.check.retryAfter, name === 'rate limited' ? 30 : undefined, name);
  }
});

test('the Discord check is shared, kept briefly, repeated on request and waits out a rate limit', async () => {
  const asAdmin = await signedIn(ADMIN, { admin: true });
  Object.assign(env.discord, FULL);
  answers = { ...working(), guild: () => new Promise((resolve) => { setTimeout(() => resolve(guild()), 100); }) };
  calls = [];
  await Promise.all([asAdmin(CHECK), asAdmin(CHECK), asAdmin(CHECK, { method: 'POST' })]);
  assert.equal(calls.length, 3, 'Simultaneous requests ask Discord once');
  await asAdmin(CHECK);
  assert.equal(calls.length, 3);
  await asAdmin(CHECK, { method: 'POST' });
  assert.equal(calls.length, 6);
  // Different rules are a different question.
  env.discord.requireRole = 'false';
  await asAdmin(CHECK);
  assert.equal(calls.length, 9);

  answers.guild = () => json(429, { retry_after: 30 });
  await asAdmin(CHECK, { method: 'POST' });
  const waited = calls.length;
  answers = working();
  assert.equal((await asAdmin(CHECK, { method: 'POST' })).body.check.state, 'unavailable');
  assert.equal(calls.length, waited);
  // The time left counts down, and once it is over the check runs again.
  const rules = await require('../src/services/loginSettings').current();
  const later = (seconds) => discordCheck.check(rules, { fresh: true, now: Date.now() + seconds * 1000 });
  assert.ok((await later(20)).retryAfter <= 10);
  assert.equal(calls.length, waited);
  assert.equal((await later(31)).state, 'ok');
});

test('the user list and external API say when a flag was never checked, without changing the flags', async () => {
  const asAdmin = await signedIn(ADMIN, { admin: true });
  const key = await apiKeys.createKey({ name: 'Requirements', scopes: ['users:read'] }, '280000000000000002');
  for (const [settings, requirements] of [
    [{}, { in_dc_server: false, agree_terms: false }],
    [FULL, { in_dc_server: true, agree_terms: true }],
    [{ ...FULL, requireRole: 'false' }, { in_dc_server: true, agree_terms: false }],
  ]) {
    Object.assign(env.discord, unconfigured, settings);
    assert.deepEqual((await asAdmin('/api/admin/users')).body.requirements, requirements);
    assert.deepEqual((await asAdmin('/api/admin/users/discord-280000000000000002')).body.requirements, requirements);
    const { user } = await (await nativeFetch(`${base}/api/v1/users/280000000000000002`, { headers: { Authorization: `Bearer ${key.token}` } })).json();
    assert.deepEqual(user.requirements, requirements);
    assert.deepEqual(user.flags, { in_dc_server: true, agree_terms: true, banned: false });
    const schema = require('../src/openapi.json').components.schemas.User.properties;
    assert.deepEqual(Object.keys(user).sort(), Object.keys(schema).sort());
    assert.deepEqual(Object.keys(user.requirements), Object.keys(schema.requirements.properties));
  }
});

const RULES = '/api/admin/settings/discord/rules';
const triple = (requireGuild, autoJoin, requireRole) => ({ requireGuild, autoJoin, requireRole });
const ALL = triple(true, true, true);
const NONE = triple(false, false, false);
const FOLLOW = triple(null, null, null);
const ruleLogs = async () => (await db.listAdminLogs({ limit: 500 })).filter((entry) => entry.operate_type === 'admin_login_rules_update');

test('only an administrator with a CSRF token can change the rules, and only through their own route', async () => {
  Object.assign(env.discord, FULL);
  const body = { rules: NONE, stored: FOLLOW, confirmed: ['open'] };
  const visitor = await nativeFetch(`${base}${RULES}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.ok([401, 419].includes(visitor.status));
  const asMember = await signedIn('280000000000000001');
  assert.equal((await asMember(RULES, { method: 'POST', body })).status, 403);
  const asAdmin = await signedIn(ADMIN, { admin: true });
  assert.equal((await asAdmin(RULES, { method: 'POST', csrf: '', body })).status, 419);

  // The dashboard settings are saved as a whole and must not touch who may sign in.
  const { body: { config } } = await asAdmin('/api/admin/settings/dashboard');
  const columns = { login_require_guild: 0, login_auto_join: 0, login_require_role: 0 };
  assert.equal((await asAdmin('/api/admin/settings/dashboard', { method: 'POST', body: { config: { ...config, ...columns, ...NONE } } })).status, 200);
  assert.deepEqual(await db.getLoginRules(), FOLLOW);
  // And the other way round: rules survive a dashboard save.
  await db.saveLoginRules(ALL);
  await asAdmin('/api/admin/settings/dashboard', { method: 'POST', body: { config } });
  assert.deepEqual(await db.getLoginRules(), ALL);
  assert.deepEqual(await ruleLogs(), []);
});

test('malformed or contradictory rules are refused without asking Discord', async () => {
  Object.assign(env.discord, FULL);
  const asAdmin = await signedIn(ADMIN, { admin: true });
  calls = [];
  for (const body of [
    {}, { rules: ALL }, { rules: ALL, stored: {} }, { rules: {}, stored: FOLLOW }, { rules: 'off', stored: FOLLOW },
    { rules: triple(1, 1, 1), stored: FOLLOW }, { rules: triple('true', true, true), stored: FOLLOW }, { rules: triple(null, true, true), stored: FOLLOW },
    { rules: triple(false, false, true), stored: FOLLOW, confirmed: ['open'] }, { rules: triple(false, true, false), stored: FOLLOW, confirmed: ['open'] },
  ]) {
    const { status, body: { error } } = await asAdmin(RULES, { method: 'POST', body });
    assert.deepEqual([status, error], [400, 'LOGIN_RULES_INVALID'], JSON.stringify(body));
  }
  assert.deepEqual([await db.getLoginRules(), calls, await ruleLogs()], [FOLLOW, [], []]);
});

test('saved rules win over .env at once, and the log names the old and new values', async (t) => {
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'warn', () => {});
  Object.assign(env.discord, FULL, { requireRole: 'false' });
  answers = { ...working(), admin: () => member(ROLE) };
  const asAdmin = await signedIn(ADMIN, { admin: true });
  const { status, body } = await asAdmin(RULES, { method: 'POST', body: { rules: triple(true, false, true), stored: FOLLOW } });
  assert.equal(status, 200);
  assert.deepEqual(body.rules.requireRole, { enabled: true, source: 'saved', variable: 'DISCORD_REQUIRE_ROLE' });
  assert.deepEqual(body.rules.stored, triple(true, false, true));
  assert.deepEqual((await ruleLogs()).map((entry) => [entry.discord_id, entry.detailed]), [[ADMIN, '更新登入規則：必須加入社群 開啟（自動推算） → 開啟（後台設定）；自動加入社群 開啟（自動推算） → 關閉（後台設定）；必須有條款身分組 關閉（.env 設定） → 開啟（後台設定）']]);

  calls = [];
  answers = { member: unknownMember };
  assert.deepEqual(outcome(await login(t)), { where: '/auth/login', error: 'guild_required', flags: [0, 0], bot: ['GET'] });
  answers = { member: () => member() };
  assert.equal((await login(t)).error, 'terms');

  // Back to .env.
  answers = { ...working(), admin: () => member() };
  assert.equal((await asAdmin(RULES, { method: 'POST', body: { rules: null, stored: triple(true, false, true) } })).status, 200);
  assert.deepEqual(await db.getLoginRules(), FOLLOW);
  answers = { member: () => member() };
  assert.equal((await login(t)).error, null);
  assert.match((await ruleLogs())[0].detailed + (await ruleLogs())[1].detailed, /必須有條款身分組 開啟（後台設定） → 關閉（.env 設定）/);
  // Saving what is already there changes nothing and is not logged again.
  assert.equal((await asAdmin(RULES, { method: 'POST', body: { rules: null, stored: FOLLOW } })).status, 200);
  assert.equal((await ruleLogs()).length, 2);
});

test('switching a check on needs Discord to confirm it now; nothing is saved otherwise', async (t) => {
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'warn', () => {});
  const asAdmin = await signedIn(ADMIN, { admin: true });
  const before = (await ruleLogs()).length;
  const attempt = async (rules, extra = {}) => {
    const { status, body } = await asAdmin(RULES, { method: 'POST', body: { rules, stored: await db.getLoginRules(), confirmed: ['open', 'self_role', 'self_guild'], ...extra } });
    return { status, error: body.error, params: body.params };
  };
  // Settings that are missing are named before Discord is asked.
  for (const [settings, errors] of [[{}, ['GUILD_ID_MISSING', 'BOT_TOKEN_MISSING', 'ROLE_ID_MISSING']], [{ guildId: GUILD, botToken: BOT_TOKEN }, ['ROLE_ID_MISSING']]]) {
    Object.assign(env.discord, unconfigured, settings);
    calls = [];
    const refused = await attempt(ALL);
    assert.deepEqual([refused.status, refused.error, refused.params.errors.map(({ code }) => code)], [409, 'LOGIN_RULES_INCOMPLETE', errors]);
    assert.deepEqual(calls, []);
  }

  Object.assign(env.discord, unconfigured, FULL, { requireGuild: 'false' });
  answers = { ...working(), admin: () => member(ROLE) };
  // A good answer from a moment ago is not enough.
  await discordCheck.check(await require('../src/services/loginSettings').current(ALL));
  answers.guild = () => json(404, { code: 10004 });
  let refused = await attempt(ALL);
  assert.deepEqual([refused.status, refused.error], [409, 'LOGIN_RULES_CHECK_FAILED']);
  assert.equal(refused.params.check.items.find(({ key }) => key === 'guild').reason, 'bot_not_in_guild');
  answers.guild = timeout;
  refused = await attempt(ALL);
  assert.deepEqual([refused.status, refused.error], [409, 'LOGIN_RULES_CHECK_UNAVAILABLE']);
  // The rules are fine, but whether this administrator meets them is unknown.
  answers = { ...working(), admin: () => json(500) };
  assert.equal((await attempt(ALL)).error, 'LOGIN_RULES_CHECK_UNAVAILABLE');
  assert.deepEqual([await db.getLoginRules(), (await ruleLogs()).length], [FOLLOW, before]);

  answers = { ...working(), admin: () => member(ROLE) };
  assert.equal((await attempt(ALL)).status, 200);
  assert.deepEqual(await db.getLoginRules(), ALL);
});

test('checks can always be switched off, however broken the bot is', async (t) => {
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'warn', () => {});
  const asAdmin = await signedIn(ADMIN, { admin: true });
  for (const broken of [() => json(401, {}), timeout, () => json(404, { code: 10004 }), () => json(429, { retry_after: 60 })]) {
    Object.assign(env.discord, unconfigured, FULL);
    answers = { application: broken, guild: broken, bot: broken, admin: broken };
    for (const next of [triple(true, false, true), triple(true, false, false), NONE]) {
      const { status, body } = await asAdmin(RULES, { method: 'POST', body: { rules: next, stored: await db.getLoginRules(), confirmed: ['open', 'self_unknown'] } });
      assert.equal(status, 200, JSON.stringify([next, body]));
    }
    await db.saveLoginRules({});
  }
  // Also when the settings themselves are what stops everyone.
  Object.assign(env.discord, unconfigured, { requireGuild: 'treu', requireRole: 'true' });
  assert.equal((await start()).location, '/auth/login?auth_error=login_rules_invalid');
  assert.equal((await asAdmin(RULES, { method: 'POST', body: { rules: NONE, stored: FOLLOW, confirmed: ['open'] } })).status, 200);
  assert.equal((await login(t)).error, null);
  // Going back to rules that refuse everyone is not accepted.
  const back = await asAdmin(RULES, { method: 'POST', body: { rules: null, stored: NONE } });
  assert.deepEqual([back.status, back.body.error], [409, 'LOGIN_RULES_INCOMPLETE']);
  assert.deepEqual(await db.getLoginRules(), NONE);
});

test('a switch that could not be read counts as new, and saving names what is wrong in .env', async (t) => {
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'warn', () => {});
  const asAdmin = await signedIn(ADMIN, { admin: true });
  const post = async (rules, extra = {}) => asAdmin(RULES, { method: 'POST', body: { rules, stored: await db.getLoginRules(), ...extra } });
  for (const broken of ['requireGuild', 'autoJoin', 'requireRole']) {
    Object.assign(env.discord, unconfigured, FULL, { [broken]: 'ture' });
    answers = { ...working(), guild: () => json(404, { code: 10004 }), admin: unknownMember };
    const refused = await post(ALL);
    assert.deepEqual([refused.status, refused.body.error], [409, 'LOGIN_RULES_CHECK_FAILED'], broken);
    // The page and the refusal both name the variable.
    const variable = { requireGuild: 'DISCORD_REQUIRE_GUILD', autoJoin: 'DISCORD_AUTO_JOIN', requireRole: 'DISCORD_REQUIRE_ROLE' }[broken];
    const problem = { code: 'SWITCH_INVALID', setting: broken, variable };
    assert.deepEqual((await asAdmin('/api/admin/settings/discord')).body.rules.errors, [problem]);
    await db.saveLoginRules(ALL);
    const back = await post(null);
    assert.deepEqual([back.body.error, back.body.params], ['LOGIN_RULES_INCOMPLETE', { errors: [problem] }]);
    await db.saveLoginRules({});
  }
  // Saving rules that still refuse everyone is not reported as a success, even when nothing changes.
  Object.assign(env.discord, unconfigured, { guildId: GUILD });
  await db.saveLoginRules(triple(true, true, false));
  const same = await post(triple(true, true, false));
  assert.deepEqual([same.status, same.body.error], [409, 'LOGIN_RULES_INCOMPLETE']);
});

test('switching automatic join off while Discord is silent warns the administrator but still saves', async (t) => {
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'warn', () => {});
  Object.assign(env.discord, FULL);
  const asAdmin = await signedIn(ADMIN, { admin: true });
  const off = triple(true, false, true);
  answers = { ...working(), admin: timeout };
  const asked = await asAdmin(RULES, { method: 'POST', body: { rules: off, stored: FOLLOW } });
  assert.deepEqual([asked.body.error, asked.body.params], ['LOGIN_RULES_CONFIRM_REQUIRED', { confirm: ['self_unknown'] }]);
  assert.deepEqual(await db.getLoginRules(), FOLLOW);
  assert.equal((await asAdmin(RULES, { method: 'POST', body: { rules: off, stored: FOLLOW, confirmed: ['self_unknown'] } })).status, 200);
  // Relaxing the role check alone adds no such risk.
  assert.equal((await asAdmin(RULES, { method: 'POST', body: { rules: triple(true, false, false), stored: off } })).status, 200);
});

test('risky changes need the matching confirmation first', async (t) => {
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'warn', () => {});
  const asAdmin = await signedIn(ADMIN, { admin: true });
  for (const [name, saved, rules, admin, confirm] of [
    ['opening the site', ALL, NONE, undefined, ['open']],
    ['administrator without the role', NONE, ALL, () => member('999'), ['self_role']],
    // Dash would add them to the server, but not give them the role.
    ['administrator outside the server', NONE, ALL, unknownMember, ['self_role']],
    ['administrator outside the server without automatic join', NONE, triple(true, false, true), unknownMember, ['self_guild']],
    ['administrator who would be added automatically', NONE, triple(true, true, false), unknownMember, []],
    ['administrator who meets the rules', NONE, ALL, () => member(ROLE), []],
    ['automatic join off while outside the server', triple(true, true, false), triple(true, false, false), unknownMember, ['self_guild']],
  ]) {
    Object.assign(env.discord, unconfigured, FULL);
    await db.saveLoginRules(saved);
    answers = { ...working(), ...(admin ? { admin } : {}) };
    const body = { rules, stored: saved };
    if (confirm.length) {
      for (const confirmed of [undefined, [], ['something'], 'open']) {
        const asked = await asAdmin(RULES, { method: 'POST', body: { ...body, confirmed } });
        assert.deepEqual([asked.status, asked.body.error, asked.body.params], [409, 'LOGIN_RULES_CONFIRM_REQUIRED', { confirm }], name);
      }
      assert.deepEqual(await db.getLoginRules(), saved, name);
    }
    assert.equal((await asAdmin(RULES, { method: 'POST', body: { ...body, confirmed: confirm } })).status, 200, name);
    assert.deepEqual(await db.getLoginRules(), rules, name);
  }
});

test('a change based on rules someone else has replaced is refused, even while Discord is being asked', async (t) => {
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'warn', () => {});
  Object.assign(env.discord, FULL);
  const asAdmin = await signedIn(ADMIN, { admin: true });
  await db.saveLoginRules(NONE);
  answers = working();
  const stale = await asAdmin(RULES, { method: 'POST', body: { rules: ALL, stored: FOLLOW } });
  assert.deepEqual([stale.status, stale.body.error], [409, 'LOGIN_RULES_CHANGED']);

  const before = (await ruleLogs()).length;
  answers = { ...working(), admin: async () => { await db.saveLoginRules(triple(true, false, false)); return member(ROLE); } };
  const overtaken = await asAdmin(RULES, { method: 'POST', body: { rules: ALL, stored: NONE } });
  assert.deepEqual([overtaken.status, overtaken.body.error], [409, 'LOGIN_RULES_CHANGED']);
  assert.deepEqual([await db.getLoginRules(), (await ruleLogs()).length], [triple(true, false, false), before]);
});

test('the host command opens a locked site for the running Dash without a restart', async (t) => {
  const run = (...args) => {
    const result = spawnSync(process.execPath, ['--no-warnings', 'scripts/login-rules.js', ...args], {
      cwd: path.join(__dirname, '..'), encoding: 'utf8', windowsHide: true,
      env: { ...process.env, DISCORD_GUILD_ID: GUILD, DISCORD_BOT_TOKEN: BOT_TOKEN, DISCORD_TERMS_ROLE_ID: ROLE },
    });
    assert.ok(!`${result.stdout}${result.stderr}`.includes(BOT_TOKEN));
    return { status: result.status, output: `${result.stdout}${result.stderr}` };
  };
  Object.assign(env.discord, FULL);
  answers = { member: () => json(401, {}) };
  assert.equal((await login(t)).error, 'discord_check_failed');
  const shown = run();
  assert.equal(shown.status, 0, shown.output);
  assert.match(shown.output, /server membership on \(automatic\), automatic join on \(automatic\), terms role on \(automatic\)/);
  assert.deepEqual(await db.getLoginRules(), FOLLOW);

  const opened = run('open');
  assert.equal(opened.status, 0, opened.output);
  assert.match(opened.output, /server membership off \(saved in the admin console\)[\s\S]*any Discord account can sign in/);
  assert.equal((await login(t)).error, null);
  assert.equal(run('env').status, 0);
  assert.deepEqual(await db.getLoginRules(), FOLLOW);
  assert.equal((await login(t)).error, 'discord_check_failed');
  for (const args of [['close'], ['open', 'now'], ['toString']]) assert.equal(run(...args).status, 1);
  assert.match(run('--help').output, /npm run login:rules:open/);
  assert.deepEqual(await db.getLoginRules(), FOLLOW);
});
