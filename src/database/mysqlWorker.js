const { workerData } = require('node:worker_threads');
const { mysqlConnectionOptions } = require('./mysqlOptions');

const { config, readOnly, create, port, signal } = workerData;
let connection;
let lost = false;

async function openConnection() {
  const { createConnection, escapeId } = require('mysql2/promise');
  const options = mysqlConnectionOptions(config);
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
  // 'end' comes first when the server hangs up. After a farewell packet (a shutdown or
  // wait_timeout) mysql2 closes the connection without an 'error' event.
  connection.on('error', () => { lost = true; });
  connection.on('end', () => { lost = true; });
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
      if (!lost) await connection.end();
    } else {
      if (lost) throw Object.assign(new Error('Connection lost.'), { code: 'PROTOCOL_CONNECTION_LOST', unsent: true });
      const [rows] = await connection[operation](sql, params);
      response = { rows };
    }
  } catch (error) {
    // mysql2 refuses a command with this message once it has closed the connection itself.
    const unsent = error.unsent || / closed state$/.test(error.message);
    const code = operation !== 'open' && (lost || error.fatal) ? 'PROTOCOL_CONNECTION_LOST' : error.code;
    response = { error: { code: code || 'DATABASE_ERROR', unsent,
      ...(error.code === 'ER_PARSE_ERROR' || error.code === 'ER_BAD_FIELD_ERROR' ? { detail: error.sqlMessage } : {}) } };
  }
  port.postMessage(response || {});
  Atomics.store(signal, 0, 1);
  Atomics.notify(signal, 0);
});
