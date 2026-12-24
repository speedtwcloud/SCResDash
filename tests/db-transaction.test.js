const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { databaseFixture } = require('./database-fixture');
const { transaction } = require('../src/database/transaction');
const { Database } = require('../src/database/connection');
const { openSqlite } = require('../src/database/sqlite');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dash-transaction-test-'));
const fixture = databaseFixture(path.join(directory, 'test.sqlite'));
for (const name of fs.readFileSync(path.join(__dirname, '../src/env.js'), 'utf8').matchAll(/process\.env\.([A-Z_0-9]+)/g)) process.env[name[1]] = '';
Object.assign(process.env, {
  NODE_ENV: 'test', SESSION_SECRET: crypto.randomBytes(32).toString('hex'), APP_URL: 'http://localhost:3000',
  ALLOW_DEV_LOGIN: 'false', DASH_PLUGINS_DIR: path.join(directory, 'plugins'),
});
const db = require('../src/db');
const apiStore = require('../src/apiStore');

const memberId = '600000000000000001';
const scratchPath = path.join(directory, 'scratch.sqlite');
let scratch;

before(async () => {
  await fixture.setup();
  await db.init();
  await db.upsertUserFromDiscord({ discord_id: memberId, discord_name: 'Member', email: 'member@example.test', avatar_url: '' }, { inDiscord: true, agreeTerms: true });
  scratch = openSqlite({ path: scratchPath }, { create: true });
  await scratch.exec('CREATE TABLE items (name TEXT NOT NULL)');
});

after(async () => {
  await scratch.close();
  await db.close();
  await fixture.cleanup();
  assert.ok(path.basename(directory).startsWith('dash-transaction-test-'));
  fs.rmSync(directory, { recursive: true, force: true });
});

const names = async () => (await scratch.prepare('SELECT name FROM items ORDER BY rowid').all()).map((row) => row.name);
const insert = (name) => scratch.prepare('INSERT INTO items (name) VALUES (?)').run(name);
const tick = () => new Promise((resolve) => setImmediate(resolve));

test('a transaction commits its writes and returns the action result', async () => {
  await scratch.exec('DELETE FROM items');
  const result = await transaction(scratch, async () => {
    await insert('kept');
    return 'done';
  });
  assert.equal(result, 'done');
  assert.deepEqual(await names(), ['kept']);
  assert.equal(scratch.inTransaction, false);
});

test('a failed action rolls back and rethrows the same error', async () => {
  await scratch.exec('DELETE FROM items');
  const failure = new Error('stop');
  await assert.rejects(transaction(scratch, async () => {
    await insert('discarded');
    await tick();
    throw failure;
  }), (error) => error === failure);
  assert.deepEqual(await names(), []);
  assert.equal(scratch.inTransaction, false);
});

test('a nested transaction becomes a savepoint inside the outer one', async () => {
  await scratch.exec('DELETE FROM items');
  await transaction(scratch, async () => {
    await insert('outer');
    await assert.rejects(transaction(scratch, async () => {
      await insert('inner');
      throw new Error('inner failed');
    }), /inner failed/);
    await transaction(scratch, () => insert('inner kept'));
  });
  assert.deepEqual(await names(), ['outer', 'inner kept']);
});

test('transactions in one process take turns, and other statements wait for the open one', async () => {
  await scratch.exec('DELETE FROM items');
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const first = transaction(scratch, async () => {
    await insert('first');
    await gate;
    await insert('first again');
  });
  await tick();
  // Started while the first transaction is open: neither may see or join its writes.
  const second = transaction(scratch, () => insert('second'));
  const outside = names();
  await tick();
  release();
  await Promise.all([first, second]);
  assert.deepEqual(await outside, ['first', 'first again']);
  assert.deepEqual(await names(), ['first', 'first again', 'second']);
});

test('statements started inside a transaction keep using it after an await', async () => {
  await scratch.exec('DELETE FROM items');
  await assert.rejects(transaction(scratch, async () => {
    await Promise.all(['a', 'b', 'c'].map(async (name) => {
      await tick();
      await insert(name);
    }));
    assert.equal((await names()).length, 3);
    throw new Error('undo all');
  }), /undo all/);
  assert.deepEqual(await names(), []);
});

test('the outermost transaction takes the write lock before the action runs', async () => {
  const other = openSqlite({ path: scratchPath });
  await other.exec('PRAGMA busy_timeout = 0');
  try {
    await transaction(scratch, async () => {
      await assert.rejects(transaction(other, () => assert.fail('the second writer must wait')), /locked/);
    });
  } finally {
    await other.close();
  }
});

test('BEGIN, COMMIT and ROLLBACK go through transaction() only', async () => {
  for (const sql of ['BEGIN', 'BEGIN IMMEDIATE', 'START TRANSACTION', 'COMMIT', 'ROLLBACK']) {
    await assert.rejects(scratch.exec(sql), /Use transaction\(\)/);
  }
});

test('a failed rollback does not hide the error that stopped the transaction', async () => {
  const statements = [];
  const session = {
    transactionLost: false,
    async begin() { statements.push('BEGIN'); },
    async commit() { statements.push('COMMIT'); },
    async rollback() {
      statements.push('ROLLBACK');
      throw new Error('connection lost');
    },
    async execute(kind, sql) { statements.push(sql); },
  };
  const connection = new Database({ dialect: 'mysql', withSession: (action) => action(session), close() {} });
  const failure = new Error('write failed');
  await assert.rejects(transaction(connection, async () => { throw failure; }), (error) => error === failure);
  assert.deepEqual(statements, ['BEGIN', 'ROLLBACK']);

  // After a lost MySQL connection the transaction is already gone: no savepoint rollback is sent.
  statements.length = 0;
  session.rollback = async () => { statements.push('ROLLBACK'); };
  await assert.rejects(transaction(connection, async () => {
    await transaction(connection, async () => { session.transactionLost = true; throw failure; });
  }), (error) => error === failure);
  assert.equal(statements.length, 3);
  assert.equal(statements[0], 'BEGIN');
  assert.match(statements[1], /^SAVEPOINT dash_savepoint_\d+$/);
  assert.equal(statements[2], 'ROLLBACK');
});

test('dashboard writes can run inside an API transaction and roll back with it', async () => {
  await db.createRedeemCode({ code: 'NESTED', type: 'reusable', max_uses: 0, prize_coin: 5 });
  const coins = (await db.getUser(memberId)).coin;
  await assert.rejects(apiStore.transaction(async () => {
    await db.redeemCodeForUser(memberId, 'NESTED');
    await db.updateRedeemCode('NESTED', { type: 'reusable', max_uses: 3 });
    throw new Error('receipt failed');
  }), /receipt failed/);
  assert.equal((await db.getUser(memberId)).coin, coins);
  assert.equal((await db.listUserLogs(memberId)).filter((log) => log.type === 'redeem').length, 0);

  await apiStore.transaction(() => db.redeemCodeForUser(memberId, 'NESTED'));
  assert.equal((await db.getUser(memberId)).coin, coins + 5);
});
