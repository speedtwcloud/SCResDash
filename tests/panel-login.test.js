const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { once } = require('node:events');
const { openDatabase } = require('../src/database');
const { databaseFixture } = require('./database-fixture');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-panel-login-test-'));
const fixture = databaseFixture(path.join(directory, 'test.sqlite'));
for (const [, name] of fs.readFileSync(path.join(__dirname, '../src/env.js'), 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)) process.env[name] = '';
Object.assign(process.env, {
  NODE_ENV: 'test', DATABASE_PATH: path.join(directory, 'test.sqlite'),
  SESSION_SECRET: crypto.randomBytes(32).toString('hex'), APP_URL: 'http://localhost:3000',
  ALLOW_DEV_LOGIN: 'false', DISCORD_CLIENT_ID: 'test-client', DISCORD_CLIENT_SECRET: 'test-secret',
  PANEL_URL: 'https://panel.example.test', PANEL_APPLICATION_API_KEY: 'test-key',
});
const db = require('../src/db');
const env = require('../src/env');
const discord = require('../src/services/discord');
const pterodactyl = require('../src/services/pterodactyl');
const panelAccounts = require('../src/services/panelAccounts');
const nativeFetch = globalThis.fetch;
const panelUsers = new Map();
const panelPasswords = new Map();
const panelRequests = [];
const panelServers = [];
let server, base, inspection, profile, nextPanelId = 1, nextDiscordId = 1, rejectPasswordWrite = false;

function response(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

before(async () => {
  await fixture.setup();
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(input);
    if (url.hostname !== 'panel.example.test') {
      assert.ok(['localhost', '127.0.0.1'].includes(url.hostname), 'Tests must not contact external services');
      return nativeFetch(input, options);
    }
    const method = options.method || 'GET';
    const body = options.body ? JSON.parse(options.body) : null;
    panelRequests.push({ method, path: url.pathname, body });
    if (url.pathname === '/api/application/servers') return response({ data: panelServers.map((attributes) => ({ attributes })) });
    const suffix = url.pathname.replace('/api/application/users', '');
    if (rejectPasswordWrite && body?.password) {
      return response({ errors: [{ detail: `Rejected password ${body.password}` }] }, 422);
    }
    if (method === 'POST') {
      const { password, ...attributes } = body;
      attributes.id = nextPanelId++;
      panelUsers.set(attributes.id, attributes);
      panelPasswords.set(attributes.id, password);
      return response({ attributes }, 201);
    }
    if (method === 'PATCH') {
      const id = Number(suffix.slice(1));
      const current = panelUsers.get(id);
      if (!current) return response({}, 404);
      if (current.root_admin) return response({ errors: [{ detail: 'Root admins cannot be edited via the application API.' }] }, 403);
      const { password, ...attributes } = body;
      Object.assign(current, attributes);
      if (password) panelPasswords.set(id, password);
      return response({ attributes: current });
    }
    if (suffix.startsWith('/external/')) {
      const found = [...panelUsers.values()].find((user) => user.external_id === suffix.slice('/external/'.length));
      return found ? response({ attributes: found }) : response({}, 404);
    }
    if (suffix) {
      const found = panelUsers.get(Number(suffix.slice(1)));
      return found ? response({ attributes: found }) : response({}, 404);
    }
    const [filter, value] = [...url.searchParams.entries()].find(([key]) => key.startsWith('filter[')) || [];
    const field = filter?.slice(7, -1);
    // The panels filter by substring without regard to case; Dash must check exact matches itself.
    const found = [...panelUsers.values()].filter((user) => String(user[field] ?? '').toLowerCase().includes(String(value).toLowerCase()));
    return response({ data: found.map((attributes) => ({ attributes })) });
  };

  // Exercise the production router on an ephemeral loopback port.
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
  inspection = await openDatabase(env.database);
});

beforeEach((t) => {
  profile = { discord_id: String(200000000000000000n + BigInt(nextDiscordId++)), discord_name: 'New member', discord_username: `member.${nextDiscordId}`, email: `member-${nextDiscordId}@example.test`, avatar_url: '' };
  panelRequests.length = 0;
  rejectPasswordWrite = false;
  t.mock.method(discord, 'exchangeCode', async () => ({ access_token: 'test-access-token' }));
  t.mock.method(discord, 'fetchCurrentUser', async () => profile);
  t.mock.method(discord, 'fetchGuildMember', async () => { throw new Error('No server is configured, so membership must not be looked up.'); });
});

