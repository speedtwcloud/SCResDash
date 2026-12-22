const { randomBytes } = require('node:crypto');
const { mysqlConnectionOptions } = require('../src/database/mysqlOptions');

function databaseFixture(sqlitePath) {
  const mysql = process.env.DASH_TEST_MYSQL === '1';
  const name = `dash_test_${randomBytes(8).toString('hex')}`;
  const config = {
    host: process.env.DASH_TEST_MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.DASH_TEST_MYSQL_PORT || 3306),
    user: process.env.DASH_TEST_MYSQL_USER || 'root',
    password: process.env.DASH_TEST_MYSQL_PASSWORD || '',
  };
  Object.assign(process.env, {
    DATABASE_DRIVER: mysql ? 'mysql' : 'sqlite', DATABASE_AUTO_INIT: 'true', DATABASE_PATH: sqlitePath,
    MYSQL_HOST: config.host, MYSQL_PORT: String(config.port), MYSQL_USER: config.user,
    MYSQL_PASSWORD: config.password, MYSQL_DATABASE: name, MYSQL_TLS: 'false', MYSQL_TLS_CA: '',
  });
  let admin;
  let created = false;
  return {
    mysql,
    async setup({ create = true } = {}) {
      if (!mysql) return;
      admin = await require('mysql2/promise').createConnection(mysqlConnectionOptions(config));
      if (create) await admin.query(`CREATE DATABASE \`${name}\``);
      else {
        const [rows] = await admin.execute('SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?', [name]);
        if (rows.length) throw new Error('The temporary MySQL schema name already exists.');
      }
      created = true;
    },
    async cleanup() {
      if (!admin) return;
      try {
        if (created && /^dash_test_[a-f0-9]{16}$/.test(name)) await admin.query(`DROP DATABASE IF EXISTS \`${name}\``);
      } finally { await admin.end(); }
    },
  };
}

module.exports = { databaseFixture };
