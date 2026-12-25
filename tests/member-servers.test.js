const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { databaseFixture } = require('./database-fixture');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-member-servers-test-'));
const fixture = databaseFixture(path.join(directory, 'test.sqlite'));
for (const name of fs.readFileSync(path.join(__dirname, '../src/env.js'), 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)) process.env[name[1]] = '';
Object.assign(process.env, {
  NODE_ENV: 'test', SESSION_SECRET: crypto.randomBytes(32).toString('hex'), APP_URL: 'http://localhost:3000',
  ALLOW_DEV_LOGIN: 'false', DASH_PLUGINS_DIR: path.join(directory, 'plugins'),
});
const db = require('../src/db');
const env = require('../src/env');
const { handleApi } = require('../src/api');

const ownerId = '400000000000000001';
const otherId = '400000000000000002';
const sessions = {};
let server;
let base;

before(async () => {
  await fixture.setup();
  await db.init();
  for (const id of [ownerId, otherId]) {
    await db.upsertUserFromDiscord({ discord_id: id, discord_name: `User ${id.slice(-1)}`, email: `${id}@example.test`, avatar_url: '' }, { inDiscord: true, agreeTerms: true });
    const token = crypto.randomBytes(32).toString('base64url');
    const csrf = crypto.randomUUID();
    const sessionId = crypto.randomUUID();
    await db.createSession({ id: sessionId, tokenHash: crypto.createHmac('sha256', env.sessionSecret).update(token).digest('hex'), csrfToken: csrf,
      expiresAt: new Date(Date.now() + 86400000).toISOString() });
    await db.attachSessionUser(sessionId, id);
    sessions[id] = { Cookie: `dash_session=${token}`, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' };
  }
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
  assert.ok(path.basename(directory).startsWith('dash-member-servers-test-'));
  fs.rmSync(directory, { recursive: true, force: true });
});

async function act(serverId, action, id) {
  const response = await fetch(`${base}/api/servers/${serverId}/${action}`, { method: 'POST', headers: sessions[id], body: '{}' });
  return { status: response.status, body: await response.json() };
}

async function createRecord(name) {
  return db.createServerRecord({ discord_id: ownerId, uuid: crypto.randomUUID(), identifier: name, name, egg_id: 1, node_id: 1,
    cpu: 100, ram: 1024, disk: 1024, databases: 0, backup: 0, additional_port: 0, status: 'running', suspended: 0 });
}

test('members cannot lift a suspension set by an administrator', async () => {
  const record = await createRecord('suspended');
  await db.updateServerStatus(record.id, 'suspended', 1, 'Unpaid', '');
  for (const action of ['unsuspend', 'suspend', 'reinstall']) {
    assert.deepEqual(await act(record.id, action, ownerId), { status: 404, body: { error: 'API_NOT_FOUND' } }, action);
  }
  const kept = await db.getServerForUser(ownerId, record.id);
  assert.deepEqual([kept.status, Number(kept.suspended), kept.suspend_reason], ['suspended', 1, 'Unpaid']);
});

test('members delete only their own servers, and the deletion is logged', async () => {
  const record = await createRecord('mine');
  assert.equal((await act(record.id, 'delete', otherId)).body.error, 'SERVER_NOT_FOUND');
  const removed = await act(record.id, 'delete', ownerId);
  assert.equal(removed.status, 200);
  assert.equal(removed.body.server.status, 'deleted');
  assert.ok(removed.body.resources);
  assert.ok(!await db.getServerForUser(ownerId, record.id));
  const logs = await db.listUserLogs(ownerId);
  assert.ok((logs.logs || logs).some((log) => log.operate_type === 'server_delete' && log.detailed === '對伺服器 mine 執行 delete'));
});
