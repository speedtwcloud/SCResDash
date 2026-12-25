const path = require('node:path');

// MySQL connections one Dash process may keep open. Reads use them in parallel; write
// transactions still take turns.
const DEFAULT_POOL_SIZE = 10;

function databaseConfig(values, directory = process.cwd()) {
  const driver = String(values.DATABASE_DRIVER || 'sqlite').trim().toLowerCase();
  if (!['sqlite', 'mysql'].includes(driver)) throw new Error('DATABASE_DRIVER must be sqlite or mysql.');
  const autoInit = values.DATABASE_AUTO_INIT === undefined || values.DATABASE_AUTO_INIT === ''
    ? driver === 'sqlite' : /^(1|true|yes|on)$/i.test(values.DATABASE_AUTO_INIT);
  if (driver === 'sqlite') {
    return { driver, autoInit, path: path.resolve(directory, values.DATABASE_PATH || 'data/dash.sqlite') };
  }
  const host = values.MYSQL_HOST || '127.0.0.1';
  const port = Number(values.MYSQL_PORT || 3306);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('MYSQL_PORT must be from 1 to 65535.');
  if (!values.MYSQL_DATABASE || !values.MYSQL_USER) throw new Error('MYSQL_DATABASE and MYSQL_USER are required.');
  const poolSize = Number(values.MYSQL_POOL_SIZE || DEFAULT_POOL_SIZE);
  if (!Number.isInteger(poolSize) || poolSize < 1 || poolSize > 100) throw new Error('MYSQL_POOL_SIZE must be from 1 to 100.');
  return {
    driver, autoInit, host, port, database: values.MYSQL_DATABASE, user: values.MYSQL_USER,
    password: values.MYSQL_PASSWORD ?? '',
    ssl: /^(1|true|yes|on)$/i.test(values.MYSQL_TLS ?? ''),
    caPath: values.MYSQL_TLS_CA ? path.resolve(directory, values.MYSQL_TLS_CA) : '',
    poolSize,
  };
}

module.exports = { databaseConfig, DEFAULT_POOL_SIZE };
