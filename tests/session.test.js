const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { databaseFixture } = require('./database-fixture');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-session-test-'));
const fixture = databaseFixture(path.join(directory, 'test.sqlite'));
for (const name of fs.readFileSync(path.join(__dirname, '../src/env.js'), 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)) process.env[name[1]] = '';
Object.assign(process.env, {
  NODE_ENV: 'test', SESSION_SECRET: crypto.randomBytes(32).toString('hex'), APP_URL: 'http://localhost:3000',
  ALLOW_DEV_LOGIN: 'false', DASH_PLUGINS_DIR: path.join(directory, 'plugins'),
});
const db = require('../src/db');
const env = require('../src/env');
const auth = require('../src/services/auth');
const { parseCookies, sendError } = require('../src/lib/http');

const userId = '200000000000000001';
const DAY = 86400000;
let server;
let base;
let handler = () => {};

before(async () => {
  await fixture.setup();
  await db.init();
  await db.upsertUserFromDiscord({ discord_id: userId, discord_name: 'Session user', email: 'session@example.test', avatar_url: '' }, { inDiscord: true, agreeTerms: true });
  server = http.createServer((req, res) => {
    try {
      handler(req, res);
    } catch (error) {
      sendError(res, error);
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
  await db.close();
  await fixture.cleanup();
  assert.ok(path.basename(directory).startsWith('dash-session-test-'));
  fs.rmSync(directory, { recursive: true, force: true });
});

function hash(token) {
  return crypto.createHmac('sha256', env.sessionSecret).update(token).digest('hex');
}

async function insertSession(expiresInMs) {
  const token = crypto.randomBytes(32).toString('base64url');
  const id = crypto.randomUUID();
  await db.createSession({ id, tokenHash: hash(token), csrfToken: crypto.randomUUID(), expiresAt: new Date(Date.now() + expiresInMs).toISOString() });
  return { id, token };
}

async function call(cookie, respond) {
  handler = respond;
  const response = await fetch(base, { headers: cookie ? { Cookie: cookie } : {} });
  return { status: response.status, cookies: response.headers.getSetCookie(), body: await response.json() };
}

test('a malformed cookie value is skipped instead of failing the request', () => {
  const cookies = parseCookies({ headers: { cookie: 'broken=%E0%A4%A; dash_session=abc%3D; other=1' } });
  assert.equal(cookies.broken, undefined);
  assert.equal(cookies.dash_session, 'abc=');
  assert.equal(cookies.other, '1');
});

test('an active session is extended at most once an hour and renews its cookie when it is', async () => {
  const fresh = await insertSession(14 * DAY);
  const before = await db.findSessionByTokenHash(hash(fresh.token));
  const untouched = await call(`dash_session=${fresh.token}`, async (req, res) => {
    const session = await auth.getOrCreateSession(req, res);
    res.end(JSON.stringify({ id: session.id }));
  });
  assert.equal(untouched.body.id, fresh.id);
  assert.deepEqual(untouched.cookies, []);
  assert.equal((await db.findSessionByTokenHash(hash(fresh.token))).expires_at, before.expires_at);

  const older = await insertSession(13 * DAY);
  const touched = await call(`dash_session=${older.token}`, async (req, res) => {
    const session = await auth.getOrCreateSession(req, res);
    res.end(JSON.stringify({ id: session.id }));
  });
  assert.equal(touched.body.id, older.id);
  assert.equal(touched.cookies.length, 1);
  assert.match(touched.cookies[0], new RegExp(`^dash_session=${older.token};.*Max-Age=1209600`));
  assert.ok(Date.parse((await db.findSessionByTokenHash(hash(older.token))).expires_at) > Date.now() + 13.9 * DAY);
});

test('signing in replaces the session token and CSRF secret', async () => {
  const anonymous = await insertSession(14 * DAY);
  const original = await db.findSessionByTokenHash(hash(anonymous.token));
  const result = await call(`dash_session=${anonymous.token}`, async (req, res) => {
    const session = await auth.getOrCreateSession(req, res);
    await auth.loginSession(session, userId, res);
    res.end(JSON.stringify({ csrf: session.csrf_token, token: session.token }));
  });
  assert.equal(result.cookies.length, 1, 'only the rotated cookie is sent');
  const [, newToken] = result.cookies[0].match(/^dash_session=([^;]+);/);
  assert.notEqual(newToken, anonymous.token);
  assert.equal(result.body.token, newToken);
  assert.equal(await db.findSessionByTokenHash(hash(anonymous.token)), undefined, 'the pre-login token stops working');
  const rotated = await db.findSessionByTokenHash(hash(newToken));
  assert.equal(rotated.id, original.id);
  assert.equal(rotated.discord_id, userId);
  assert.notEqual(rotated.csrf_token, original.csrf_token);
  assert.equal(rotated.csrf_token, result.body.csrf);
});

test('expired sessions are removed and unknown cookies start a new session', async () => {
  const expired = await insertSession(-DAY);
  const active = await insertSession(DAY);
  assert.ok(await db.pruneExpiredSessions() >= 1);
  const count = async (token) => await db.findSessionByTokenHash(hash(token)) ? 1 : 0;
  assert.equal(await count(active.token), 1);
  const response = await call(`dash_session=${expired.token}`, async (req, res) => {
    const session = await auth.getOrCreateSession(req, res);
    res.end(JSON.stringify({ id: session.id }));
  });
  assert.notEqual(response.body.id, expired.id);
  assert.equal(response.cookies.length, 1);
});

test('CSRF tokens are compared in constant time and must match exactly', () => {
  const session = { csrf_token: 'expected-token' };
  const checks = [['expected-token', true], ['expected-tokeN', false], ['short', false], [undefined, false], [['expected-token'], false]];
  for (const [token, ok] of checks) {
    let status = 0;
    const res = { writeHead(code) { status = code; }, end() {} };
    assert.equal(auth.verifyCsrf({ method: 'POST', headers: { 'x-csrf-token': token } }, res, session), ok, String(token));
    assert.equal(status, ok ? 0 : 419);
  }
});

test('unexpected errors do not reach the client, deliberate ones keep their message', async () => {
  const unexpected = await call('', () => { throw new Error('SQLITE_ERROR: no such column: secret_internal'); });
  assert.equal(unexpected.status, 500);
  assert.equal(unexpected.body.error, 'INTERNAL_ERROR');
  assert.match(unexpected.body.reference, /^[a-f0-9]{12}$/);
  assert.doesNotMatch(JSON.stringify(unexpected.body), /secret_internal/);

  const conflict = await call('', () => { throw Object.assign(new Error('NOT_ENOUGH_COINS'), { statusCode: 409, field: 'coin' }); });
  assert.deepEqual([conflict.status, conflict.body], [409, { error: 'NOT_ENOUGH_COINS', field: 'coin' }]);

  const upstream = await call('', () => { throw Object.assign(new Error('Panel API returned 502.'), { statusCode: 502, field: 'x' }); });
  assert.deepEqual([upstream.status, upstream.body], [502, { error: 'Panel API returned 502.' }]);
});
