const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { databaseFixture } = require('./database-fixture');
const { databaseConfig } = require('../src/database/config');
const { isLoopbackHost, mysqlConnectionOptions } = require('../src/database/mysqlOptions');
const { openDatabase } = require('../src/database');
const { mysqlQuery } = require('../src/database/mysqlSql');

test('MySQL fetches the server key only on plain loopback connections', () => {
  for (const host of ['127.0.0.1', '127.1.2.3', 'localhost', 'LOCALHOST', ' localhost ', '::1', '[::1]', '0:0:0:0:0:0:0:1', '::0001']) {
    assert.equal(isLoopbackHost(host), true, host);
  }
  for (const host of ['localhost.example.com', 'localhost.', 'mylocalhost', '127.0.0.1.example.com', '128.0.0.1',
    '10.0.0.5', 'db.example.com', '::2', 'fe80::1', '::ffff:127.0.0.1', '', undefined]) {
    assert.equal(isLoopbackHost(host), false, String(host));
  }

  const local = databaseConfig({ DATABASE_DRIVER: 'mysql', MYSQL_DATABASE: 'dash', MYSQL_USER: 'dash' });
  assert.equal(local.host, '127.0.0.1');
  assert.equal(local.poolSize, 10);
  assert.equal(databaseConfig({ DATABASE_DRIVER: 'mysql', MYSQL_DATABASE: 'dash', MYSQL_USER: 'dash', MYSQL_POOL_SIZE: '1' }).poolSize, 1);
  for (const size of ['0', '101', '2.5', 'many']) {
    assert.throws(() => databaseConfig({ DATABASE_DRIVER: 'mysql', MYSQL_DATABASE: 'dash', MYSQL_USER: 'dash', MYSQL_POOL_SIZE: size }), /MYSQL_POOL_SIZE/, size);
  }
  assert.equal(mysqlConnectionOptions(local).allowPublicKeyRetrieval, true);
  assert.equal(mysqlConnectionOptions({ ...local, host: '::1' }).allowPublicKeyRetrieval, true);
  for (const host of ['db.example.com', 'localhost.example.com', '10.0.0.5']) {
    const options = mysqlConnectionOptions({ ...local, host });
    assert.equal('allowPublicKeyRetrieval' in options, false, host);
    assert.equal(options.ssl, undefined, host);
  }

  const readCa = (file) => `CA from ${file}`;
  for (const host of ['127.0.0.1', 'db.example.com']) {
    const options = mysqlConnectionOptions({ ...local, host, ssl: true, caPath: '/etc/mysql/ca.pem' }, readCa);
    assert.equal('allowPublicKeyRetrieval' in options, false, host);
    assert.deepEqual(options.ssl, { rejectUnauthorized: true, verifyIdentity: true, ca: 'CA from /etc/mysql/ca.pem' });
  }
  assert.deepEqual(mysqlConnectionOptions({ ...local, ssl: true }).ssl, { rejectUnauthorized: true, verifyIdentity: true });

  // Only the MySQL driver imports mysql2, so every connection Dash opens uses these options.
  const root = path.join(__dirname, '..');
  const importers = ['src', 'scripts']
    .flatMap((folder) => fs.readdirSync(path.join(root, folder), { recursive: true }).map((file) => path.join(folder, file)))
    .filter((file) => file.endsWith('.js') && /require\(['"]mysql2/.test(fs.readFileSync(path.join(root, file), 'utf8')))
    .map((file) => file.split(path.sep).join('/'));
  assert.deepEqual(importers, ['src/database/mysql.js']);
  assert.match(fs.readFileSync(path.join(root, 'src/database/mysql.js'), 'utf8'), /mysqlConnectionOptions\(config\)/);
});

test('an upsert is written the way MySQL and MariaDB each understand', () => {
  const upsert = 'INSERT INTO nodes (id, name) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name';
  assert.equal(mysqlQuery(upsert), 'INSERT INTO nodes (id, name) VALUES (?, ?) AS incoming ON DUPLICATE KEY UPDATE name = incoming.name');
  assert.equal(mysqlQuery(upsert, true), 'INSERT INTO nodes (id, name) VALUES (?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name)');
});

// MariaDB 11.6.2 and newer refuse this unless Dash asks for the MySQL behavior.
test('a transaction can write a row that changed after it first read', { skip: process.env.DASH_TEST_MYSQL !== '1' }, async () => {
  const fixture = databaseFixture('unused.sqlite');
  await fixture.setup();
  const config = databaseConfig(process.env);
  const [connection, other] = [await openDatabase(config), await openDatabase(config)];
  try {
    await connection.exec('CREATE TABLE balance (id INT PRIMARY KEY, coin BIGINT) ENGINE=InnoDB; INSERT INTO balance VALUES (1, 10)');
    await connection.transaction(async () => {
      assert.equal((await connection.prepare('SELECT coin FROM balance WHERE id = 1').get()).coin, 10);
      await other.prepare('UPDATE balance SET coin = coin + 5 WHERE id = 1').run();
      await connection.prepare('UPDATE balance SET coin = coin + 1 WHERE id = 1').run();
    });
    assert.equal((await other.prepare('SELECT coin FROM balance WHERE id = 1').get()).coin, 16);
  } finally {
    await connection.close();
    await other.close();
    await fixture.cleanup();
  }
});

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
    await assert.rejects(async () => await db.init({ initialize: false }), /ER_BAD_DB_ERROR/);
    await db.init({ initialize: true });
    await db.upsertUserFromDiscord({ discord_id: userId, discord_name: '玩家 😀', discord_username: 'player.one', email: 'dash@example.test' });
    assert.equal((await db.getUser(userId)).discord_username, 'player.one');
    await db.updateUserPanelId(userId, 7);
    await db.adjustUserCoins(userId, 23);
    const balance = (await db.getUser(userId)).coin;
    const inspection = await openDatabase(config);
    try { await inspection.exec('DELETE FROM redeem_code'); } finally { await inspection.close(); }

    await db.init({ initialize: false });
    assert.equal((await db.getUser(userId)).coin, balance);
    assert.equal((await db.dashboardStats()).activeRedeemCodes, 0);
    await db.close();

    // An older schema refuses to start until db:init adds the Discord username column.
    const legacy = await openDatabase(config);
    try { await legacy.exec('ALTER TABLE users DROP COLUMN discord_username'); } finally { await legacy.close(); }
    await assert.rejects(async () => await db.init({ initialize: false }), /schema is outdated/);
    await db.init({ initialize: true });
    assert.equal((await db.getUser(userId)).discord_username, '');
    await db.close();

    const panelUser = { id: 41, external_id: userId, username: 'legacy', email: 'dash@example.test', is_managed_externally: false };
    t.mock.method(globalThis, 'fetch', async (input, options) => {
      assert.equal(new URL(input).pathname, '/api/application/users/41');
      if (options.method === 'PATCH') Object.assign(panelUser, JSON.parse(options.body));
      return new Response(JSON.stringify({ attributes: panelUser }), { headers: { 'Content-Type': 'application/json' } });
    });
    const before = await migration.readSnapshot(config);
    const target = { provider: 'pelican', panelUrl: 'https://target.example.test', apiKey: 'test-key' };
    const plan = migration.buildPlan(before, [panelUser], [], target, 'Dash');
    await migration.applyMigration(config, plan, directory);
    const after = await migration.readSnapshot(config);
    assert.equal(after.binding[0].provider, 'pelican');
    assert.equal(after.users[0].panel_id, 41);
    assert.equal(after.users[0].panel_managed_externally, 1);
    assert.equal(after.users[0].panel_username, 'legacy', 'Users without a known Discord username keep their panel name');
    assert.equal(after.users[0].coin, balance);

    restore = databaseFixture('unused.sqlite');
    const restoreConfig = databaseConfig(process.env);
    await restore.setup();
    const mysql = await require('mysql2/promise').createConnection({
      ...mysqlConnectionOptions(restoreConfig), database: restoreConfig.database, multipleStatements: true,
    });
    try { await mysql.query(fs.readFileSync(path.join(directory, 'dash.sql'), 'utf8')); } finally { await mysql.end(); }
    assert.deepEqual(await migration.readSnapshot(restoreConfig), before);
  } finally {
    await db.close();
    await restore?.cleanup();
    await fixture.cleanup();
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
