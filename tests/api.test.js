const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { crc32, deflateRawSync } = require('node:zlib');
const { spawnSync } = require('node:child_process');
const { openDatabase } = require('../src/database');
const { databaseFixture } = require('./database-fixture');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-api-test-'));
const fixture = databaseFixture(path.join(directory, 'test.sqlite'));
// Override every application environment setting before env.js can load .env.
for (const name of fs.readFileSync(path.join(__dirname, '../src/env.js'), 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)) process.env[name[1]] = '';
Object.assign(process.env, {
  NODE_ENV: 'test', DATABASE_PATH: path.join(directory, 'test.sqlite'),
  SESSION_SECRET: crypto.randomBytes(32).toString('hex'), APP_URL: 'http://localhost:3000',
  ALLOW_DEV_LOGIN: 'false', DASH_API_ENABLED: 'true', DASH_API_RATE_LIMIT: '6000',
  DASH_API_CORS_ORIGINS: 'https://client.example',
  DASH_PLUGINS_DIR: path.join(directory, 'plugins'), DASH_FORCE_DEFAULT_THEME: '0',
  DASH_UPDATE_MODE: 'off', DASH_UPDATE_GITHUB_TOKEN: 'ghp_test_token_never_returned',
});
const db = require('../src/db');
const store = require('../src/apiStore');
const apiKeys = require('../src/services/apiKeys');
const env = require('../src/env');
const { handleApi } = require('../src/api');
const plugins = require('../src/services/plugins');
const adminId = '100000000000000001';
const userId = '100000000000000002';
let server, base, inspection;
const sessions = {};

