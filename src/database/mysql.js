const { createHash } = require('node:crypto');
const { mysqlConnectionOptions } = require('./mysqlOptions');
const { mysqlQuery } = require('./mysqlSql');
const { Database } = require('./connection');

const STATEMENT_TIMEOUT = 15000;
const LOST_CODES = new Set(['PROTOCOL_CONNECTION_LOST', 'ECONNRESET', 'EPIPE', 'ECONNABORTED', 'ETIMEDOUT']);
const isLost = (error) => LOST_CODES.has(error.code);
// Named locks belong to one connection, so a statement that uses them is not a plain read.
const isRead = (sql) => /^\s*SELECT\b/i.test(sql) && !/_LOCK\s*\(|\bFOR\s+(?:UPDATE|SHARE)\b/i.test(sql);

function connectionLost() {
  return Object.assign(new Error('MySQL operation failed (PROTOCOL_CONNECTION_LOST).'), { code: 'PROTOCOL_CONNECTION_LOST' });
}

// mysql2 errors carry the SQL and its values. Only the code (and, for a malformed statement,
// MySQL's message) is passed on.
function reported(error, operation, lost) {
  if (error.code === 'PROTOCOL_SEQUENCE_TIMEOUT') {
    return Object.assign(new Error('MySQL operation timed out. The connection was closed.'), { code: 'PROTOCOL_SEQUENCE_TIMEOUT' });
  }
  // mysql2 refuses a command with this message once it has closed the connection itself.
  const unsent = error.unsent || / closed state$/.test(error.message || '');
  const code = operation !== 'open' && (lost || error.fatal) ? 'PROTOCOL_CONNECTION_LOST' : error.code || 'DATABASE_ERROR';
  const action = operation === 'open' ? 'connection' : 'operation';
  const result = Object.assign(new Error(`MySQL ${action} failed (${code}).`), { code });
  if (unsent) Object.defineProperty(result, 'unsent', { value: true });
  if (error.code === 'ER_PARSE_ERROR' || error.code === 'ER_BAD_FIELD_ERROR') Object.defineProperty(result, 'sqlDetail', { value: error.sqlMessage });
  return result;
}

// Since 11.6.2 MariaDB refuses to write a row that changed after the transaction first read
// (ER_CHECKREAD). MySQL writes the newest row, which is what Dash's transactions are built for.
async function matchMysqlIsolation(connection) {
  try {
    await connection.query('SET SESSION innodb_snapshot_isolation = OFF');
  } catch (error) {
    if (error.code !== 'ER_UNKNOWN_SYSTEM_VARIABLE') throw error; // Older versions always work like MySQL.
  }
}

// One MySQL or MariaDB connection.
//
// MySQL drops the connection when it restarts or after wait_timeout. The next statement
// then moves to a new connection, but only when that cannot write twice: it was never
// sent, or it is a plain read. A transaction never changes connection.
class MysqlSession {
  constructor(driver) {
    this.driver = driver;
    this.connection = null;
    this.lost = false;
    this.inTransaction = false;
  }

  // The server rolled this transaction back with its connection. It stays open here,
  // refusing every statement, until the caller ends it.
  get transactionLost() {
    return this.inTransaction && !this.connection;
  }

  async connect(create = false) {
    const { config, readOnly } = this.driver;
    const { createConnection, escapeId } = require('mysql2/promise');
    const options = mysqlConnectionOptions(config);
    let connection;
    try {
      try {
        connection = await createConnection({ ...options, database: config.database });
      } catch (error) {
        if (!create || readOnly || error.code !== 'ER_BAD_DB_ERROR') throw error;
        const bootstrap = await createConnection(options);
        try {
          await bootstrap.query(`CREATE DATABASE IF NOT EXISTS ${escapeId(config.database, true)} CHARACTER SET utf8mb4 COLLATE utf8mb4_bin`);
        } finally { await bootstrap.end(); }
        connection = await createConnection({ ...options, database: config.database });
      }
      // Whichever comes first: 'end' when the server just hangs up, 'error' when it sends a
      // farewell packet before (after wait_timeout).
      const lost = () => { if (this.connection === connection) this.lost = true; };
      connection.on('error', lost);
      connection.on('end', lost);
      await connection.query('SET SESSION innodb_lock_wait_timeout = 5');
      await connection.query('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
      if (this.driver.mariadb === undefined) {
        const [[{ version }]] = await connection.query('SELECT VERSION() AS version');
        this.driver.mariadb = /mariadb/i.test(version);
      }
      if (this.driver.mariadb) await matchMysqlIsolation(connection);
      if (readOnly) await connection.query('SET SESSION TRANSACTION READ ONLY');
    } catch (error) {
      connection?.destroy();
      throw reported(error, 'open', false);
    }
    this.connection = connection;
    this.lost = false;
  }

  dispose() {
    this.connection?.destroy();
    this.connection = null;
  }

  async send(operation, sql, params) {
    if (!this.connection) throw connectionLost();
    if (this.lost) {
      this.dispose();
      throw Object.defineProperty(connectionLost(), 'unsent', { value: true });
    }
    const connection = this.connection;
    try {
      const [rows] = await connection[operation]({ sql, timeout: STATEMENT_TIMEOUT }, params);
      return rows;
    } catch (error) {
      const result = reported(error, operation, this.lost && this.connection === connection);
      if (isLost(result) || result.code === 'PROTOCOL_SEQUENCE_TIMEOUT') {
        if (this.connection === connection) this.dispose();
      }
      throw result;
    }
  }

  // Runs the action again on a new connection, once, if the connection was lost and
  // canRepeat allows it. A failed connection attempt is reported, not repeated.
  async reconnecting(action, canRepeat) {
    if (!this.connection) await this.connect();
    try {
      return await action();
    } catch (error) {
      if (!isLost(error) || !canRepeat(error)) throw error;
    }
    await this.connect();
    return action();
  }

  async execute(kind, sql, params) {
    if (this.transactionLost) throw connectionLost();
    if (kind === 'exec') {
      for (const statement of sql.split(';').map((item) => item.trim()).filter(Boolean)) {
        await this.request('query', mysqlQuery(statement, this.driver.mariadb));
      }
      return undefined;
    }
    const rows = await this.request('execute', mysqlQuery(sql, this.driver.mariadb), params);
    if (kind === 'get') return rows[0];
    if (kind === 'all') return rows;
    return { changes: rows.affectedRows, lastInsertRowid: rows.insertId };
  }

  request(operation, sql, params) {
    if (this.inTransaction) return this.send(operation, sql, params);
    return this.reconnecting(() => this.send(operation, sql, params), (error) => error.unsent || isRead(sql));
  }

  async begin() {
    // Nothing is written before the transaction starts, and a lost connection gives up
    // its lock, so both steps can be repeated together.
    await this.reconnecting(async () => {
      // Serialize the app's read/modify/write transactions across Dash processes.
      const [{ acquired }] = await this.send('execute', 'SELECT GET_LOCK(?, 5) AS acquired', [this.driver.lock]);
      if (acquired !== 1) throw new Error('The Dash MySQL database is busy. Try again.');
      try {
        await this.send('query', 'START TRANSACTION');
      } catch (error) {
        this.dispose();
        throw error;
      }
    }, () => true);
    this.inTransaction = true;
  }

  async finish(statement) {
    try {
      if (!this.transactionLost) await this.send('query', statement);
      else if (statement === 'COMMIT') throw connectionLost();
    } catch (error) {
      this.dispose();
      throw error;
    } finally {
      this.inTransaction = false;
    }
    if (!this.connection) return;
    // The transaction has ended, so this cannot fail it any more. Closing also gives up the lock.
    try { await this.send('execute', 'SELECT RELEASE_LOCK(?)', [this.driver.lock]); } catch { this.dispose(); }
  }

  commit() {
    return this.finish('COMMIT');
  }

  rollback() {
    return this.finish('ROLLBACK');
  }

  async close() {
    const connection = this.connection;
    this.connection = null;
    if (!connection) return;
    if (this.lost) {
      connection.destroy();
      return;
    }
    try { await connection.end(); } catch { connection.destroy(); }
  }
}

// Lends out up to config.poolSize connections (MYSQL_POOL_SIZE), opened when first needed.
// A statement outside a transaction takes any free connection, so reads do not wait for a
// transaction to finish. The first connection is opened at startup.
class MysqlDriver {
  dialect = 'mysql';

  constructor(config, { readOnly = false } = {}) {
    this.config = config;
    this.readOnly = readOnly;
    this.size = Math.max(1, Number(config.poolSize) || 1);
    this.sessions = [];
    this.idle = [];
    this.waiting = [];
    this.lock = `dash:${createHash('sha256').update(config.database.toLowerCase()).digest('hex').slice(0, 56)}`;
  }

  async open(create) {
    const session = new MysqlSession(this);
    await session.connect(create);
    this.sessions.push(session);
    this.idle.push(session);
  }

  acquire(limit) {
    const session = this.idle.pop();
    if (session) return Promise.resolve(session);
    if (this.sessions.length < this.size) {
      const created = new MysqlSession(this);
      this.sessions.push(created);
      return Promise.resolve(created);
    }
    return new Promise((resolve, reject) => {
      const waiter = { resolve, timer: setTimeout(() => {
        this.waiting.splice(this.waiting.indexOf(waiter), 1);
        reject(Object.assign(new Error('The Dash database is busy. Try again.'), { code: 'DATABASE_BUSY' }));
      }, limit) };
      this.waiting.push(waiter);
    });
  }

  release(session) {
    const next = this.waiting.shift();
    if (next) {
      clearTimeout(next.timer);
      next.resolve(session);
    } else this.idle.push(session);
  }

  async withSession(action, limit) {
    const session = await this.acquire(limit);
    try {
      return await action(session);
    } finally {
      this.release(session);
    }
  }

  async close() {
    for (const waiter of this.waiting.splice(0)) clearTimeout(waiter.timer);
    await Promise.all(this.sessions.map((session) => session.close()));
  }
}

async function openMysql(config, { readOnly = false, create = false } = {}) {
  const driver = new MysqlDriver(config, { readOnly });
  // Open the first connection now, so a wrong address or password is reported at startup.
  await driver.open(create);
  return new Database(driver);
}

module.exports = { openMysql, MysqlSession };
