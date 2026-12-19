const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { databaseFixture } = require('./database-fixture');
const { databaseConfig } = require('../src/database/config');
const { openDatabase } = require('../src/database');

test('MySQL connects without initialization and restores the pre-migration backup', { skip: process.env.DASH_TEST_MYSQL !== '1' }, async (t) => {
  const fixture = databaseFixture('unused.sqlite');
  const config = databaseConfig(process.env);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-mysql-test-'));
  const db = require('../src/db');
  const env = require('../src/env');
  const migration = require('../src/services/panelMigration');
  let restore;
  const userId = '123456789012345678';
  try {
    await fixture.setup({ create: false });
    env.panelProvider = 'pterodactyl';
    env.activePanel = { panelUrl: 'https://old.example.test' };
    assert.throws(() => db.init({ initialize: false }), /ER_BAD_DB_ERROR/);
    db.init({ initialize: true });
    db.upsertUserFromDiscord({ discord_id: userId, discord_name: '玩家 😀', discord_username: 'player.one', email: 'dash@example.test' });
    assert.equal(db.getUser(userId).discord_username, 'player.one');
    db.updateUserPanelId(userId, 7);
    db.adjustUserCoins(userId, 23);
    const balance = db.getUser(userId).coin;
    const inspection = openDatabase(config);
    try { inspection.exec('DELETE FROM redeem_code'); } finally { inspection.close(); }

    db.init({ initialize: false });
    assert.equal(db.getUser(userId).coin, balance);
    assert.equal(db.dashboardStats().activeRedeemCodes, 0);
    db.close();

    // An older schema refuses to start until db:init adds the Discord username column.
    const legacy = openDatabase(config);
    try { legacy.exec('ALTER TABLE users DROP COLUMN discord_username'); } finally { legacy.close(); }
    assert.throws(() => db.init({ initialize: false }), /schema is outdated/);
    db.init({ initialize: true });
    assert.equal(db.getUser(userId).discord_username, '');
    db.close();

    const panelUser = { id: 41, external_id: userId, username: 'legacy', email: 'dash@example.test', is_managed_externally: false };
    t.mock.method(globalThis, 'fetch', async (input, options) => {
      assert.equal(new URL(input).pathname, '/api/application/users/41');
      if (options.method === 'PATCH') Object.assign(panelUser, JSON.parse(options.body));
      return new Response(JSON.stringify({ attributes: panelUser }), { headers: { 'Content-Type': 'application/json' } });
    });
    const before = migration.readSnapshot(config);
    const target = { provider: 'pelican', panelUrl: 'https://target.example.test', apiKey: 'test-key' };
    const plan = migration.buildPlan(before, [panelUser], [], target, 'Dash');
    await migration.applyMigration(config, plan, directory);
    const after = migration.readSnapshot(config);
    assert.equal(after.binding[0].provider, 'pelican');
    assert.equal(after.users[0].panel_id, 41);
    assert.equal(after.users[0].panel_managed_externally, 1);
    assert.equal(after.users[0].panel_username, 'legacy', 'Users without a known Discord username keep their panel name');
    assert.equal(after.users[0].coin, balance);

    restore = databaseFixture('unused.sqlite');
    const restoreConfig = databaseConfig(process.env);
    await restore.setup();
    const { host, port, user, password, database } = restoreConfig;
    const mysql = await require('mysql2/promise').createConnection({ host, port, user, password, database, multipleStatements: true });
    try { await mysql.query(fs.readFileSync(path.join(directory, 'dash.sql'), 'utf8')); } finally { await mysql.end(); }
    assert.deepEqual(migration.readSnapshot(restoreConfig), before);
  } finally {
    db.close();
    await restore?.cleanup();
    await fixture.cleanup();
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