before(async () => {
  await fixture.setup();
  await db.init();
  for (const [id, name] of [[adminId, 'Administrator'], [userId, 'Regular user']]) {
    await db.upsertUserFromDiscord({ discord_id: id, discord_name: name, email: `${id}@example.test`, avatar_url: '' }, { inDiscord: true, agreeTerms: true });
    const token = crypto.randomBytes(32).toString('base64url');
    const csrf = crypto.randomUUID();
    const sessionId = crypto.randomUUID();
    await db.createSession({ id: sessionId, tokenHash: crypto.createHmac('sha256', env.sessionSecret).update(token).digest('hex'), csrfToken: csrf,
      expiresAt: new Date(Date.now() + 86400000).toISOString() });
    await db.attachSessionUser(sessionId, id);
    sessions[id] = { Cookie: `dash_session=${token}`, 'X-CSRF-Token': csrf };
  }
  await db.updateUserAdmin(adminId, true);
  inspection = await openDatabase(env.database);
  server = http.createServer((req, res) => {
    const url = new URL(req.url, env.appUrl);
    if (url.pathname.startsWith('/_dash-theme/')) return plugins.serveAsset(res, url.pathname, req);
    handleApi(req, res, url).catch(() => { res.writeHead(500); res.end(); });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
  inspection?.close();
  await db.close();
  await fixture.cleanup();
  assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
  assert.ok(path.basename(directory).startsWith('dash-api-test-'));
  fs.rmSync(directory, { recursive: true, force: true });
});

async function request(endpoint, { token, method = 'GET', body, headers = {} } = {}) {
  const response = await fetch(`${base}${endpoint}`, {
    method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    ...(body !== undefined ? { body: typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body) } : {}),
  });
  const raw = await response.text();
  return { status: response.status, headers: response.headers, body: raw ? JSON.parse(raw) : null };
}

function zipManifest(manifest, file = 'plugin.json') {
  const name = Buffer.from(file);
  const data = Buffer.from(JSON.stringify(manifest));
  const compressed = deflateRawSync(data);
  // One ZIP entry followed by its central directory and end record.
  const local = Buffer.alloc(30);
  const central = Buffer.alloc(46);
  const end = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(crc32(data), 14);
  local.writeUInt32LE(compressed.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(name.length, 26);
  central.writeUInt32LE(0x02014b50, 0);
  local.copy(central, 6, 4, 28);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + name.length, 12);
  end.writeUInt32LE(local.length + name.length + compressed.length, 16);
  return Buffer.concat([local, name, compressed, central, name, end]);
}

function uploadPlugin(body, headers = sessions[adminId]) {
  return request('/api/admin/plugins', { method: 'POST', headers: { ...headers, 'Content-Type': 'application/zip' }, body });
}

async function key(scopes = apiKeys.SCOPES, values = {}) {
  const result = await request('/api/admin/api-keys', { method: 'POST', headers: sessions[adminId], body: { name: 'Test integration', scopes, ...values } });
  assert.equal(result.status, 201);
  return result.body;
}

test('key administration requires an active admin session and CSRF', async () => {
  assert.equal((await request('/api/admin/api-keys')).status, 401);
  assert.equal((await request('/api/admin/api-keys', { headers: sessions[userId] })).status, 403);
  const result = await request('/api/admin/api-keys', { method: 'POST', headers: { Cookie: sessions[adminId].Cookie }, body: { name: 'bad', scopes: ['status:read'] } });
  assert.equal(result.status, 419);
  const denied = await request('/api/admin/api-keys', { method: 'POST', headers: sessions[userId], body: { name: 'bad', scopes: ['status:read'] } });
  assert.equal(denied.status, 403);
});

test('system update routes require an admin session and CSRF, validate input and never return the token', async () => {
  assert.equal((await request('/api/admin/update')).status, 401);
  assert.equal((await request('/api/admin/update', { headers: sessions[userId] })).status, 403);
  assert.equal((await request('/api/admin/update', { method: 'POST', headers: sessions[userId], body: { version: '9.9.9' } })).status, 403);
  const status = await request('/api/admin/update', { headers: sessions[adminId] });
  assert.equal(status.status, 200);
  assert.equal(status.body.mode, 'off');
  assert.deepEqual(status.body.steps.slice(0, 2), ['preflight', 'download']);
  assert.doesNotMatch(JSON.stringify(status.body), /ghp_test_token_never_returned/);
  const admin = await request('/api/admin', { headers: sessions[adminId] });
  assert.equal(admin.body.update.mode, 'off');
  assert.equal(admin.body.update.available, false);
  assert.equal((await request('/api/admin/update', { method: 'POST', headers: { Cookie: sessions[adminId].Cookie }, body: { version: '9.9.9' } })).status, 419);
  assert.equal((await request('/api/admin/update/check', { method: 'POST', headers: { Cookie: sessions[adminId].Cookie } })).status, 419);
  const invalid = await request('/api/admin/update', { method: 'POST', headers: sessions[adminId], body: { version: '../9.9.9' } });
  assert.deepEqual([invalid.status, invalid.body.error], [400, 'UPDATE_VERSION_INVALID']);
  const disabled = await request('/api/admin/update', { method: 'POST', headers: sessions[adminId], body: { version: '9.9.9' } });
  assert.deepEqual([disabled.status, disabled.body.error], [409, 'UPDATE_DISABLED']);
  assert.equal((await request('/api/admin/update/dismiss', { method: 'POST', headers: sessions[adminId], body: {} })).status, 200);
  assert.equal((await request('/api/admin/update/unknown', { headers: sessions[adminId] })).status, 404);
});

test('admins edit a redeem code without changing its code, usage or state', async () => {
  const created = await request('/api/admin/codes', { method: 'POST', headers: sessions[adminId],
    body: { code: 'EDIT-ME', type: 'reusable', max_uses: 5, prize_coin: 3 } });
  assert.equal(created.status, 201);
  assert.equal((await request('/api/redeem', { method: 'POST', headers: sessions[userId], body: { code: 'EDIT-ME' } })).status, 200);
  const endpoint = '/api/admin/codes/edit-me/update';
  assert.equal((await request(endpoint, { method: 'POST', headers: sessions[userId], body: {} })).status, 403);

  const single = await request(endpoint, { method: 'POST', headers: sessions[adminId], body: { type: 'single' } });
  assert.equal(single.status, 200, 'single use with one redemption fits its limit');
  const reusable = { type: 'reusable', max_uses: 0, prize_coin: 9, prize_ram: 512, valid_until: '2099-01-01T00:00:00.000Z' };
  const updated = await request(endpoint, { method: 'POST', headers: sessions[adminId], body: reusable });
  assert.equal(updated.status, 200);
  assert.deepEqual(
    (({ code, type, max_uses, used_count, prize_coin, prize_ram, valid_until, is_active }) => ({ code, type, max_uses, used_count, prize_coin, prize_ram, valid_until, is_active }))(updated.body.code),
    { code: 'EDIT-ME', type: 'reusable', max_uses: 0, used_count: 1, prize_coin: 9, prize_ram: 512, valid_until: '2099-01-01T00:00:00.000Z', is_active: 1 }
  );

  await db.createRedeemCode({ code: 'EDIT-TWO', type: 'reusable', max_uses: 5 });
  for (const id of [adminId, userId]) assert.equal((await request('/api/redeem', { method: 'POST', headers: sessions[id], body: { code: 'EDIT-TWO' } })).status, 200);
  const rejected = await request('/api/admin/codes/EDIT-TWO/update', { method: 'POST', headers: sessions[adminId], body: { type: 'reusable', max_uses: 1 } });
  assert.equal(rejected.status, 400);
  assert.equal(rejected.body.error, 'REDEEM_CODE_LIMIT_BELOW_USED');
  assert.equal((await request('/api/admin/codes/MISSING-CODE/update', { method: 'POST', headers: sessions[adminId], body: {} })).status, 404);
});

test('admin user and code lists return one searched page with the total', async () => {
  const pages = [];
  for (const page of [1, 2]) {
    const codes = await request(`/api/admin/codes?q=edit-&size=1&page=${page}`, { headers: sessions[adminId] });
    assert.equal(codes.status, 200);
    assert.deepEqual([codes.body.total, codes.body.page, codes.body.size, codes.body.codes.length], [2, page, 1, 1]);
    pages.push(codes.body.codes[0].code);
  }
  assert.deepEqual(pages.sort(), ['EDIT-ME', 'EDIT-TWO']);
  const users = await request(`/api/admin/users?q=${userId}`, { headers: sessions[adminId] });
  assert.deepEqual([users.body.total, users.body.users.map((user) => user.discord_id)], [1, [userId]]);
  assert.equal((await request('/api/admin/users', { headers: sessions[userId] })).status, 403);
  assert.equal((await request('/api/admin/codes', { headers: sessions[userId] })).status, 403);
});

test('dashboard extensions enforce admin and CSRF, and follow the installed lifecycle', async () => {
  const manifest = require('../examples/plugins/dashboard-notice/plugin.json');
  const endpoint = '/api/admin/plugins';
  const action = (body, headers = sessions[adminId]) => request(endpoint, { method: 'POST', headers, body });
  const update = (body) => action({ id: manifest.id, ...body });
  const cards = async () => (await request('/api/bootstrap')).body.pluginCards;
  const imported = zipManifest(manifest);
  assert.equal((await request(endpoint)).status, 401);
  assert.equal((await uploadPlugin(imported, sessions[userId])).status, 403);
  assert.equal((await uploadPlugin(imported, { Cookie: sessions[adminId].Cookie })).status, 419);
  assert.equal((await uploadPlugin(Buffer.from('not a zip'))).body.error, 'PLUGIN_ARCHIVE_INVALID');
  assert.equal((await uploadPlugin(Buffer.alloc(plugins.MAX_ARCHIVE_BYTES + 1))).status, 413);
  assert.equal((await uploadPlugin(zipManifest(manifest, 'README.md'))).body.error, 'PLUGIN_ARCHIVE_INVALID');
  const invalidCard = await uploadPlugin(zipManifest({ ...manifest, dashboardCard: { title: 'No body' } }));
  assert.deepEqual([invalidCard.status, invalidCard.body], [400, { error: 'PLUGIN_MANIFEST_INVALID', field: 'dashboardCard.body' }]);
  const uploaded = (await uploadPlugin(imported)).body;
  assert.equal(uploaded.importedCategory, 'plugin');
  assert.deepEqual(uploaded.imported, { id: manifest.id, version: manifest.version, category: 'plugin' });
  assert.deepEqual(uploaded.issues, []);
  assert.equal(uploaded.items.find(item => item.id === manifest.id).author, null);
  assert.equal((await uploadPlugin(imported)).body.error, 'PLUGIN_VERSION_EXISTS');
  assert.equal((await update({ action: 'install', version: '1.0.0' })).status, 200);
  const audit = await inspection.prepare("SELECT detailed FROM user_log WHERE operate_type = 'admin_plugin_update' ORDER BY id DESC LIMIT 1").get();
  assert.equal(audit.detailed, `install: ${manifest.id}@1.0.0`);
  assert.equal((await action([])).body.error, 'PLUGIN_ACTION_INVALID');
  assert.deepEqual(await cards(), []);
  assert.equal((await update({ action: 'enable' })).status, 200);
  assert.deepEqual(await cards(), [manifest.dashboardCard]);
  assert.equal((await update({ action: 'remove' })).body.error, 'PLUGIN_IN_USE');
  assert.equal((await update({ action: 'uninstall' })).body.error, 'PLUGIN_IN_USE');
  const changed = { ...manifest, author: ' Example maintainer ', version: '1.1.0', dashboardCard: { ...manifest.dashboardCard, title: 'Updated notice' } };
  assert.equal((await uploadPlugin(zipManifest(changed, 'dashboard-notice/plugin.json'))).status, 200);
  const updated = await update({ action: 'update', version: changed.version });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.items.find(item => item.id === manifest.id).author, 'Example maintainer');
  assert.deepEqual(await cards(), [changed.dashboardCard]);
  assert.equal((await update({ action: 'disable' })).status, 200);
  assert.deepEqual(await cards(), []);
  const uninstalled = await update({ action: 'uninstall' });
  assert.equal(uninstalled.status, 200);
  assert.equal(uninstalled.body.items.find(item => item.id === manifest.id).installed, null);
  const removed = await update({ action: 'remove' });
  assert.equal(removed.status, 200);
  assert.ok(!removed.body.items.some(item => item.id === manifest.id));
  assert.ok(!fs.existsSync(path.join(process.env.DASH_PLUGINS_DIR, 'packages', manifest.id)));
  assert.equal((await uploadPlugin(imported)).status, 200);
  assert.equal((await update({ action: 'remove' })).status, 200);
});

