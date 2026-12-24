const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { databaseFixture } = require('./database-fixture');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-log-filter-test-'));
const fixture = databaseFixture(path.join(directory, 'test.sqlite'));
for (const name of fs.readFileSync(path.join(__dirname, '../src/env.js'), 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)) process.env[name[1]] = '';
Object.assign(process.env, {
  NODE_ENV: 'test', SESSION_SECRET: crypto.randomBytes(32).toString('hex'), APP_URL: 'http://localhost:3000',
  ALLOW_DEV_LOGIN: 'false', DASH_PLUGINS_DIR: path.join(directory, 'plugins'),
});
const db = require('../src/db');

const memberId = '400000000000000001';
const adminId = '400000000000000002';

before(async () => {
  await fixture.setup();
  await db.init();
  for (const id of [memberId, adminId]) {
    await db.upsertUserFromDiscord({ discord_id: id, discord_name: `User ${id.slice(-1)}`, email: `${id}@example.test`, avatar_url: '' }, { inDiscord: true, agreeTerms: true });
  }
  await db.logUserAction(memberId, 'login', '登入 Dash');
  await db.logUserAction(memberId, 'server_egg_update', '更新伺服器 Lobby 類型為 Paper');
  await db.logUserAction(memberId, 'server_egg_update_failed', '更改 Lobby 類型失敗。原因：timeout');
  await db.logUserAction(memberId, 'server_delete', '對伺服器 Lobby 執行 delete');
  await db.logUserAction(adminId, 'admin_server_delete', '對伺服器 Old 執行 delete');
});

after(async () => {
  await db.close();
  await fixture.cleanup();
  assert.ok(path.basename(directory).startsWith('dash-log-filter-test-'));
  fs.rmSync(directory, { recursive: true, force: true });
});

const types = (rows) => rows.map((row) => row.operate_type).sort();

test('a type filter includes its suffixed variants', async () => {
  assert.deepEqual(types(await db.listUserLogs(memberId, { type: 'server_egg_update' })), ['server_egg_update', 'server_egg_update_failed']);
  assert.deepEqual(types(await db.listUserLogs(memberId, { type: 'login' })), ['login']);
});

test('a type filter does not match longer names that only contain it', async () => {
  assert.deepEqual(types(await db.listAdminLogs({ type: 'server_delete' })), ['server_delete']);
  assert.deepEqual(types(await db.listAdminLogs({ type: 'admin_server_delete' })), ['admin_server_delete']);
});

test('wildcard characters in a type are matched literally', async () => {
  assert.deepEqual(await db.listAdminLogs({ type: 'server%' }), []);
  assert.deepEqual(await db.listAdminLogs({ type: 'server_egg_update!' }), []);
  // Variants start after an underscore, so a cut-off word matches nothing.
  assert.deepEqual(await db.listAdminLogs({ type: 'server_eg' }), []);
});
