const fs = require('node:fs');
const path = require('node:path');
const { columnDefinition, mysqlSchema } = require('./mysqlSql');

function openDatabase(config, { create = false, readOnly = false } = {}) {
  if (config.driver === 'mysql') {
    const { MysqlDatabase } = require('./mysql');
    return new MysqlDatabase(config, { readOnly, create });
  }
  if (create) fs.mkdirSync(path.dirname(config.path), { recursive: true });
  else if (!fs.existsSync(config.path)) throw new Error('Initialize Dash with npm run db:init first.');
  const { DatabaseSync } = require('node:sqlite');
  const connection = new DatabaseSync(config.path, { readOnly });
  try {
    connection.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    if (create) connection.exec('PRAGMA journal_mode = WAL');
    return connection;
  } catch (error) {
    connection.close();
    throw error;
  }
}

function tableNames(connection) {
  const sql = connection.dialect === 'mysql'
    ? "SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'"
    : "SELECT name FROM sqlite_master WHERE type = 'table'";
  return new Set(connection.prepare(sql).all().map((row) => row.name));
}

function columnNames(connection, table) {
  const rows = connection.dialect === 'mysql'
    ? connection.prepare('SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?').all(table)
    : connection.prepare(`PRAGMA table_info(${table})`).all();
  return new Set(rows.map((row) => row.name));
}

function ensureColumns(connection, table, definitions) {
  const present = columnNames(connection, table);
  for (const [column, definition] of Object.entries(definitions)) {
    if (!present.has(column)) {
      const sql = connection.dialect === 'mysql' ? columnDefinition(column, definition) : definition;
      connection.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${sql}`);
    }
  }
}

function createSchema(connection, sql) {
  if (connection.dialect === 'mysql') {
    for (const statement of mysqlSchema(sql)) connection.exec(statement);
  } else connection.exec(sql);
}

function assertTables(connection, names) {
  const present = tableNames(connection);
  if (names.some((name) => !present.has(name))) throw new Error('The Dash database schema is incomplete. Run npm run db:init.');
}

module.exports = { openDatabase, tableNames, columnNames, createSchema, ensureColumns, assertTables };