test('trusted theme packages activate with a default recovery path and language packs become selectable', async () => {
  const endpoint = '/api/admin/plugins';
  const action = body => request(endpoint, { method: 'POST', headers: sessions[adminId], body });
  const builtin = plugins.publicTheme();
  assert.equal(builtin.id, 'default');
  assert.equal(builtin.name, 'SpeedCloud');
  assert.equal(builtin.builtin, true);
  for (const asset of [...builtin.styles, builtin.script, 'assets/speedcloud-avatar.svg']) {
    const response = await fetch(base + plugins.assetUrl(builtin, asset));
    assert.equal(response.status, 200, asset);
    await response.arrayBuffer();
  }
  assert.equal((await action({ id: builtin.id, action: 'uninstall' })).body.error, 'PLUGIN_ACTION_INVALID');
  const theme = { id: 'host-theme', version: '1.0.0', category: 'theme', apiVersion: 1, name: 'Host theme', styles: ['theme.css'] };
  assert.equal((await uploadPlugin(zipManifest(theme))).body.error, 'PLUGIN_THEME_HOST_INSTALL');
  const candidate = path.join(process.env.DASH_PLUGINS_DIR, 'packages', theme.id, theme.version);
  fs.mkdirSync(candidate, { recursive: true });
  fs.writeFileSync(path.join(candidate, 'plugin.json'), JSON.stringify(theme));
  fs.writeFileSync(path.join(candidate, 'theme.css'), 'body { color: black; }');
  assert.equal((await action({ id: theme.id, action: 'install', version: theme.version })).status, 200);
  assert.equal((await action({ id: theme.id, action: 'activate' })).body.activeTheme, theme.id);
  assert.equal((await action({ id: theme.id, action: 'remove' })).body.error, 'PLUGIN_IN_USE');
  assert.equal(plugins.publicTheme().id, theme.id);
  assert.deepEqual(plugins.publicTheme(true).styles, []);
  assert.equal(plugins.publicTheme(true).script, undefined);
  fs.unlinkSync(path.join(candidate, 'theme.css'));
  assert.equal(plugins.publicTheme().id, 'default');
  const recovery = (await request(endpoint, { headers: sessions[adminId] })).body;
  assert.equal(recovery.configuredTheme, theme.id);
  assert.equal(recovery.activeTheme, 'default');
  assert.equal((await action({ id: 'default', action: 'activate' })).body.configuredTheme, 'default');
  fs.writeFileSync(path.join(candidate, 'theme.css'), 'body { color: navy; }');
  assert.equal((await action({ id: theme.id, action: 'activate' })).body.activeTheme, theme.id);
  assert.equal((await action({ id: theme.id, action: 'uninstall' })).body.error, 'PLUGIN_IN_USE');
  assert.equal((await action({ id: 'default', action: 'activate' })).body.configuredTheme, 'default');
  assert.equal((await action({ id: theme.id, action: 'remove' })).body.activeTheme, 'default');
  const language = {
    id: 'locale-test', version: '1.0.0', category: 'language', apiVersion: 1, name: 'Spanish',
    locale: { code: 'es-ES', name: 'Español', direction: 'ltr', messages: { 'dashboard.title': 'Panel' } },
  };
  assert.equal((await uploadPlugin(zipManifest(language))).body.importedCategory, 'language');
  assert.equal((await action({ id: language.id, action: 'install', version: language.version })).status, 200);
  assert.equal((await action({ id: language.id, action: 'enable' })).status, 200);
  assert.ok((await request('/api/bootstrap')).body.languages.some(item => item.code === 'es-ES'));
  const alternative = { ...language, id: 'locale-alternative' };
  assert.equal((await uploadPlugin(zipManifest(alternative))).status, 200);
  assert.equal((await action({ id: alternative.id, action: 'install', version: alternative.version })).status, 200);
  assert.equal((await action({ id: alternative.id, action: 'enable' })).body.error, 'PLUGIN_LANGUAGE_CONFLICT');
  assert.equal((await action({ id: language.id, action: 'disable' })).status, 200);
  assert.ok(!(await request('/api/bootstrap')).body.languages.some(item => item.code === 'es-ES'));
  assert.equal((await action({ id: alternative.id, action: 'enable' })).status, 200);
  assert.equal((await action({ id: alternative.id, action: 'remove' })).body.error, 'PLUGIN_IN_USE');
  assert.equal((await action({ id: alternative.id, action: 'disable' })).status, 200);
  assert.equal((await action({ id: alternative.id, action: 'remove' })).status, 200);
});