after(async () => {
  globalThis.fetch = nativeFetch;
  if (server) { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
  inspection?.close();
  await db.close();
  await fixture.cleanup();
  assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
  assert.ok(path.basename(directory).startsWith('dash-panel-login-test-'));
  fs.rmSync(directory, { recursive: true, force: true });
});

async function request(endpoint, session = {}, options = {}) {
  const result = await nativeFetch(`${base}${endpoint}`, {
    ...options,
    headers: { ...(session.cookie ? { Cookie: session.cookie } : {}),
      ...(session.csrf ? { 'X-CSRF-Token': session.csrf } : {}),
      ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
  });
  return { status: result.status, headers: result.headers, body: await result.json() };
}

async function login() {
  const start = await nativeFetch(`${base}/auth/discord`, { redirect: 'manual' });
  const startCookie = start.headers.get('set-cookie').split(';')[0];
  const state = new URL(start.headers.get('location')).searchParams.get('state');
  const callback = await nativeFetch(`${base}/auth/discord/callback?state=${state}&code=test-code`, {
    headers: { Cookie: startCookie }, redirect: 'manual',
  });
  assert.equal(callback.status, 302);
  // A successful login issues a new session cookie; a failed one keeps the anonymous session.
  const loginCookie = callback.headers.getSetCookie().find((value) => value.startsWith('dash_session='));
  const cookie = loginCookie ? loginCookie.split(';')[0] : startCookie;
  if (loginCookie) {
    assert.notEqual(cookie, startCookie);
    assert.equal((await request('/api/bootstrap', { cookie: startCookie })).body.user, null);
  }
  const bootstrap = await request('/api/bootstrap', { cookie });
  return { cookie, csrf: bootstrap.body.csrfToken, location: callback.headers.get('location'), bootstrap: bootstrap.body };
}

async function credentials(session) {
  const result = await request('/api/panel/initial-credentials', session);
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('cache-control'), 'no-store');
  return result.body.credentials;
}

test('first OAuth login creates a usable random panel password and privately delivers it', async () => {
  const session = await login();
  assert.equal(session.location, '/dashboard');
  const initial = await credentials(session);
  assert.equal(initial.username, profile.discord_username);
  assert.equal(initial.email, profile.email);
  assert.match(initial.password, /^[A-Za-z0-9_-]{32}Aa1!$/);
  const created = panelRequests.find((item) => item.method === 'POST');
  assert.equal(created.body.password, initial.password);
  assert.equal(panelPasswords.get(session.bootstrap.user.panel_id), initial.password);
  assert.notEqual(initial.password, pterodactyl.generatePassword());
  assert.ok(!JSON.stringify(session).includes(initial.password));
  const saved = await inspection.prepare('SELECT * FROM panel_credentials WHERE discord_id = ?').get(profile.discord_id);
  assert.ok(!JSON.stringify(saved).includes(initial.password));
  assert.ok(!JSON.stringify(await db.getUser(profile.discord_id)).includes(initial.password));
  const logs = await inspection.prepare('SELECT * FROM user_log WHERE discord_id = ?').all(profile.discord_id);
  assert.ok(!JSON.stringify(logs).includes(initial.password));
  assert.ok(!JSON.stringify((await request('/api/bootstrap', session)).body).includes(initial.password));
  assert.deepEqual(await credentials(session), initial, 'Refreshing does not discard the password');
});

test('returning login preserves the password; acknowledgement removes it across sessions', async () => {
  const first = await login();
  const initial = await credentials(first);
  panelRequests.length = 0;
  const returning = await login();
  assert.equal(returning.location, '/dashboard');
  assert.deepEqual(await credentials(returning), initial);
  assert.ok(panelRequests.every((item) => item.method === 'GET'));
  const acknowledged = await request('/api/panel/initial-credentials', returning, {
    method: 'DELETE', body: JSON.stringify({ id: initial.id }),
  });
  assert.equal(acknowledged.status, 200);
  assert.equal(await credentials(first), null);
  assert.equal(await credentials(await login()), null);
  assert.equal(panelPasswords.get(first.bootstrap.user.panel_id), initial.password);
});

test('a ban set while the panel account is being prepared refuses the login', async (t) => {
  const panelAccounts = require('../src/services/panelAccounts');
  const prepare = panelAccounts.ensurePanelUser;
  t.mock.method(panelAccounts, 'ensurePanelUser', async (user) => {
    const panelUser = await prepare(user);
    await db.setUserBan(user.discord_id, { ban: true, ban_reason: 'spam', ban_expiry: 'never' });
    return panelUser;
  });
  const refused = await login();
  assert.match(refused.location, /auth_error=banned/);
  assert.equal(refused.bootstrap.user, null);
  assert.equal((await request('/api/panel/initial-credentials', refused)).status, 401);
});

test('credentials require the owner session and acknowledgement requires CSRF and a matching ID', async () => {
  const owner = await login();
  const initial = await credentials(owner);
  assert.equal((await request('/api/panel/initial-credentials')).status, 401);
  assert.equal((await request('/api/panel/initial-credentials', { cookie: owner.cookie }, {
    method: 'DELETE', body: JSON.stringify({ id: initial.id }),
  })).status, 419);
  assert.equal((await request('/api/panel/initial-credentials', owner, { method: 'DELETE', body: '{}' })).status, 400);
  profile = { ...profile, discord_id: '299999999999999999', discord_username: 'other.member', email: 'other-member@example.test' };
  const other = await login();
  const otherCredentials = await credentials(other);
  assert.notEqual(otherCredentials.password, initial.password);
  await request('/api/panel/initial-credentials', other, { method: 'DELETE', body: JSON.stringify({ id: initial.id }) });
  assert.deepEqual(await credentials(owner), initial);
  assert.deepEqual(await credentials(other), otherCredentials);
});

test('matching existing accounts by external ID, panel ID, email or username never resets passwords', async () => {
  for (const match of ['external', 'panel', 'email', 'username']) {
    profile = { ...profile, discord_id: String(300000000000000000n + BigInt(nextDiscordId++)), discord_username: `${match}.member`, email: `${match}@example.test` };
    // Listed first by the substring filter, but not an exact match.
    const decoy = nextPanelId++;
    panelUsers.set(decoy, { id: decoy, username: `${profile.discord_id}0`, email: `old-${profile.email}`, external_id: null });
    const id = nextPanelId++;
    panelUsers.set(id, {
      id, external_id: match === 'external' ? profile.discord_id : null,
      username: ['panel', 'username'].includes(match) ? profile.discord_id : `existing-${id}`,
      email: match === 'username' ? 'old-email@example.test' : profile.email,
      first_name: env.branding.name, last_name: 'Old name', language: 'en',
    });
    panelPasswords.set(id, 'Existing-password-kept');
    if (match === 'panel') {
      await db.upsertUserFromDiscord(profile, { inDiscord: true, agreeTerms: true });
      await db.updateUserPanelId(profile.discord_id, id);
    }
    panelRequests.length = 0;
    const session = await login();
    assert.equal(session.location, '/dashboard');
    assert.equal(session.bootstrap.user.panel_id, id, match);
    assert.equal(await credentials(session), null, match);
    assert.ok(panelRequests.every((item) => item.method !== 'POST' && !item.body?.password), match);
    assert.equal(panelPasswords.get(id), 'Existing-password-kept');
    assert.equal(panelUsers.get(id).username, profile.discord_username, match);
    assert.equal(panelUsers.get(id).external_id, profile.discord_id, match);
    assert.equal(panelUsers.get(id).last_name, profile.discord_id, match);
  }
});

test('OAuth links root admins read-only and recommends provider-specific corrections after login', async () => {
  profile.discord_username = '_root.admin_';
  const id = nextPanelId++;
  const original = { id, username: 'panel-admin', email: profile.email, root_admin: true, is_managed_externally: false };
  const panelUser = { ...original };
  panelUsers.set(id, panelUser);
  const reviewPath = '/api/panel/profile-review';
  assert.equal((await request(reviewPath)).status, 401);
  const originalProvider = env.panelProvider;
  try {
    for (const provider of ['pterodactyl', 'pelican']) {
      env.panelProvider = provider;
      const session = await login();
      assert.equal(session.location, '/dashboard?review-panel-profile=1');
      const stored = await db.getUser(profile.discord_id);
      assert.equal(stored.panel_id, id);
      assert.equal(stored.panel_username, 'panel-admin');
      assert.equal(stored.panel_managed_externally, 0);
      assert.equal(stored.admin, 0);
      assert.equal(await credentials(session), null);
      const result = await request(reviewPath, session);
      assert.equal(result.status, 200);
      assert.equal(result.headers.get('cache-control'), 'no-store');
      // Pterodactyl usernames must start and end with a letter or digit.
      const username = provider === 'pelican' ? '_root.admin_' : 'root.admin';
      assert.deepEqual(result.body.review, { externalId: profile.discord_id, username, panelUrl: env.activePanel.panelUrl });
      const reset = await request('/api/panel/reset-password', session, { method: 'POST', body: '{}' });
      assert.equal(reset.status, 403);
      assert.deepEqual(panelUser, original);

      panelUser.external_id = 'another-user';
      assert.equal((await request(reviewPath, session)).body.review, null);
      panelUser.external_id = profile.discord_id;
      assert.deepEqual((await request(reviewPath, session)).body.review, { username, panelUrl: env.activePanel.panelUrl });
      panelUser.username = username;
      assert.equal((await login()).location, '/dashboard');
      assert.equal((await request(reviewPath, session)).body.review, null);
      delete panelUser.external_id;
      panelUser.username = original.username;
    }
    assert.ok(panelRequests.every((item) => item.method === 'GET'));
  } finally { env.panelProvider = originalProvider; }
});

test('failed creation does not log in or retain a password and errors redact submitted passwords', async (t) => {
  const errors = [];
  t.mock.method(console, 'error', (...args) => errors.push(args));
  rejectPasswordWrite = true;
  const session = await login();
  assert.match(session.location, /auth_error=panel_sync_failed/);
  assert.equal(session.bootstrap.user, null);
  assert.equal(await db.getPanelCredentials(profile.discord_id), null);
  const submittedPassword = panelRequests.find((item) => item.method === 'POST').body.password;
  assert.equal(errors.length, 1);
  assert.ok(!JSON.stringify(errors).includes(submittedPassword));
  assert.ok(!errors[0][1].message.includes(submittedPassword));
  rejectPasswordWrite = false;
  const retry = await login();
  assert.equal(retry.location, '/dashboard');
  assert.ok((await credentials(retry)).password);
});

test('password reset discards the original hint only after the panel accepts the new password', async () => {
  const session = await login();
  const initial = await credentials(session);
  rejectPasswordWrite = true;
  const failed = await request('/api/panel/reset-password', session, { method: 'POST', body: '{}' });
  assert.equal(failed.status, 422);
  assert.deepEqual(await credentials(session), initial);
  rejectPasswordWrite = false;
  const reset = await request('/api/panel/reset-password', session, { method: 'POST', body: '{}' });
  assert.equal(reset.status, 200);
  assert.notEqual(reset.body.temporaryPassword, initial.password);
  assert.equal(panelPasswords.get(session.bootstrap.user.panel_id), reset.body.temporaryPassword);
  assert.equal(await credentials(session), null);
});

test('pending credentials survive database reopening but expire and fail closed when corrupted', async () => {
  const session = await login();
  const initial = await credentials(session);
  await db.close(); await db.init();
  assert.deepEqual(await credentials(session), initial);
  await inspection.prepare("UPDATE panel_credentials SET encrypted_credentials = 'invalid' WHERE discord_id = ?").run(profile.discord_id);
  assert.equal(await credentials(session), null);
  assert.equal(await db.getPanelCredentials(profile.discord_id), null);
  // Recreate a deleted panel account to get a new initial credential.
  panelUsers.delete(session.bootstrap.user.panel_id);
  await login();
  assert.ok(await credentials(session));
  await inspection.prepare("UPDATE panel_credentials SET expires_at = '2000-01-01T00:00:00.000Z' WHERE discord_id = ?").run(profile.discord_id);
  assert.equal(await credentials(session), null);
  assert.equal(await inspection.prepare('SELECT * FROM panel_credentials WHERE discord_id = ?').get(profile.discord_id), undefined);
});

test('panel changes hide stale credentials and delayed acknowledgements cannot delete replacements', async () => {
  const session = await login();
  const initial = await credentials(session);
  await db.updateUserPanelId(profile.discord_id, 99999);
  assert.equal(await credentials(session), null);
  panelUsers.delete(session.bootstrap.user.panel_id);
  await panelAccounts.ensurePanelUser(await db.getUser(profile.discord_id));
  const replacement = await credentials(session);
  assert.notEqual(replacement.id, initial.id);
  await request('/api/panel/initial-credentials', session, { method: 'DELETE', body: JSON.stringify({ id: initial.id }) });
  assert.deepEqual(await credentials(session), replacement);
});

test('membership and terms failures never provision or reveal panel credentials', async (t) => {
  const { guildId, termsRoleId, botToken } = env.discord;
  Object.assign(env.discord, { guildId: '111', termsRoleId: '222', botToken: 'test-bot-token' });
  t.mock.method(discord, 'addGuildMember', async () => {});
  try {
    for (const [member, error] of [[null, 'not_in_discord'], [{ roles: ['999'] }, 'terms']]) {
      t.mock.method(discord, 'fetchGuildMember', async () => member);
      const session = await login();
      assert.match(session.location, new RegExp(`auth_error=${error}$`));
      assert.equal(session.bootstrap.user, null);
      assert.equal(panelRequests.length, 0);
      assert.equal(await db.getPanelCredentials(profile.discord_id), null);
    }
  } finally { Object.assign(env.discord, { guildId, termsRoleId, botToken }); }
});

test('Pelican OAuth login stores external management and refreshes pending credential names without resetting passwords', async () => {
  const originalProvider = env.panelProvider;
  env.panelProvider = 'pelican';
  try {
    Object.assign(profile, { discord_name: 'Pelican Member', discord_username: 'pelican.member' });
    const first = await login();
    assert.equal(first.location, '/dashboard');
    const initial = await credentials(first);
    const stored = await db.getUser(profile.discord_id);
    assert.equal(stored.discord_username, 'pelican.member');
    assert.equal(stored.panel_username, 'pelican.member');
    assert.equal(stored.panel_managed_externally, 1);
    assert.equal(panelUsers.get(stored.panel_id).external_id, profile.discord_id);

    // A new display name is not part of the Pelican account.
    profile.discord_name = 'Renamed Member';
    panelRequests.length = 0;
    assert.equal((await login()).location, '/dashboard');
    assert.ok(panelRequests.every((item) => item.method === 'GET'));
    assert.equal((await db.getUser(profile.discord_id)).discord_name, 'Renamed Member');

    profile.discord_username = 'renamed.member';
    panelRequests.length = 0;
    const second = await login();
    assert.equal(second.location, '/dashboard');
    const updated = await credentials(second);
    assert.equal(updated.id, initial.id);
    assert.equal(updated.username, 'renamed.member');
    assert.equal(updated.password, initial.password);
    assert.equal(panelPasswords.get(stored.panel_id), initial.password);
    assert.equal(panelRequests.some((item) => item.method === 'POST' || item.body?.password), false);
  } finally { env.panelProvider = originalProvider; }
});

test('Pterodactyl accounts use the Discord username, keep the Discord ID in last_name and ignore display name changes', async () => {
  const session = await login();
  const panelId = session.bootstrap.user.panel_id;
  const created = panelRequests.find((item) => item.method === 'POST');
  assert.equal(created.body.username, profile.discord_username);
  assert.equal(created.body.first_name, env.branding.name);
  assert.equal(created.body.last_name, profile.discord_id);
  profile.discord_name = 'Another display name';
  panelRequests.length = 0;
  assert.equal((await login()).location, '/dashboard');
  assert.ok(panelRequests.every((item) => item.method === 'GET'));
  assert.equal(panelUsers.get(panelId).username, profile.discord_username);
  assert.equal(panelUsers.get(panelId).last_name, profile.discord_id);
});

test('a username held by another panel account gets the Discord ID suffix and stays put on later logins', async () => {
  for (const existing of [false, true]) {
    const holder = nextPanelId++;
    const wanted = `taken.${holder}`;
    panelUsers.set(holder, { id: holder, external_id: 'someone-else', username: wanted, email: `holder-${holder}@example.test` });
    // A longer name containing the wanted one is not a collision.
    const similar = nextPanelId++;
    panelUsers.set(similar, { id: similar, external_id: 'another-one', username: `${wanted}.longer`, email: `similar-${similar}@example.test` });
    profile.discord_username = wanted;
    let id;
    if (existing) {
      id = nextPanelId++;
      panelUsers.set(id, { id, username: profile.discord_id, email: profile.email, first_name: env.branding.name, last_name: profile.discord_name, language: 'en' });
    }
    const session = await login();
    assert.equal(session.location, '/dashboard');
    id ??= session.bootstrap.user.panel_id;
    const fallback = `${wanted}-${profile.discord_id.slice(-4)}`;
    assert.equal(panelUsers.get(id).username, fallback, existing ? 'renamed' : 'created');
    assert.equal(panelUsers.get(holder).username, wanted);
    assert.equal((await db.getUser(profile.discord_id)).panel_username, fallback);
    panelRequests.length = 0;
    assert.equal((await login()).location, '/dashboard');
    assert.ok(panelRequests.every((item) => item.method === 'GET'));
    profile = { ...profile, discord_id: String(400000000000000000n + BigInt(nextDiscordId++)), email: `next-${nextDiscordId}@example.test` };
  }
});

test('users without a known Discord username keep their panel username; new accounts fall back to the Discord ID', async () => {
  const originalProvider = env.panelProvider;
  try {
    for (const provider of ['pterodactyl', 'pelican']) {
      env.panelProvider = provider;
      const id = nextPanelId++;
      panelUsers.set(id, { id, external_id: profile.discord_id, username: 'kept-name', email: profile.email, first_name: env.branding.name, last_name: 'Old name', is_managed_externally: true, language: 'en' });
      profile.discord_username = '';
      const session = await login();
      assert.equal(session.bootstrap.user.panel_id, id);
      assert.equal(panelUsers.get(id).username, 'kept-name', provider);
      assert.ok(panelRequests.every((item) => item.method !== 'PATCH' || item.body.username === 'kept-name'));

      profile = { ...profile, discord_id: String(500000000000000000n + BigInt(nextDiscordId++)), email: `unknown-${nextDiscordId}@example.test` };
      panelRequests.length = 0;
      await login();
      assert.equal(panelRequests.find((item) => item.method === 'POST').body.username, profile.discord_id, provider);
      profile = { ...profile, discord_id: String(500000000000000000n + BigInt(nextDiscordId++)), email: `unknown-${nextDiscordId}@example.test` };
    }
  } finally { env.panelProvider = originalProvider; }
});

test('Pterodactyl turns short or edge-punctuated Discord usernames into valid panel usernames', async () => {
  for (const discordUsername of ['_ab_', 'ab']) {
    profile = { ...profile, discord_id: String(600000000000000000n + BigInt(nextDiscordId++)), discord_username: discordUsername, email: `short-${nextDiscordId}@example.test` };
    const session = await login();
    assert.equal(session.location, '/dashboard');
    assert.equal(panelUsers.get(session.bootstrap.user.panel_id).username, `ab-${profile.discord_id.slice(-4)}`);
    panelRequests.length = 0;
    await login();
    assert.ok(panelRequests.every((item) => item.method === 'GET'), discordUsername);
  }
});

test('orphan servers match owners by the Discord ID in last_name and label unmatched owners by panel username', async () => {
  const session = await login();
  await inspection.prepare('UPDATE users SET admin = 1 WHERE discord_id = ?').run(profile.discord_id);
  const owner = { id: nextPanelId++, username: 'cleared.external', email: 'cleared@example.test', first_name: env.branding.name, last_name: profile.discord_id };
  const outsider = { id: nextPanelId++, username: 'outsider.name', email: 'outsider@example.test', first_name: 'Panel', last_name: '999999999999999999' };
  for (const user of [owner, outsider]) panelUsers.set(user.id, user);
  panelServers.push(
    { id: 9001, uuid: 'orphan-owned', name: 'Owned', user: owner.id, relationships: { user: { data: { attributes: owner } } } },
    { id: 9002, uuid: 'orphan-outsider', name: 'Outsider', user: outsider.id, relationships: { user: { data: { attributes: outsider } } } });
  try {
    const result = await request('/api/admin/servers/orphans', session);
    assert.equal(result.status, 200);
    const byId = new Map(result.body.orphans.map((server) => [server.ptero_server_id, server]));
    assert.equal(byId.get(9001).matched_user.discord_id, profile.discord_id);
    assert.equal(byId.get(9002).matched_user, null);
    assert.equal(byId.get(9002).owner_last_name, 'outsider.name');
  } finally {
    panelServers.length = 0;
    await inspection.prepare('UPDATE users SET admin = 0 WHERE discord_id = ?').run(profile.discord_id);
  }
});
