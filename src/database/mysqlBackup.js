const fs = require('node:fs');
const { tableNames } = require('./index');

const dashTables = [
  'panel_binding', 'app_migration', 'config', 'users', 'panel_credentials', 'redeem_code', 'egg', 'nodes',
  'resource_price', 'redeem_log', 'user_log', 'sessions', 'server_records', 'api_keys', 'api_rate_limits',
  'api_audit', 'api_idempotency',
];
const identifier = (value) => `\`${value.replaceAll('`', '``')}\``;

function sqlValue(value) {
  if (value === null) return 'NULL';
  if (typeof value === 'number') return String(value);
  return `CONVERT(X'${Buffer.from(String(value), 'utf8').toString('hex')}' USING utf8mb4)`;
}

// The caller holds a REPEATABLE READ transaction, so every page is from the
// same snapshot. Only Dash-owned tables are included in a shared schema.
async function writeMysqlBackup(connection, file) {
  const present = await tableNames(connection);
  const handle = fs.openSync(file, 'wx', 0o600);
  let complete = false;
  try {
    const write = (sql) => fs.writeFileSync(handle, sql);
    write('-- Restore this Dash backup into an empty MySQL database.\nSET FOREIGN_KEY_CHECKS=0;\n');
    for (const table of dashTables.filter((name) => present.has(name))) {
      const name = identifier(table);
      const definition = (await connection.prepare(`SHOW CREATE TABLE ${name}`).get())['Create Table'];
      write(`\n${definition};\n`);
      const key = (await connection.prepare(`SHOW INDEX FROM ${name} WHERE Key_name = 'PRIMARY'`).all())
        .sort((left, right) => left.Seq_in_index - right.Seq_in_index).map((index) => identifier(index.Column_name));
      if (!key.length) throw new Error(`The Dash table ${table} has no primary key.`);
      const size = 250;
      for (let offset = 0; ; offset += size) {
        const rows = await connection.prepare(`SELECT * FROM ${name} ORDER BY ${key.join(', ')} LIMIT ${size} OFFSET ${offset}`).all();
        if (!rows.length) break;
        const columns = Object.keys(rows[0]).map(identifier).join(', ');
        for (const row of rows) {
          const values = Object.values(row).map(sqlValue).join(', ');
          write(`INSERT INTO ${name} (${columns}) VALUES (${values});\n`);
        }
        if (rows.length < size) break;
      }
    }
    write('\nSET FOREIGN_KEY_CHECKS=1;\n');
    complete = true;
  } finally {
    fs.closeSync(handle);
    if (!complete) fs.rmSync(file, { force: true });
  }
}

module.exports = { writeMysqlBackup };