test('keys use random secrets, persist only hashes, and are never returned by list/bootstrap', async () => {
  const created = await key(['status:read']);
  assert.match(created.token, /^dash_live_[a-f0-9]{16}_[A-Za-z0-9_-]{43}$/);
  const saved = await inspection.prepare('SELECT * FROM api_keys WHERE id = ?').get(created.key.id);
  assert.equal(saved.token_hash, crypto.createHash('sha256').update(created.token).digest('hex'));
  for (const endpoint of ['/api/admin/api-keys', '/api/admin/settings/api', '/api/bootstrap']) {
    const result = await request(endpoint, { headers: sessions[adminId] });
    assert.equal(result.status, 200);
    assert.ok(!JSON.stringify(result.body).includes(created.token));
    assert.ok(!JSON.stringify(result.body).includes(saved.token_hash));
    assert.equal(result.headers.get('cache-control'), 'no-store');
  }
  const next = await key(['status:read']);
  assert.notEqual(next.token, created.token);
});

test('key settings reject invalid names, scopes, expiry, rates and JSON types', async () => {
  for (const values of [null, [], { name: '', scopes: ['status:read'] }, { name: 'x', scopes: [] },
    { name: 'x', scopes: ['*'] }, { name: 'x', scopes: ['status:read'], expires_at: '2020-01-01T00:00:00Z' },
    { name: 'x', scopes: ['status:read'], rate_limit: 0 }, { name: 'x', scopes: ['status:read'], rate_limit: '50' }]) {
    assert.equal((await request('/api/admin/api-keys', { method: 'POST', headers: sessions[adminId], body: JSON.stringify(values) })).status, 400);
  }
});

