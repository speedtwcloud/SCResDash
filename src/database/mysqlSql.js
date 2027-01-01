// Dash keeps one schema and translates the few DDL forms that differ in MySQL.
const keyTypes = {
  discord_id: 32, created_by: 32, key_id: 64, request_key: 128,
  token_hash: 64, redeem_code: 680, code: 680, resource: 64,
};

function quoteIdentifiers(sql) {
  return sql.replace(/'(?:''|[^'])*'|`(?:``|[^`])*`|\bdatabases\b/gi,
    (token) => token.toLowerCase() === 'databases' ? `\`${token}\`` : token);
}

function columnDefinition(column, definition) {
  let result = definition.replace(/\bINTEGER\b/g, 'BIGINT').replace(/\bAUTOINCREMENT\b/g, 'AUTO_INCREMENT');
  if (!result.startsWith('TEXT')) return result;
  const keyLength = keyTypes[column] ?? (result.includes('PRIMARY KEY') ? (column === 'id' ? 64 : 191) : 0);
  if (keyLength) return result.replace(/^TEXT/, `VARCHAR(${keyLength})`);
  if (column.endsWith('_at')) {
    return result.replace(/^TEXT/, 'VARCHAR(35)').replace('DEFAULT CURRENT_TIMESTAMP',
      "DEFAULT (CONCAT(LEFT(DATE_FORMAT(UTC_TIMESTAMP(3), '%Y-%m-%dT%H:%i:%s.%f'), 23), 'Z'))");
  }
  return result.replace(/^TEXT/, 'LONGTEXT').replace(/DEFAULT ('(?:''|[^'])*')/g, 'DEFAULT ($1)');
}

function mysqlSchema(sql) {
  const indexes = new Map();
  const statements = sql.split(';').map((item) => item.trim()).filter(Boolean);
  for (const statement of statements) {
    const index = statement.match(/^CREATE INDEX IF NOT EXISTS (\w+) ON (\w+)\((\w+)\)$/);
    if (index) indexes.set(index[2], `INDEX ${index[1]} (${index[3]})`);
  }
  return statements.filter((statement) => !statement.startsWith('CREATE INDEX')).map((statement) => {
    const table = statement.match(/^(CREATE TABLE IF NOT EXISTS (\w+) \()\s*([\s\S]*?)\s*\)$/);
    if (!table) throw new Error('Unsupported Dash schema statement.');
    const constraints = [];
    const columns = table[3].split('\n').map((line) => {
      const declaration = line.trim().replace(/,$/, '');
      const match = declaration.match(/^(\w+) (TEXT|INTEGER)\b(.*)$/);
      if (!match) return declaration;
      const [, name, type, modifiers] = match;
      const foreignKey = modifiers.match(/ REFERENCES (\w+\(\w+\) ON DELETE (?:CASCADE|SET NULL))$/);
      if (foreignKey) constraints.push(`FOREIGN KEY (${name}) REFERENCES ${foreignKey[1]}`);
      return `${name} ${columnDefinition(name, type + modifiers.replace(foreignKey?.[0] || /$^/, ''))}`;
    });
    if (indexes.has(table[2])) constraints.push(indexes.get(table[2]));
    return `${table[1]}\n  ${[...columns, ...constraints].join(',\n  ')}\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin`;
  });
}

// MySQL 8.0.19 names the new row and deprecates VALUES(). MariaDB only has VALUES().
function mysqlQuery(sql, mariadb = false) {
  return quoteIdentifiers(sql
    .replace(/INSERT OR IGNORE INTO/g, 'INSERT IGNORE INTO')
    .replace(/INSERT OR REPLACE INTO/g, 'REPLACE INTO')
    .replace(/\s+ON CONFLICT\(\w+\) DO UPDATE SET/g, `${mariadb ? '' : ' AS incoming'} ON DUPLICATE KEY UPDATE`)
    .replace(/\bexcluded\.(\w+)/g, mariadb ? 'VALUES($1)' : 'incoming.$1')
    .replace('discord_name = ? COLLATE NOCASE', 'LOWER(discord_name) = LOWER(?)'));
}

module.exports = { columnDefinition, mysqlSchema, mysqlQuery };
