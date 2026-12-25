const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { databaseFixture } = require('./database-fixture');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-rate-limit-test-'));
const fixture = databaseFixture(path.join(directory, 'test.sqlite'));
for (const name of fs.readFileSync(path.join(__dirname, '../src/env.js'), 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)) process.env[name[1]] = '';
Object.assign(process.env, {
  NODE_ENV: 'test', SESSION_SECRET: crypto.randomBytes(32).toString('hex'), APP_URL: 'http://localhost:3000',
  ALLOW_DEV_LOGIN: 'false', DASH_PLUGINS_DIR: path.join(directory, 'plugins'),
});
const db = require('../src/db');
const env = require('../src/env');
const rateLimit = require('../src/lib/rateLimit');
const { handleApi } = require('../src/api');

const MINUTE = 60 * 1000;
const adminId = '300000000000000001';
const userId = '300000000000000002';
const otherId = '300000000000000003';
const sessions = {};
let server;
let base;

before(async () => {
  await fixture.setup();
  await db.init();
  for (const id of [adminId, userId, otherId]) {
    await db.upsertUserFromDiscord({ discord_id: id, discord_name: `User ${id.slice(-1)}`, email: `${id}@example.test`, avatar_url: '' }, { inDiscord: true, agreeTerms: true });
    const token = crypto.randomBytes(32).toString('base64url');
    const csrf = crypto.randomUUID();
    const sessionId = crypto.randomUUID();
    await db.createSession({ id: sessionId, tokenHash: crypto.createHmac('sha256', env.sessionSecret).update(token).digest('hex'), csrfToken: csrf,
      expiresAt: new Date(Date.now() + 86400000).toISOString() });
    await db.attachSessionUser(sessionId, id);
    sessions[id] = { Cookie: `dash_session=${token}`, 'X-CSRF-Token': csrf };
  }
  await db.updateUserAdmin(adminId, true);
  server = http.createServer((req, res) => {
    handleApi(req, res, new URL(req.url, env.appUrl)).catch(() => { res.writeHead(500); res.end(); });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
  await db.close();
  await fixture.cleanup();
  assert.ok(path.basename(directory).startsWith('dash-rate-limit-test-'));
  fs.rmSync(directory, { recursive: true, force: true });
});

beforeEach(() => rateLimit.reset());

async function request(endpoint, id, { method = 'POST', body = {} } = {}) {
  const response = await fetch(`${base}${endpoint}`, {
    method,
    headers: { ...sessions[id], ...(method === 'GET' ? {} : { 'Content-Type': 'application/json' }) },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body) }),
  });
  const raw = await response.text();
  return { status: response.status, headers: response.headers, body: raw ? JSON.parse(raw) : null };
}

test('a sliding window refuses the attempt after the limit and frees up as old attempts expire', () => {
  const start = 1_000_000;
  for (let i = 0; i < 3; i += 1) assert.equal(rateLimit.consume('u', ['panel.password'], start + i * MINUTE).allowed, true);
  const refused = rateLimit.consume('u', ['panel.password'], start + 3 * MINUTE);
  assert.deepEqual(refused, { allowed: false, retryAfter: 12 * 60 });
  assert.equal(rateLimit.consume('someone-else', ['panel.password'], start + 3 * MINUTE).allowed, true);
  // The first attempt leaves the 15-minute window, so exactly one more fits.
  assert.equal(rateLimit.consume('u', ['panel.password'], start + 15 * MINUTE).allowed, true);
  assert.equal(rateLimit.consume('u', ['panel.password'], start + 15 * MINUTE).allowed, false);
  assert.throws(() => rateLimit.consume('u', ['missing']), /Unknown rate limit rule/);
});

test('a refused attempt is not counted against the other rules', () => {
  const now = 5_000_000;
  for (let i = 0; i < 5; i += 1) assert.equal(rateLimit.consume('u', ['write', 'server.create'], now).allowed, true);
  for (let i = 0; i < 10; i += 1) assert.equal(rateLimit.consume('u', ['write', 'server.create'], now).allowed, false);
  // Only the five accepted creations used the shared write ceiling.
  for (let i = 0; i < 55; i += 1) assert.equal(rateLimit.consume('u', ['write'], now).allowed, true, `write ${i}`);
  assert.equal(rateLimit.consume('u', ['write'], now).allowed, false);
});

test('redeem attempts are limited per user with a Retry-After the page can show', async () => {
  for (let i = 0; i < 10; i += 1) {
    const attempt = await request('/api/redeem', userId, { body: { code: `GUESS-${i}` } });
    assert.notEqual(attempt.status, 429, `attempt ${i + 1} should reach the code check`);
  }
  const limited = await request('/api/redeem', userId, { body: { code: 'GUESS-X' } });
  assert.equal(limited.status, 429);
  assert.equal(limited.body.error, 'RATE_LIMITED');
  assert.ok(limited.body.retry_after > 9 * 60 && limited.body.retry_after <= 10 * 60);
  assert.equal(limited.headers.get('retry-after'), String(limited.body.retry_after));

  // Other members, reads and administrator tools are unaffected.
  assert.notEqual((await request('/api/redeem', otherId, { body: { code: 'GUESS-0' } })).status, 429);
  assert.equal((await request('/api/resources', userId, { method: 'GET' })).status, 200);
  assert.equal((await request('/api/admin', adminId, { method: 'GET' })).status, 200);
});

test('member writes share a ceiling while price quotes stay free', async () => {
  for (let i = 0; i < 70; i += 1) {
    assert.notEqual((await request('/api/resources/upgrade/quote', userId, { body: { cpu: 0 } })).status, 429);
  }
  for (let i = 0; i < 60; i += 1) {
    assert.equal((await request('/api/preferences', userId)).status, 200, `write ${i + 1}`);
  }
  assert.equal((await request('/api/preferences', userId)).status, 429);
  assert.equal((await request('/api/panel/reset-password', userId)).status, 429);
});

test('panel password resets and server rebuilds have their own tighter limits', async () => {
  for (let i = 0; i < 3; i += 1) assert.notEqual((await request('/api/panel/reset-password', userId)).status, 429);
  assert.equal((await request('/api/panel/reset-password', userId)).status, 429);

  for (let i = 0; i < 5; i += 1) assert.notEqual((await request('/api/servers/missing/egg', userId, { body: { egg_id: 1 } })).status, 429);
  assert.equal((await request('/api/servers/missing/egg', userId, { body: { egg_id: 1 } })).status, 429);
  // Renaming is an ordinary write and only counts toward the shared ceiling.
  assert.notEqual((await request('/api/servers/missing/name', userId, { body: { name: 'Renamed' } })).status, 429);
});