test('Bearer and X-API-Key authenticate without cookies or CSRF', async () => {
  const created = await key(['status:read']);
  for (const headers of [{ Authorization: `Bearer ${created.token}` }, { 'X-API-Key': created.token }]) {
    const result = await request('/api/v1/status', { headers });
    assert.equal(result.status, 200);
    assert.equal(result.body.ok, true);
    assert.equal(result.headers.get('set-cookie'), null);
    assert.equal(result.headers.get('x-request-id'), result.body.request_id);
  }
});

test('missing, malformed and conflicting credentials fail even with a valid browser session', async () => {
  const created = await key(['status:read']);
  for (const headers of [sessions[adminId], { Authorization: 'Basic abc' }, { Authorization: 'Bearer invalid' },
    { Authorization: `Bearer ${created.token}`, 'X-API-Key': created.token }, { 'X-Speedcloud-Bot-Token': created.token }]) {
    const result = await request('/api/v1/status', { headers });
    assert.equal(result.status, 401);
    assert.ok(result.headers.get('www-authenticate'));
    assert.equal(result.headers.get('set-cookie'), null);
  }
  assert.equal((await request(`/api/v1/status?api_key=${created.token}`, { token: created.token })).status, 400);
  const list = await request('/api/admin/api-keys', { token: created.token });
  assert.equal(list.status, 401);
});

test('duplicate credential headers are rejected at the HTTP boundary', async () => {
  const created = await key(['status:read']);
  const status = await new Promise((resolve, reject) => {
    const req = http.request(`${base}/api/v1/status`, { headers: ['Host', new URL(base).host, 'Authorization', `Bearer ${created.token}`, 'Authorization', `Bearer ${created.token}`] }, (res) => {
      res.resume(); res.on('end', () => resolve(res.statusCode));
    });
    req.on('error', reject); req.end();
  });
  assert.equal(status, 401);
});

test('permissions restrict each resource and auth/verify exposes only key metadata', async () => {
  const created = await key(['status:read']);
  for (const endpoint of [`/users/${userId}`, `/users/${userId}/resources`, `/users/${userId}/servers`, '/catalog']) {
    const result = await request(`/api/v1${endpoint}`, { token: created.token });
    assert.equal(result.status, 403);
    assert.equal(result.body.error, 'API_SCOPE_REQUIRED');
  }
  const mutation = await request(`/api/v1/users/${userId}/coins`, { token: created.token, method: 'POST', body: { amount: 10 } });
  assert.equal(mutation.status, 403);
  const verify = await request('/api/v1/auth/verify', { token: created.token });
  assert.equal(verify.status, 200);
  assert.equal(verify.body.key.id, created.key.id);
  assert.ok(!('token_hash' in verify.body.key));
});

test('user, resource, server and catalog responses omit private account and upstream secrets', async () => {
  const created = await key();
  const user = await request(`/api/v1/users/${userId}`, { token: created.token });
  assert.equal(user.status, 200);
  assert.equal(user.body.user.discord_id, userId);
  for (const field of ['email', 'panel_id', 'admin', 'resources']) assert.ok(!(field in user.body.user));
  for (const endpoint of [`/users/${userId}/resources`, `/users/${userId}/servers`, '/catalog']) {
    assert.equal((await request(`/api/v1${endpoint}`, { token: created.token })).status, 200);
  }
  assert.equal((await request('/api/v1/users/not-an-id', { token: created.token })).status, 400);
  assert.equal((await request('/api/v1/users/999999999999999999', { token: created.token })).status, 404);
});

test('coin writes require idempotency and reject unsafe or coercible numeric inputs', async () => {
  const created = await key(['coins:write']);
  const endpoint = `/api/v1/users/${userId}/coins`;
  const start = (await db.getUser(userId)).coin;
  assert.equal((await request(endpoint, { token: created.token, method: 'POST', body: { amount: 5 } })).body.error, 'IDEMPOTENCY_KEY_REQUIRED');
  for (const amount of [0, '10', true, [], 1.5, 10001, 1e30, null]) {
    const result = await request(endpoint, { token: created.token, method: 'POST', headers: { 'Idempotency-Key': crypto.randomUUID() }, body: { amount } });
    assert.equal(result.status, 400);
  }
  assert.equal((await db.getUser(userId)).coin, start);
});

