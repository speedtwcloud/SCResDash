const fs = require('node:fs');
const { workerData } = require('node:worker_threads');

const { config, readOnly, create, port, signal } = workerData;
let connection;
let connectionError;

async function openConnection() {
  const { createConnection, escapeId } = require('mysql2/promise');
  const options = {
    host: config.host, port: config.port, user: config.user, password: config.password,
    charset: 'utf8mb4_bin', supportBigNumbers: true, decimalNumbers: true,
    connectTimeout: 5000, maxPreparedStatements: 128,
    ...(config.ssl ? { ssl: { rejectUnauthorized: true, verifyIdentity: true,
      ...(config.caPath ? { ca: fs.readFileSync(config.caPath) } : {}) } } : {}),
  };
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
  connection.on('error', (error) => { connectionError = error; });
  await connection.query('SET SESSION innodb_lock_wait_timeout = 5');
  await connection.query('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
  if (readOnly) await connection.query('SET SESSION TRANSACTION READ ONLY');
}

port.on('message', async ({ operation, sql, params }) => {
  let response;
  try {
    if (operation === 'open') {
      await openConnection();
    } else if (operation === 'close') {
      if (!connectionError) await connection.end();
    } else {
      if (connectionError) throw Object.assign(new Error('Connection lost.'), { code: 'PROTOCOL_CONNECTION_LOST' });
      const [rows] = await connection[operation](sql, params);
      response = { rows };
    }
  } catch (error) {
    const code = operation !== 'open' && (connectionError || error.fatal) ? 'PROTOCOL_CONNECTION_LOST' : error.code;
    response = { error: { code: code || 'DATABASE_ERROR',
      ...(error.code === 'ER_PARSE_ERROR' || error.code === 'ER_BAD_FIELD_ERROR' ? { detail: error.sqlMessage } : {}) } };
  }
  port.postMessage(response || {});
  Atomics.store(signal, 0, 1);
  Atomics.notify(signal, 0);
});
