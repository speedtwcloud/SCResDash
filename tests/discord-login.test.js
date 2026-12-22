// Signs in through the real routes while Discord itself is simulated at the network layer.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { once } = require('node:events');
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

beforeEach(() => {
  discordId = String(300000000000000000n + BigInt(nextId++));
  calls = [];
  answers = {};
  Object.assign(env.discord, unconfigured);
  discordCheck.reset();
});

after(async () => {
  globalThis.fetch = nativeFetch;
  if (server) { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
  db.close();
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
  const user = db.getUser(discordId);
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

function inspectSession(cookie) {
  const token = cookie.split('=')[1];
  return db.findSessionByTokenHash(crypto.createHmac('sha256', env.sessionSecret).update(token).digest('hex'));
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
  db.upsertUserFromDiscord({ discord_id: discordId, discord_name: 'Banned', email: 'banned@example.test' }, { inDiscord: true, agreeTerms: true });
  db.setUserBan(discordId, { ban: true, ban_reason: 'spam', ban_expiry: 'never' });
  answers.member = () => member();
  assert.equal((await login(t)).error, 'banned');
});

test('the admin list, its status filter, the external API and panel access agree on every account state', async () => {
  const { cookie } = await start();
  const session = inspectSession(cookie);
  const adminId = '290000000000000001';
  const save = (id, inDiscord, agreeTerms) => db.upsertUserFromDiscord({ discord_id: id, discord_name: `State ${id}`, email: `${id}@example.test` }, { inDiscord, agreeTerms });
  save(adminId, true, true);
  db.updateUserAdmin(adminId, true);
  const key = apiKeys.createKey({ name: 'State test', scopes: ['users:read'], rate_limit: 600 }, adminId);
  const bans = { none: null, active: { ban: true, ban_reason: 'spam', ban_expiry: 'never' }, ended: { ban: true, ban_reason: 'spam', ban_expiry: '2020-01-01T00:00:00.000Z' } };
  const expected = { normal: [], incomplete: [], banned: [] };
  let number = 10;
  for (const [ban, values] of Object.entries(bans)) {
    for (const [inDiscord, agreeTerms] of [[true, true], [true, false], [false, true], [false, false]]) {
      const id = `2900000000000000${number++}`;
      save(id, inDiscord, agreeTerms);
      if (values) db.setUserBan(id, values);
      const state = ban === 'active' ? 'banned' : inDiscord && agreeTerms ? 'normal' : 'incomplete';
      expected[state].push(id);

      const external = await nativeFetch(`${base}/api/v1/users/${id}`, { headers: { Authorization: `Bearer ${key.token}` } });
      const { user } = await external.json();
      assert.equal(user.status.key, state, `${ban} ${inDiscord} ${agreeTerms}`);
      assert.deepEqual([user.flags.in_dc_server, user.flags.agree_terms, user.flags.banned], [inDiscord, agreeTerms, ban === 'active']);

      db.attachSessionUser(session.id, id);
      const credentials = await nativeFetch(`${base}/api/panel/initial-credentials`, { headers: { Cookie: cookie } });
      assert.equal(credentials.status, state === 'normal' ? 200 : 403, `${ban} ${inDiscord} ${agreeTerms}`);
    }
  }
  db.attachSessionUser(session.id, adminId);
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
    db.upsertUserFromDiscord({ discord_id: discordId, discord_name: 'Admin', email: 'admin@example.test' }, { inDiscord: true, agreeTerms: true });
    db.updateUserAdmin(discordId, true);
    const { cookie, location } = await start();
    Object.assign(env.discord, settings);
    calls = [];
    const callback = await nativeFetch(`${base}/auth/discord/callback?state=${new URL(location).searchParams.get('state')}&code=code`, { headers: { Cookie: cookie }, redirect: 'manual' });
    assert.equal(callback.headers.get('location'), '/auth/login?auth_error=login_rules_invalid');
    assert.deepEqual(calls, []);
    assert.equal(inspectSession(cookie).discord_id, null);
  }
});

// Signs in a stored account directly, for the parts of the site behind the login.
async function signedIn(id, { admin = false } = {}) {
  db.upsertUserFromDiscord({ discord_id: id, discord_name: 'Signed in', email: `${id}@example.test` }, { inDiscord: true, agreeTerms: true });
  db.updateUserAdmin(id, admin);
  const { cookie } = await start();
  const session = inspectSession(cookie);
  db.attachSessionUser(session.id, id);
  return async (pathname, { method = 'GET', csrf = session.csrf_token } = {}) => {
    const response = await nativeFetch(`${base}${pathname}`, { method, headers: { Cookie: cookie, ...(csrf ? { 'X-CSRF-Token': csrf } : {}) } });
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
  const asAdmin = await signedIn('280000000000000002', { admin: true });
  assert.equal((await asAdmin(CHECK, { method: 'POST', csrf: '' })).status, 419);
  assert.deepEqual(calls, []);

  const { body } = await asAdmin('/api/admin/settings/discord');
  assert.deepEqual(calls, [], 'The page itself never waits for Discord');
  assert.deepEqual(body.rules, {
    requireGuild: { enabled: true, source: 'auto', variable: 'DISCORD_REQUIRE_GUILD' },
    autoJoin: { enabled: false, source: 'env', variable: 'DISCORD_AUTO_JOIN' },
    requireRole: { enabled: true, source: 'auto', variable: 'DISCORD_REQUIRE_ROLE' },
    blocked: false, errors: [], warnings: [],
  });
  env.discord.requireRole = 'maybe';
  const broken = (await asAdmin('/api/admin/settings/discord')).body.rules;
  assert.deepEqual([broken.blocked, broken.errors], [true, [{ code: 'SWITCH_INVALID', setting: 'requireRole' }]]);
  assert.deepEqual(summary(await asAdmin(CHECK)), { state: 'blocked', items: [] });
});

test('the Discord check covers only what the rules need', async () => {
  const asAdmin = await signedIn('280000000000000002', { admin: true });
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
  const asAdmin = await signedIn('280000000000000002', { admin: true });
  const limited = () => json(429, { message: 'You are being rate limited.', retry_after: 30, global: false });
  for (const [name, replies, state, items] of [
    ['invalid token', { application: () => json(401, {}), guild: () => json(401, {}) }, 'problem', ['token:token_invalid', 'application:skipped', 'guild:skipped', 'role:skipped', 'invite:skipped']],
    ['another application', { application: () => json(200, { id: '555', bot: { id: BOT_USER } }) }, 'problem', ['token:ok', 'application:application_mismatch', 'guild:ok', 'role:ok', 'invite:ok']],
    ['bot not in the server', { guild: () => json(404, { code: 10004, message: 'Unknown Guild' }) }, 'problem', ['token:ok', 'application:ok', 'guild:bot_not_in_guild', 'role:skipped', 'invite:skipped']],
    ['no access to the server', { guild: () => json(403, { code: 50001, message: 'Missing Access' }) }, 'problem', ['token:ok', 'application:ok', 'guild:bot_not_in_guild', 'role:skipped', 'invite:skipped']],
    ['server ID refused', { guild: () => json(400, { code: 50035, message: 'Invalid Form Body' }) }, 'problem', ['token:ok', 'application:ok', 'guild:guild_id_invalid', 'role:skipped', 'invite:skipped']],
    ['role deleted', { guild: () => guild({ roles: [{ id: GUILD, permissions: '1' }] }) }, 'problem', ['token:ok', 'application:ok', 'guild:ok', 'role:role_missing', 'invite:ok']],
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
  const asAdmin = await signedIn('280000000000000002', { admin: true });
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
  const rules = require('../src/services/loginSettings').current();
  const later = (seconds) => discordCheck.check(rules, { fresh: true, now: Date.now() + seconds * 1000 });
  assert.ok((await later(20)).retryAfter <= 10);
  assert.equal(calls.length, waited);
  assert.equal((await later(31)).state, 'ok');
});

test('the user list and external API say when a flag was never checked, without changing the flags', async () => {
  const asAdmin = await signedIn('280000000000000002', { admin: true });
  const key = apiKeys.createKey({ name: 'Requirements', scopes: ['users:read'] }, '280000000000000002');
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
