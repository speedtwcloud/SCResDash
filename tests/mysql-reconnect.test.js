const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { once } = require('node:events');
const { Worker } = require('node:worker_threads');
const { databaseConfig } = require('../src/database/config');
const { openDatabase } = require('../src/database');
const { transaction } = require('../src/database/transaction');

const LOST = { code: 'PROTOCOL_CONNECTION_LOST' };
const INSERT = 'INSERT INTO sessions (id) VALUES (?)';
const SELECT = 'SELECT value FROM config WHERE id = ?';
let server;
let connection;
let port;

// These tests follow one connection; the last one also opens a pool.
const config = (size) => databaseConfig({
  DATABASE_DRIVER: 'mysql', MYSQL_HOST: '127.0.0.1', MYSQL_PORT: String(port), MYSQL_DATABASE: 'dash', MYSQL_USER: 'dash',
  MYSQL_POOL_SIZE: String(size),
});

async function tell(action, value) {
  server.postMessage({ action, value });
  return (await once(server, 'message'))[0].result;
}

// What the server executed since the last call, without the setup of each new connection.
async function received() {
  return (await tell('received')).map((entry) => entry.sql).filter((sql) => !sql.startsWith('SET SESSION'));
}

before(async () => {
  server = new Worker(path.join(__dirname, 'mysql-fault-server.js'));
  [{ port }] = await once(server, 'message');
  connection = await openDatabase(config(1));
});

beforeEach(async () => {
  assert.equal((await connection.prepare(SELECT).get(1)).value, 1);
  await tell('received');
});

after(async () => {
  await connection?.close();
  if (server) {
    await tell('stop');
    await server.terminate();
  }
});

for (const [event, label] of [['restart', 'a MySQL restart'], ['expire', 'an idle timeout']]) {
  test(`the first statement after ${label} succeeds and runs once`, async () => {
    await tell(event);
    assert.equal((await connection.prepare(SELECT).get(1)).value, 1);
    assert.deepEqual(await received(), [SELECT]);

    await tell(event);
    assert.equal((await connection.prepare(INSERT).run('a')).changes, 1);
    assert.deepEqual(await received(), [INSERT]);

    await tell(event);
    assert.equal(await transaction(connection, async () => (await connection.prepare(INSERT).run('b')).changes), 1);
    assert.deepEqual(await received(), [
      'SELECT GET_LOCK(?, 5) AS acquired', 'START TRANSACTION', INSERT, 'COMMIT', 'SELECT RELEASE_LOCK(?)',
    ]);
  });
}

test('a read that loses its connection is repeated', async () => {
  await tell('hangUpOn', 'SELECT value');
  assert.equal((await connection.prepare(SELECT).get(1)).value, 1);
  assert.deepEqual(await received(), [SELECT, SELECT]);
});

test('a write that may have reached MySQL is reported and never repeated', async () => {
  await tell('hangUpOn', 'INSERT');
  await assert.rejects(async () => await connection.prepare(INSERT).run('a'), LOST);
  assert.deepEqual(await received(), [INSERT]);
  assert.equal((await connection.prepare(INSERT).run('b')).changes, 1);
});

test('a transaction starts over when its first steps lose the connection', async () => {
  for (const step of ['GET_LOCK', 'START TRANSACTION']) {
    await tell('hangUpOn', step);
    assert.equal(await transaction(connection, async () => (await connection.prepare(INSERT).run('a')).changes), 1);
    const statements = await received();
    assert.equal(statements.filter((sql) => sql === INSERT).length, 1);
    assert.deepEqual(statements.slice(-5), [
      'SELECT GET_LOCK(?, 5) AS acquired', 'START TRANSACTION', INSERT, 'COMMIT', 'SELECT RELEASE_LOCK(?)',
    ]);
  }
});

