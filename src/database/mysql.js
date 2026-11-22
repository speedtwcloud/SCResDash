const path = require('node:path');
const { createHash } = require('node:crypto');
const { MessageChannel, receiveMessageOnPort, Worker } = require('node:worker_threads');
const { mysqlQuery } = require('./mysqlSql');

// The existing DB interface and its transactions are synchronous. One worker
// keeps the MySQL connection and runs mysql2 while the caller waits for a reply.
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
    try { this.request('open'); } catch (error) { this.dispose(); throw error; }
  }

  request(operation, sql, params) {
    if (this.closed) throw new Error('MySQL connection is closed.');
    // A failed operation is never replayed. The next operation can use a new connection.
    if (!this.worker) this.connect();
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
      const { code, detail } = response.error;
      const action = operation === 'open' ? 'connection' : 'operation';
      const error = Object.assign(new Error(`MySQL ${action} failed (${code}).`), { code });
      if (detail) Object.defineProperty(error, 'sqlDetail', { value: detail });
      if (['PROTOCOL_CONNECTION_LOST', 'ECONNRESET', 'EPIPE', 'ECONNABORTED', 'ETIMEDOUT'].includes(code)) this.dispose();
      throw error;
    }
    return response.rows;
  }

  dispose() {
    this.port.close();
    void this.worker?.terminate();
    this.worker = null;
    this.inTransaction = false;
  }

  close() {
    try { if (this.worker) this.request('close'); } finally {
      this.closed = true;
      this.dispose();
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
    // Serialize the app's read/modify/write transactions across Dash processes.
    if (this.prepare('SELECT GET_LOCK(?, 5) AS acquired').get(this.lock).acquired !== 1) {
      throw new Error('The Dash MySQL database is busy. Try again.');
    }
    try {
      this.request('query', 'START TRANSACTION');
      this.inTransaction = true;
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  finish(statement) {
    try {
      this.request('query', statement);
      this.prepare('SELECT RELEASE_LOCK(?)').get(this.lock);
      this.inTransaction = false;
    } catch (error) {
      this.dispose();
      throw error;
    }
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
