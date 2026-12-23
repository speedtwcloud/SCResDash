const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { databaseFixture } = require('./database-fixture');
const { transaction } = require('../src/database/transaction');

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
  db.init();
  db.upsertUserFromDiscord({ discord_id: memberId, discord_name: 'Member', email: 'member@example.test', avatar_url: '' }, { inDiscord: true, agreeTerms: true });
  scratch = new DatabaseSync(scratchPath);
  scratch.exec('PRAGMA journal_mode = WAL; CREATE TABLE items (name TEXT NOT NULL)');
});

after(async () => {
  scratch.close();
  db.close();
  await fixture.cleanup();
  assert.ok(path.basename(directory).startsWith('dash-transaction-test-'));
  fs.rmSync(directory, { recursive: true, force: true });
});

const names = () => scratch.prepare('SELECT name FROM items ORDER BY rowid').all().map((row) => row.name);

test('a transaction commits its writes and returns the action result', () => {
  scratch.exec('DELETE FROM items');
  const result = transaction(scratch, () => {
    scratch.prepare('INSERT INTO items (name) VALUES (?)').run('kept');
    return 'done';
  });
  assert.equal(result, 'done');
  assert.deepEqual(names(), ['kept']);
  assert.equal(scratch.isTransaction, false);
});

test('a failed action rolls back and rethrows the same error', () => {
  scratch.exec('DELETE FROM items');
  const failure = new Error('stop');
  assert.throws(() => transaction(scratch, () => {
    scratch.prepare('INSERT INTO items (name) VALUES (?)').run('discarded');
    throw failure;
  }), (error) => error === failure);
  assert.deepEqual(names(), []);
  assert.equal(scratch.isTransaction, false);
});

test('a nested transaction becomes a savepoint inside the outer one', () => {
  scratch.exec('DELETE FROM items');
  transaction(scratch, () => {
    scratch.prepare('INSERT INTO items (name) VALUES (?)').run('outer');
    assert.throws(() => transaction(scratch, () => {
      scratch.prepare('INSERT INTO items (name) VALUES (?)').run('inner');
      throw new Error('inner failed');
    }), /inner failed/);
    transaction(scratch, () => scratch.prepare('INSERT INTO items (name) VALUES (?)').run('inner kept'));
  });
  assert.deepEqual(names(), ['outer', 'inner kept']);
});

test('the outermost transaction takes the write lock before the action runs', () => {
  const other = new DatabaseSync(scratchPath);
  other.exec('PRAGMA busy_timeout = 0');
  try {
    transaction(scratch, () => {
      assert.throws(() => transaction(other, () => assert.fail('the second writer must wait')), /locked/);
    });
  } finally {
    other.close();
  }
});

test('an async action is refused and its writes are rolled back', () => {
  scratch.exec('DELETE FROM items');
  assert.throws(() => transaction(scratch, async () => {
    scratch.prepare('INSERT INTO items (name) VALUES (?)').run('async');
  }), /must be synchronous/);
  assert.deepEqual(names(), []);
});

test('a failed rollback does not hide the error that stopped the transaction', () => {
  const statements = [];
  const connection = {
    dialect: 'mysql',
    inTransaction: false,
    exec(sql) {
      statements.push(sql);
      if (sql === 'BEGIN IMMEDIATE') this.inTransaction = true;
      if (sql === 'ROLLBACK') throw new Error('connection lost');
    },
  };
  const failure = new Error('write failed');
  assert.throws(() => transaction(connection, () => { throw failure; }), (error) => error === failure);
  assert.deepEqual(statements, ['BEGIN IMMEDIATE', 'ROLLBACK']);

  // After a lost MySQL connection the transaction is already gone: no savepoint rollback is sent.
  statements.length = 0;
  connection.inTransaction = true;
  assert.throws(() => transaction(connection, () => { connection.transactionLost = true; throw failure; }), (error) => error === failure);
  assert.equal(statements.length, 1);
  assert.match(statements[0], /^SAVEPOINT dash_savepoint_\d+$/);
});

test('dashboard writes can run inside an API transaction and roll back with it', () => {
  db.createRedeemCode({ code: 'NESTED', type: 'reusable', max_uses: 0, prize_coin: 5 });
  const coins = db.getUser(memberId).coin;
  assert.throws(() => apiStore.transaction(() => {
    db.redeemCodeForUser(memberId, 'NESTED');
    db.updateRedeemCode('NESTED', { type: 'reusable', max_uses: 3 });
    throw new Error('receipt failed');
  }), /receipt failed/);
  assert.equal(db.getUser(memberId).coin, coins);
  assert.equal(db.listUserLogs(memberId).filter((log) => log.type === 'redeem').length, 0);

  apiStore.transaction(() => db.redeemCodeForUser(memberId, 'NESTED'));
  assert.equal(db.getUser(memberId).coin, coins + 5);
});
