const { DatabaseSync } = require('node:sqlite');
const { Database, Lock } = require('./connection');

// node:sqlite runs each statement synchronously and quickly on a local file, so one
// connection is enough. It is lent to one statement or one transaction at a time.
class SqliteSession {
  constructor(connection) {
    this.connection = connection;
    this.transactionLost = false;
  }

  execute(kind, sql, params) {
    if (kind === 'exec') {
      this.connection.exec(sql);
      return undefined;
    }
    const statement = this.connection.prepare(sql);
    if (kind === 'get') return statement.get(...params);
    if (kind === 'all') return statement.all(...params);
    const result = statement.run(...params);
    return { changes: result.changes, lastInsertRowid: result.lastInsertRowid };
  }

  // IMMEDIATE takes the write lock before the action reads anything, so a read/modify/write
  // sequence cannot be interleaved with another writer.
  begin() {
    this.connection.exec('BEGIN IMMEDIATE');
  }

  commit() {
    this.connection.exec('COMMIT');
  }

  rollback() {
    if (this.connection.isTransaction) this.connection.exec('ROLLBACK');
  }
}

class SqliteDriver {
  dialect = 'sqlite';

  constructor(connection) {
    this.connection = connection;
    this.session = new SqliteSession(connection);
    this.lock = new Lock();
  }

  async withSession(action, limit) {
    await this.lock.acquire(limit);
    try {
      return await action(this.session);
    } finally {
      this.lock.release();
    }
  }

  // A consistent copy of the database file, also while Dash is writing to it.
  backup(file) {
    return require('node:sqlite').backup(this.connection, file);
  }

  close() {
    this.connection.close();
  }
}

function openSqlite(config, { create = false, readOnly = false } = {}) {
  const connection = new DatabaseSync(config.path, { readOnly });
  try {
    connection.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    if (create) connection.exec('PRAGMA journal_mode = WAL');
  } catch (error) {
    connection.close();
    throw error;
  }
  return new Database(new SqliteDriver(connection));
}

module.exports = { openSqlite };