test('concurrent identical coin requests apply once, changed payload conflicts, errors roll back', async () => {
  const created = await key(['coins:write']);
  const endpoint = `/api/v1/users/${userId}/coins`;
  const id = crypto.randomUUID();
  const options = { token: created.token, method: 'POST', headers: { 'Idempotency-Key': id }, body: { amount: 7, reason: 'Reward' } };
  const start = (await db.getUser(userId)).coin;
  const results = await Promise.all(Array.from({ length: 8 }, () => request(endpoint, options)));
  assert.ok(results.every((result) => result.status === 200));
  assert.equal(results.filter((result) => result.headers.get('idempotency-replayed') === 'true').length, 7);
  assert.equal((await db.getUser(userId)).coin, start + 7);
  assert.equal((await inspection.prepare("SELECT count(*) AS n FROM user_log WHERE discord_id = ? AND operate_type = 'api_coin_adjust'").get(userId)).n, 1);
  assert.equal((await request(endpoint, { ...options, body: { amount: 8 } })).status, 409);
  const negative = await request(endpoint, { ...options, headers: { 'Idempotency-Key': crypto.randomUUID() }, body: { amount: -10000 } });
  assert.equal(negative.status, 409);
  assert.equal(negative.body.error, 'NOT_ENOUGH_COINS');
  assert.equal((await db.getUser(userId)).coin, start + 7);
  const retry = await request(endpoint, { ...options, body: { reason: 'Reward', amount: 7 } });
  assert.equal(retry.headers.get('idempotency-replayed'), 'true');
});

test('deduction works, safe integer overflow and failed receipts leave balances unchanged', async () => {
  const created = await key(['coins:write']);
  const endpoint = `/api/v1/users/${userId}/coins`;
  const options = { token: created.token, method: 'POST', headers: { 'Idempotency-Key': crypto.randomUUID() } };
  const balance = (await db.getUser(userId)).coin;
  assert.equal((await request(endpoint, { ...options, body: { amount: -3 } })).body.coin, balance - 3);
  await inspection.prepare('UPDATE users SET coin = ? WHERE discord_id = ?').run(Number.MAX_SAFE_INTEGER, userId);
  const result = await request(endpoint, { ...options, headers: { 'Idempotency-Key': crypto.randomUUID() }, body: { amount: 1 } });
  assert.equal(result.status, 409);
  assert.equal(result.body.error, 'COIN_BALANCE_TOO_LARGE');
  await inspection.prepare('UPDATE users SET coin = ? WHERE discord_id = ?').run(balance - 3, userId);
  await inspection.exec(fixture.mysql
    ? "CREATE TRIGGER fail_receipt BEFORE INSERT ON api_idempotency FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'test failure'"
    : "CREATE TRIGGER fail_receipt BEFORE INSERT ON api_idempotency BEGIN SELECT RAISE(ABORT, 'test failure'); END;");
  try {
    const failed = await request(endpoint, { ...options, headers: { 'Idempotency-Key': crypto.randomUUID() }, body: { amount: 9 } });
    assert.equal(failed.status, 500);
    assert.equal(failed.body.error, 'INTERNAL_ERROR');
    assert.equal((await db.getUser(userId)).coin, balance - 3);
  } finally { await inspection.exec('DROP TRIGGER fail_receipt'); }
});

test('JSON parsing enforces content type, object shape, field names and 64 KiB limit', async () => {
  const created = await key(['coins:write']);
  const options = { token: created.token, method: 'POST', headers: { 'Idempotency-Key': crypto.randomUUID() } };
  for (const body of ['{', 'null', '[]', 'true', '{"amount":3,"actor_discord_id":"other"}']) {
    assert.equal((await request(`/api/v1/users/${userId}/coins`, { ...options, body })).status, 400);
  }
  const nested = '{"amount":1,"reason":' + '['.repeat(30) + '0' + ']'.repeat(30) + '}';
  assert.equal((await request(`/api/v1/users/${userId}/coins`, { ...options, body: nested })).status, 400);
  const wrongType = await request(`/api/v1/users/${userId}/coins`, { ...options, headers: { ...options.headers, 'Content-Type': 'text/plain' }, body: '{}' });
  assert.equal(wrongType.status, 415);
  const huge = await request(`/api/v1/users/${userId}/coins`, { ...options, body: { amount: 1, reason: 'x'.repeat(70000) } });
  assert.equal(huge.status, 413);
  assert.equal(huge.body.error, 'PAYLOAD_TOO_LARGE');
});

