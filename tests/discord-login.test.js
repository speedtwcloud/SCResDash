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

const GUILD = '111';
const ROLE = '222';
const BOT_TOKEN = 'bot-token-value';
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
