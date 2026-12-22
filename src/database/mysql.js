const path = require('node:path');
const { createHash } = require('node:crypto');
const { MessageChannel, receiveMessageOnPort, Worker } = require('node:worker_threads');
const { mysqlQuery } = require('./mysqlSql');

const LOST_CODES = new Set(['PROTOCOL_CONNECTION_LOST', 'ECONNRESET', 'EPIPE', 'ECONNABORTED', 'ETIMEDOUT']);
const isLost = (error) => LOST_CODES.has(error.code);
// Named locks belong to one connection, so a statement that uses them is not a plain read.
const isRead = (sql) => /^\s*SELECT\b/i.test(sql) && !/_LOCK\s*\(|\bFOR\s+(?:UPDATE|SHARE)\b/i.test(sql);

function connectionLost() {
  return Object.assign(new Error('MySQL operation failed (PROTOCOL_CONNECTION_LOST).'), { code: 'PROTOCOL_CONNECTION_LOST' });
}

// The existing DB interface and its transactions are synchronous. One worker
// keeps the MySQL connection and runs mysql2 while the caller waits for a reply.
//
// MySQL drops the connection when it restarts or after wait_timeout. The next
// statement then moves to a new connection, but only when that cannot write twice:
// it was never sent, or it is a plain read. A transaction never changes connection.
class MysqlDatabase {
  dialect = 'mysql';
  inTransaction = false;

  constructor(config, { readOnly = false, create = false } = {}) {
    this.config = config;
    this.readOnly = readOnly;
    this.closed = false;
    this.lock = `dash:${createHash('sha256').update(config.database.toLowerCase()).digest('hex').slice(0, 56)}`;
    this.connect(create);
  }

  // The server rolled this transaction back with its connection. It stays open here,
  // refusing every statement, until the caller ends it.
  get transactionLost() {
    return this.inTransaction && !this.worker;
  }

  connect(create = false) {
    const { port1, port2 } = new MessageChannel();
    this.port = port1;
    this.signal = new Int32Array(new SharedArrayBuffer(4));
    const worker = new Worker(path.join(__dirname, 'mysqlWorker.js'), {
      workerData: { config: this.config, readOnly: this.readOnly, create, port: port2, signal: this.signal }, transferList: [port2],
    });
    this.worker = worker;
    worker.on('error', () => { if (this.worker === worker) this.dispose(); });
    worker.unref();
    try { this.send('open'); } catch (error) { this.dispose(); throw error; }
  }

  request(operation, sql, params) {
    if (this.transactionLost) throw connectionLost();
    return this.reconnecting(() => this.send(operation, sql, params),
      (error) => !this.inTransaction && (error.unsent || isRead(sql)));
  }

  // Runs the action again on a new connection, once, if the connection was lost and
  // canRepeat allows it. A failed connection attempt is reported, not repeated.
  reconnecting(action, canRepeat) {
    if (this.closed) throw new Error('MySQL connection is closed.');
    if (!this.worker) this.connect();
    try {
      return action();
    } catch (error) {
      if (!isLost(error) || !canRepeat(error)) throw error;
    }
    this.connect();
    return action();
  }

  send(operation, sql, params) {
    Atomics.store(this.signal, 0, 0);
    this.port.postMessage({ operation, sql, params });
    if (Atomics.wait(this.signal, 0, 0, 15000) === 'timed-out') {
      this.dispose();
      throw new Error('MySQL operation timed out. The connection was closed.');
    }
    const response = receiveMessageOnPort(this.port)?.message;
    if (!response) {
      this.dispose();
      throw new Error('No response from the MySQL connection.');
    }
    if (response.error) {
      const { code, detail, unsent } = response.error;
      const action = operation === 'open' ? 'connection' : 'operation';
      const error = Object.assign(new Error(`MySQL ${action} failed (${code}).`), { code });
      if (unsent) Object.defineProperty(error, 'unsent', { value: true });
      if (detail) Object.defineProperty(error, 'sqlDetail', { value: detail });
      if (isLost(error)) this.dispose();
      throw error;
    }
    return response.rows;
  }

  dispose() {
    this.port.close();
    void this.worker?.terminate();
    this.worker = null;
  }

  close() {
    try { if (this.worker) this.send('close'); } finally {
      this.closed = true;
      this.dispose();
      this.inTransaction = false;
    }
  }

  prepare(sql) {
    const query = mysqlQuery(sql);
    const run = (...params) => this.request('execute', query, params);
    return {
      get: (...params) => run(...params)[0],
      all: run,
      run: (...params) => {
        const result = run(...params);
        return { changes: result.affectedRows, lastInsertRowid: result.insertId };
      },
    };
  }

  begin() {
    // Nothing is written before the transaction starts, and a lost connection gives up
    // its lock, so both steps can be repeated together.
    this.reconnecting(() => {
      // Serialize the app's read/modify/write transactions across Dash processes.
      const [{ acquired }] = this.send('execute', 'SELECT GET_LOCK(?, 5) AS acquired', [this.lock]);
      if (acquired !== 1) throw new Error('The Dash MySQL database is busy. Try again.');
      try {
        this.send('query', 'START TRANSACTION');
      } catch (error) {
        this.dispose();
        throw error;
      }
    }, () => true);
    this.inTransaction = true;
  }

  finish(statement) {
    try {
      if (!this.transactionLost) this.send('query', statement);
      else if (statement === 'COMMIT') throw connectionLost();
    } catch (error) {
      this.dispose();
      throw error;
    } finally {
      this.inTransaction = false;
    }
    if (!this.worker) return;
    // The transaction has ended, so this cannot fail it any more. Closing also gives up the lock.
    try { this.send('execute', 'SELECT RELEASE_LOCK(?)', [this.lock]); } catch { this.dispose(); }
  }

  exec(sql) {
    for (const statement of sql.split(';').map((item) => item.trim()).filter(Boolean)) {
      if (statement === 'BEGIN' || statement === 'BEGIN IMMEDIATE') this.begin();
      else if (statement === 'COMMIT' || statement === 'ROLLBACK') {
        if (this.inTransaction) this.finish(statement);
      } else this.request('query', mysqlQuery(statement));
    }
  }
}

module.exports = { MysqlDatabase };