test('redeem-code creation validates rewards, rejects spoofed actors and is idempotent', async () => {
  const created = await key(['redeem-codes:write']);
  const options = { token: created.token, method: 'POST', headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: { type: 'reusable', max_uses: 10, rewards: { coin: 10 } } };
  const first = await request('/api/v1/redeem-codes', options);
  assert.equal(first.status, 201);
  assert.match(first.body.code.code, /^SC-/);
  assert.equal(first.body.code.prize_coin, 10);
  const replay = await request('/api/v1/redeem-codes', options);
  assert.equal(first.body.code.code, replay.body.code.code);
  for (const body of [{ rewards: { coin: -1 } }, { rewards: { coin: '1' } }, { rewards: { unexpected: 1 } }, { type: 'other' },
    { actor_discord_id: userId }, { max_uses: -1 }, { valid_from: 'bad' }, { code: 'bad code' }]) {
    assert.equal((await request('/api/v1/redeem-codes', { ...options, headers: { 'Idempotency-Key': crypto.randomUUID() }, body })).status, 400);
  }
  const duplicate = await request('/api/v1/redeem-codes', { ...options, headers: { 'Idempotency-Key': crypto.randomUUID() }, body: { code: first.body.code.code } });
  assert.equal(duplicate.body.error, 'REDEEM_CODE_EXISTS');
});

test('activity writes use API naming and audited key attribution, without disclosing user profiles', async () => {
  const created = await key(['logs:write']);
  const options = { token: created.token, method: 'POST', headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: { discord_id: userId, type: 'integration_sync', detail: 'Synced membership' } };
  const result = await request('/api/v1/logs', options);
  assert.equal(result.status, 201);
  assert.equal(result.body.logged, true);
  assert.ok(!result.body.user);
  assert.equal((await request('/api/v1/logs', options)).headers.get('idempotency-replayed'), 'true');
  const row = await inspection.prepare("SELECT * FROM user_log WHERE discord_id = ? AND operate_type = 'api_event' ORDER BY id DESC LIMIT 1").get(userId);
  assert.ok(row.detailed.includes(created.key.id));
  const audit = await request('/api/admin/api-requests', { headers: sessions[adminId] });
  assert.ok(audit.body.requests.some((entry) => entry.request_id === result.body.request_id && entry.key_id === created.key.id));
  assert.ok(!JSON.stringify(audit.body).includes(created.token));
  assert.ok(!JSON.stringify(audit.body).includes('Synced membership'));
});

test('revocation and rotation invalidate old keys immediately, including cached retries', async () => {
  const created = await key(['status:read']);
  const rotated = await request(`/api/admin/api-keys/${created.key.id}/rotate`, { method: 'POST', headers: sessions[adminId], body: {} });
  assert.equal(rotated.status, 201);
  assert.deepEqual(rotated.body.key.scopes, created.key.scopes);
  assert.equal(rotated.body.key.expires_at, created.key.expires_at);
  assert.equal((await request('/api/v1/status', { token: created.token })).status, 401);
  assert.equal((await request('/api/v1/status', { token: rotated.body.token })).status, 200);
  assert.equal((await request(`/api/admin/api-keys/${rotated.body.key.id}`, { method: 'DELETE', headers: sessions[adminId] })).status, 200);
  assert.equal((await request('/api/v1/auth/verify', { token: rotated.body.token })).status, 401);
  assert.equal((await request(`/api/admin/api-keys/${rotated.body.key.id}/rotate`, { method: 'POST', headers: sessions[adminId], body: {} })).status, 409);
});

test('expired keys and demoted/banned/deleted owners fail closed', async () => {
  const created = await key(['status:read']);
  await inspection.prepare('UPDATE api_keys SET expires_at = ? WHERE id = ?').run('2020-01-01T00:00:00.000Z', created.key.id);
  assert.equal((await request('/api/v1/status', { token: created.token })).status, 401);
  const other = await key(['status:read']);
  await db.updateUserAdmin(adminId, false);
  assert.equal((await request('/api/v1/status', { token: other.token })).status, 401);
  await db.updateUserAdmin(adminId, true);
  await inspection.prepare('UPDATE users SET ban = 1 WHERE discord_id = ?').run(adminId);
  try {
    assert.equal((await request('/api/v1/status', { token: other.token })).status, 401);
    assert.equal((await request('/api/admin/api-keys', { headers: sessions[adminId] })).status, 403);
  } finally { await inspection.prepare('UPDATE users SET ban = 0 WHERE discord_id = ?').run(adminId); }
  await inspection.prepare('UPDATE api_keys SET created_by = NULL WHERE id = ?').run(other.key.id);
  assert.equal((await request('/api/v1/status', { token: other.token })).status, 401);
});

