const { AsyncLocalStorage } = require('node:async_hooks');

// How long a statement or transaction waits for a free connection, and a transaction for
// the in-process write turn, before giving up. A transaction that hangs cannot hold up
// every request for longer than this.
const WAIT_LIMIT = 15000;

function busy() {
  return Object.assign(new Error('The Dash database is busy. Try again.'), { code: 'DATABASE_BUSY' });
}

// A first-come, first-served lock that a caller gives up on after WAIT_LIMIT.
class Lock {
  constructor() {
    this.held = false;
    this.queue = [];
  }

  acquire(limit = WAIT_LIMIT) {
    if (!this.held) {
      this.held = true;
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const waiter = { resolve, timer: setTimeout(() => {
        this.queue.splice(this.queue.indexOf(waiter), 1);
        reject(busy());
      }, limit) };
      this.queue.push(waiter);
    });
  }

  release() {
    const next = this.queue.shift();
    if (!next) {
      this.held = false;
      return;
    }
    clearTimeout(next.timer);
    next.resolve();
  }

  async run(action) {
    await this.acquire();
    try {
      return await action();
    } finally {
      this.release();
    }
  }
}

// Dash's database API for SQLite and MySQL. Every statement returns a promise.
//
// A driver lends out sessions (one SQLite connection, or pooled MySQL connections). A
// statement borrows a session for itself. A transaction keeps one session from BEGIN to
// COMMIT, and every statement called while it runs, found through AsyncLocalStorage, goes
// to that session; a nested transaction becomes a savepoint. Transactions in one process
// take turns, so only one at a time waits for the database's write lock.
class Database {
  constructor(driver) {
    this.driver = driver;
    this.dialect = driver.dialect;
    this.scope = new AsyncLocalStorage();
    this.writer = new Lock();
    this.savepoints = 0;
    this.closed = false;
  }

  // The transaction the caller is running in, if it is still open.
  current() {
    const transaction = this.scope.getStore();
    return transaction?.open ? transaction : null;
  }

  get inTransaction() {
    return Boolean(this.current());
  }

  prepare(sql) {
    return {
      get: (...params) => this.execute('get', sql, params),
      all: (...params) => this.execute('all', sql, params),
      run: (...params) => this.execute('run', sql, params),
    };
  }

  // Runs one or more statements separated by semicolons. Transactions go through transaction().
  async exec(sql) {
    if (/^\s*(?:BEGIN|START\s+TRANSACTION|COMMIT|ROLLBACK)\b/im.test(sql)) {
      throw new Error('Use transaction() to start or end a database transaction.');
    }
    await this.execute('exec', sql, []);
  }

  async execute(kind, sql, params) {
    if (this.closed) throw new Error('The database connection is closed.');
    const transaction = this.current();
    if (transaction) return transaction.session.execute(kind, sql, params, { inTransaction: true });
    return this.driver.withSession((session) => session.execute(kind, sql, params, { inTransaction: false }), WAIT_LIMIT);
  }

  async transaction(action) {
    if (this.closed) throw new Error('The database connection is closed.');
    const outer = this.current();
    if (outer) return this.savepoint(outer, action);
    return this.writer.run(() => this.driver.withSession(async (session) => {
      await session.begin();
      const transaction = { session, open: true };
      let result;
      try {
        result = await this.scope.run(transaction, action);
      } catch (error) {
        transaction.open = false;
        try {
          await session.rollback();
        } catch {
          // Report the error that stopped the transaction, not the failed cleanup.
        }
        throw error;
      }
      transaction.open = false;
      await session.commit();
      return result;
    }, WAIT_LIMIT));
  }

  async savepoint(transaction, action) {
    const name = `dash_savepoint_${++this.savepoints}`;
    const { session } = transaction;
    await session.execute('exec', `SAVEPOINT ${name}`, [], { inTransaction: true });
    try {
      const result = await action();
      await session.execute('exec', `RELEASE SAVEPOINT ${name}`, [], { inTransaction: true });
      return result;
    } catch (error) {
      // A lost MySQL connection has already discarded the whole transaction.
      if (!session.transactionLost) {
        await session.execute('exec', `ROLLBACK TO SAVEPOINT ${name}`, [], { inTransaction: true });
        await session.execute('exec', `RELEASE SAVEPOINT ${name}`, [], { inTransaction: true });
      }
      throw error;
    }
  }

  async close() {
    if (this.closed) return;
    this.closed = true;
    await this.driver.close();
  }
}

module.exports = { Database, Lock, WAIT_LIMIT };