test('a transaction that loses its connection fails as a whole', async () => {
  // Neither a read nor a write may move on to a new connection, even if the action hides the error.
  for (const hangUpOn of ['SELECT value', 'INSERT']) {
    await tell('hangUpOn', hangUpOn);
    await assert.rejects(async () => await transaction(connection, async () => {
      try { await connection.prepare(SELECT).get(1); await connection.prepare(INSERT).run('a'); } catch {}
      try { await connection.prepare(INSERT).run('b'); } catch {}
    }), LOST);
    assert.equal(connection.inTransaction, false);
    const statements = await received();
    assert.equal(statements.at(-1), hangUpOn === 'INSERT' ? INSERT : SELECT);
    assert.equal(statements.filter((sql) => sql === INSERT).length, hangUpOn === 'INSERT' ? 1 : 0);
  }

  // The same holds inside a savepoint, where the first error is the one reported.
  await tell('hangUpOn', 'INSERT');
  await assert.rejects(async () => await transaction(connection, async () => await transaction(connection, async () => await connection.prepare(INSERT).run('a'))), LOST);
  assert.equal((await received()).at(-1), INSERT);

  // The next transaction works again.
  assert.equal(await transaction(connection, async () => (await connection.prepare(INSERT).run('c')).changes), 1);
});

test('losing the connection at the end reports only what is uncertain', async () => {
  await tell('hangUpOn', 'COMMIT');
  await assert.rejects(async () => await transaction(connection, async () => await connection.prepare(INSERT).run('a')), LOST);
  assert.deepEqual((await received()).slice(-2), [INSERT, 'COMMIT']);

  // The commit was confirmed, so a failed lock release must not turn it into an error.
  await tell('hangUpOn', 'RELEASE_LOCK');
  assert.equal(await transaction(connection, async () => (await connection.prepare(INSERT).run('b')).changes), 1);
  assert.equal((await received()).filter((sql) => sql === INSERT).length, 1);
});

test('a read waits for an open transaction on one connection, and goes ahead with a pool', async () => {
  for (const size of [1, 2]) {
    const pooled = await openDatabase(config(size));
    try {
      let begun;
      let release;
      const started = new Promise((resolve) => { begun = resolve; });
      const gate = new Promise((resolve) => { release = resolve; });
      const open = transaction(pooled, async () => {
        await pooled.prepare(INSERT).run('a');
        begun();
        await gate;
      });
      await started;
      let read = false;
      const reading = pooled.prepare(SELECT).get(1).then(() => { read = true; });
      await new Promise((resolve) => setTimeout(resolve, 50));
      assert.equal(read, size > 1, `pool size ${size}`);
      release();
      await Promise.all([open, reading]);
      const statements = await tell('received');
      const owner = (sql) => statements.find((entry) => entry.sql === sql).connection;
      if (size > 1) assert.notEqual(owner(SELECT), owner(INSERT));
      else assert.equal(owner(SELECT), owner(INSERT));
    } finally {
      await pooled.close();
    }
  }
});

test('every MariaDB connection works like MySQL, also on versions without the isolation setting', async () => {
  await tell('mariadb', '10.6.12-MariaDB');
  const pooled = await openDatabase(config(2));
  // Each new connection asks once, before its first statement from Dash.
  const asked = async () => {
    const entries = (await tell('received')).filter(({ sql }) => sql.includes('innodb_snapshot_isolation') || !sql.startsWith('SET SESSION'));
    for (const id of new Set(entries.map((entry) => entry.connection))) {
      const own = entries.filter((entry) => entry.connection === id).map((entry) => entry.sql).filter((sql) => !sql.includes('VERSION()'));
      assert.equal(own[0], 'SET SESSION innodb_snapshot_isolation = OFF');
      assert.equal(own.filter((sql) => sql === own[0]).length, 1);
    }
    return new Set(entries.map((entry) => entry.connection)).size;
  };
  const readTwice = () => Promise.all([pooled.prepare(SELECT).get(1), pooled.prepare(SELECT).get(1)]);
  try {
    await readTwice();
    assert.equal(await asked(), 2);
    await tell('restart');
    await readTwice();
    assert.equal(await asked(), 2);

    await pooled.prepare('INSERT INTO nodes (id, name) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name').run(1, 'a');
    assert.deepEqual(await received(), ['INSERT INTO nodes (id, name) VALUES (?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name)']);
  } finally {
    await pooled.close();
    await tell('mariadb', null);
  }
});