test('per-key rate limits are isolated, survive restart and return retry headers', async () => {
  const created = await key(['status:read'], { rate_limit: 1 });
  assert.equal((await request('/api/v1/status', { token: created.token })).status, 200);
  const blocked = await request('/api/v1/status', { token: created.token });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get('x-ratelimit-remaining'), '0');
  assert.ok(Number(blocked.headers.get('retry-after')) >= 1);
  const other = await key(['status:read']);
  assert.equal((await request('/api/v1/status', { token: other.token })).status, 200);
  const restart = spawnSync(process.execPath, ['--no-warnings', '-e', "(async()=>{const db=require('./src/db'); await db.init(); const store=require('./src/apiStore'); const key=await store.getKey(process.argv[1]); const count=await store.useKey(key,'127.0.0.1'); process.stdout.write(JSON.stringify(count)); await db.close();})()", created.key.id], { encoding: 'utf8', windowsHide: true });
  assert.equal(restart.status, 0, restart.stderr);
  assert.equal(JSON.parse(restart.stdout).allowed, false);
});

test('stored keys authenticate across process restarts and SESSION_SECRET changes; CLI list does not leak secrets', async () => {
  const created = await key(['status:read']);
  const child = spawnSync(process.execPath, ['--no-warnings', '-e', "(async()=>{const db=require('./src/db'); await db.init(); const key=await require('./src/services/apiKeys').authenticate({headers:{'x-api-key':process.env.TEST_API_TOKEN}}); process.stdout.write(key.id); await db.close();})()"], {
    encoding: 'utf8', windowsHide: true, env: { ...process.env, SESSION_SECRET: crypto.randomUUID(), TEST_API_TOKEN: created.token },
  });
  assert.equal(child.status, 0, child.stderr);
  assert.equal(child.stdout, created.key.id);
  const listed = spawnSync(process.execPath, ['--no-warnings', 'scripts/api-keys.js', 'list'], { encoding: 'utf8', windowsHide: true });
  assert.equal(listed.status, 0, listed.stderr);
  assert.ok(!listed.stdout.includes(created.token));
  assert.ok(!listed.stdout.includes('token_hash'));
});

test('CORS allows configured origins and preflight without accepting cookies as API credentials', async () => {
  const created = await key(['status:read']);
  const preflight = await request('/api/v1/status', { method: 'OPTIONS', headers: {
    Origin: 'https://client.example', 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization',
  } });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://client.example');
  assert.equal(preflight.headers.get('access-control-allow-credentials'), null);
  const denied = await request('/api/v1/status', { token: created.token, headers: { Origin: 'https://evil.example' } });
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get('access-control-allow-origin'), null);
  assert.equal((await request('/api/v1/status', { headers: { ...sessions[adminId], Origin: 'https://client.example' } })).status, 401);
});

test('method/version boundaries and removed routes cannot bypass key authentication', async () => {
  const created = await key();
  const method = await request('/api/v1/status', { method: 'POST', token: created.token, body: {} });
  assert.equal(method.status, 405);
  assert.equal(method.headers.get('allow'), 'GET, OPTIONS');
  assert.equal((await request('/api/v1/missing', { token: created.token })).status, 404);
  assert.equal((await request('/api/v1/users/' + userId + '?unused=1', { token: created.token })).status, 400);
  assert.equal((await request('/api/v2/status', { token: created.token })).body.error, 'API_VERSION_NOT_FOUND');
  const legacy = await request('/api/bot/status', { token: created.token, headers: sessions[adminId] });
  assert.equal(legacy.status, 404);
  const disabled = env.api.enabled;
  env.api.enabled = false;
  try { assert.equal((await request('/api/v1/status', { token: created.token })).status, 503); }
  finally { env.api.enabled = disabled; }
});

test('OpenAPI matches the implemented routes and all UI locales contain the same API keys', async () => {
  const created = await key(['status:read']);
  const spec = await request('/api/v1/openapi.json', { token: created.token });
  assert.equal(spec.status, 200);
  assert.equal(spec.body.openapi, '3.1.0');
  assert.ok(!('request_id' in spec.body));
  assert.ok(spec.headers.get('x-request-id'));
  const settings = await request('/api/admin/settings/api', { headers: sessions[adminId] });
  for (const endpoint of settings.body.endpoints) {
    const operation = spec.body.paths[endpoint.path.replace('/api/v1', '')]?.[endpoint.method.toLowerCase()];
    assert.ok(operation, endpoint.path);
    assert.equal(operation['x-required-scope'], endpoint.scope);
  }
  const locales = ['zh-TW', 'en-US'].map((lang) => JSON.parse(fs.readFileSync(path.join(__dirname, `../public/locales/${lang}/admin/settings/api.json`), 'utf8')));
  assert.deepEqual(Object.keys(locales[0]).sort(), Object.keys(locales[1]).sort());
});

test('failed-auth limits ignore spoofed forwarding headers and do not lock out valid keys behind the same proxy', async () => {
  const created = await key(['status:read']);
  for (let attempt = 0; attempt < 61; attempt += 1) {
    await request('/api/v1/status', { headers: { Authorization: 'Bearer invalid', 'X-Forwarded-For': `192.0.2.${attempt}` } });
  }
  const limited = await request('/api/v1/status', { headers: { Authorization: 'Bearer invalid', 'X-Forwarded-For': '203.0.113.1' } });
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
  assert.equal((await request('/api/v1/status', { token: created.token })).status, 200);
});
