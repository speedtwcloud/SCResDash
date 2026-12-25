const fs = require('node:fs');
const path = require('node:path');
const { columnDefinition, mysqlSchema } = require('./mysqlSql');

// Opens Dash's database. The result has the same API for SQLite and MySQL; see connection.js.
async function openDatabase(config, { create = false, readOnly = false } = {}) {
  if (config.driver === 'mysql') {
    const { openMysql } = require('./mysql');
    return openMysql(config, { readOnly, create });
  }
  if (create) fs.mkdirSync(path.dirname(config.path), { recursive: true });
  else if (!fs.existsSync(config.path)) throw new Error('Initialize Dash with npm run db:init first.');
  const { openSqlite } = require('./sqlite');
  return openSqlite(config, { readOnly, create });
}

async function tableNames(connection) {
  const sql = connection.dialect === 'mysql'
    ? "SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'"
    : "SELECT name FROM sqlite_master WHERE type = 'table'";
  return new Set((await connection.prepare(sql).all()).map((row) => row.name));
}

async function columnNames(connection, table) {
  const rows = connection.dialect === 'mysql'
    ? await connection.prepare('SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?').all(table)
    : await connection.prepare(`PRAGMA table_info(${table})`).all();
  return new Set(rows.map((row) => row.name));
}

async function ensureColumns(connection, table, definitions) {
  const present = await columnNames(connection, table);
  for (const [column, definition] of Object.entries(definitions)) {
    if (!present.has(column)) {
      const sql = connection.dialect === 'mysql' ? columnDefinition(column, definition) : definition;
      await connection.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${sql}`);
    }
  }
}

async function createSchema(connection, sql) {
  if (connection.dialect === 'mysql') {
    for (const statement of mysqlSchema(sql)) await connection.exec(statement);
  } else await connection.exec(sql);
}

async function assertTables(connection, names) {
  const present = await tableNames(connection);
  if (names.some((name) => !present.has(name))) throw new Error('The Dash database schema is incomplete. Run npm run db:init.');
}

module.exports = { openDatabase, tableNames, columnNames, createSchema, ensureColumns, assertTables };
