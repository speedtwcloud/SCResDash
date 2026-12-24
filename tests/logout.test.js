const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { once } = require('node:events');
const { databaseFixture } = require('./database-fixture');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-logout-test-'));
const fixture = databaseFixture(path.join(directory, 'test.sqlite'));
for (const [, name] of fs.readFileSync(path.join(__dirname, '../src/env.js'), 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)) {
  if (!/^(DATABASE|MYSQL)_/.test(name)) process.env[name] = '';
}
Object.assign(process.env, {
  NODE_ENV: 'test', SESSION_SECRET: crypto.randomBytes(32).toString('hex'), APP_URL: 'http://localhost:3000',
  ALLOW_DEV_LOGIN: 'true', DASH_PLUGINS_DIR: path.join(directory, 'plugins'),
});
const db = require('../src/db');
let server;
let base;

before(async () => {
  await fixture.setup();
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
});

after(async () => {
  if (server) { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
  await db.close();
  await fixture.cleanup();
  fs.rmSync(directory, { recursive: true, force: true });
});

const sessionCookie = (response) => response.headers.getSetCookie().find((cookie) => cookie.startsWith('dash_session='))?.split(';')[0];

async function bootstrap(cookie) {
  return (await fetch(`${base}/api/bootstrap`, { headers: { Cookie: cookie } })).json();
}

async function signIn() {
  const response = await fetch(`${base}/auth/discord`, { redirect: 'manual' });
  const cookie = sessionCookie(response);
  const { user, csrfToken } = await bootstrap(cookie);
  assert.ok(user);
  return { cookie, csrfToken };
}

const logout = (headers) => fetch(`${base}/auth/logout`, { method: 'POST', headers });

test('signing out needs a POST with the CSRF token of the session', async () => {
  const { cookie, csrfToken } = await signIn();

  const link = await fetch(`${base}/auth/logout`, { headers: { Cookie: cookie }, redirect: 'manual' });
  assert.equal(link.status, 302);
  assert.equal(link.headers.get('location'), '/dashboard');
  assert.equal(sessionCookie(link), undefined);

  for (const token of [{}, { 'x-csrf-token': 'wrong' }]) {
    const refused = await logout({ Cookie: cookie, ...token });
    assert.equal(refused.status, 419);
    assert.equal((await refused.json()).error, 'CSRF_TOKEN_INVALID');
    assert.equal(sessionCookie(refused), undefined);
  }
  assert.ok((await bootstrap(cookie)).user);

  const response = await logout({ Cookie: cookie, 'x-csrf-token': csrfToken });
  assert.equal(response.status, 200);
  assert.match(response.headers.getSetCookie().join(), /^dash_session=;.*Max-Age=0/);
  assert.equal((await bootstrap(cookie)).user, null);

  // The page may ask again, for example from a second tab.
  assert.equal((await logout({ Cookie: cookie, 'x-csrf-token': csrfToken })).status, 200);
});

test('a cross-site POST, which carries no session cookie, clears nothing', async () => {
  const response = await logout({ Origin: 'https://other.example' });
  assert.equal(response.status, 200);
  assert.deepEqual(response.headers.getSetCookie(), []);
});
