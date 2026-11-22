const { createSchema, assertTables } = require('./database');

// API persistence shares the dashboard connection so mutations, audit entries,
// and idempotency receipts can commit or roll back together.
let database;
let sequence = 0;

function init(connection, initialize = true) {
  database = connection;
  if (!initialize) {
    assertTables(connection, ['api_keys', 'api_rate_limits', 'api_audit', 'api_idempotency']);
    return;
  }
  createSchema(connection, `
    CREATE TABLE IF NOT EXISTS api_keys (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      scopes TEXT NOT NULL,
      created_by TEXT REFERENCES users(discord_id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT,
      revoked_at TEXT,
      last_used_at TEXT,
      last_used_ip TEXT,
      rate_limit INTEGER NOT NULL CHECK (rate_limit BETWEEN 1 AND 6000)
    );
    CREATE TABLE IF NOT EXISTS api_rate_limits (
      key_id TEXT PRIMARY KEY REFERENCES api_keys(id) ON DELETE CASCADE,
      window_start INTEGER NOT NULL,
      requests INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS api_audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id TEXT NOT NULL,
      key_id TEXT REFERENCES api_keys(id) ON DELETE SET NULL,
      method TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      status INTEGER NOT NULL,
      ip TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS api_audit_created_at ON api_audit(created_at);
    CREATE TABLE IF NOT EXISTS api_idempotency (
      key_id TEXT NOT NULL REFERENCES api_keys(id) ON DELETE CASCADE,
      request_key TEXT NOT NULL,
      fingerprint TEXT NOT NULL,
      status INTEGER NOT NULL,
      response TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      PRIMARY KEY (key_id, request_key)
    );
    CREATE INDEX IF NOT EXISTS api_idempotency_expiry ON api_idempotency(expires_at);
  `);
  prune();
}

function transaction(action) {
  const mysqlRoot = database.dialect === 'mysql' && !database.inTransaction;
  const name = `api_operation_${++sequence}`;
  database.exec(mysqlRoot ? 'BEGIN' : `SAVEPOINT ${name}`);
  try {
    const result = action();
    database.exec(mysqlRoot ? 'COMMIT' : `RELEASE SAVEPOINT ${name}`);
    return result;
  } catch (error) {
    if (mysqlRoot) database.exec('ROLLBACK');
    else if (database.dialect !== 'mysql' || database.inTransaction) {
      database.exec(`ROLLBACK TO SAVEPOINT ${name}; RELEASE SAVEPOINT ${name}`);
    }
    throw error;
  }
}

function insertKey(key) {
  database.prepare(`INSERT INTO api_keys
    (id, name, token_hash, scopes, created_by, created_at, expires_at, rate_limit)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
    key.id, key.name, key.token_hash, JSON.stringify(key.scopes), key.created_by,
    key.created_at, key.expires_at, key.rate_limit
  );
  return getKey(key.id);
}

function getKey(id) {
  const row = database.prepare('SELECT * FROM api_keys WHERE id = ?').get(id);
  return row ? { ...row, scopes: JSON.parse(row.scopes) } : null;
}

function listKeys() {
  return database.prepare('SELECT id FROM api_keys ORDER BY created_at DESC, id DESC').all().map(({ id }) => getKey(id));
}

function revokeKey(id) {
  database.prepare('UPDATE api_keys SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?').run(new Date().toISOString(), id);
  return getKey(id);
}

function incrementRateLimit(id, start) {
  if (database.dialect === 'mysql') {
    return transaction(() => {
      database.prepare(`INSERT INTO api_rate_limits (key_id, window_start, requests) VALUES (?, ?, 1) AS incoming
        ON DUPLICATE KEY UPDATE requests = IF(api_rate_limits.window_start = incoming.window_start, LEAST(api_rate_limits.requests + 1, 6001), 1),
        window_start = incoming.window_start`).run(id, start);
      return database.prepare('SELECT requests FROM api_rate_limits WHERE key_id = ?').get(id).requests;
    });
  }
  return database.prepare(`INSERT INTO api_rate_limits (key_id, window_start, requests)
    VALUES (?, ?, 1) ON CONFLICT(key_id) DO UPDATE SET
      requests = CASE WHEN window_start = excluded.window_start THEN MIN(requests + 1, 6001) ELSE 1 END,
      window_start = excluded.window_start RETURNING requests`).get(id, start).requests;
}

function useKey(key, ip) {
  const now = Date.now();
  const start = Math.floor(now / 60000) * 60000;
  const requests = incrementRateLimit(key.id, start);
  const allowed = requests <= key.rate_limit;
  if (allowed) database.prepare('UPDATE api_keys SET last_used_at = ?, last_used_ip = ? WHERE id = ?')
    .run(new Date(now).toISOString(), ip, key.id);
  return { allowed, limit: key.rate_limit, remaining: Math.max(key.rate_limit - requests, 0), reset: Math.ceil((start + 60000) / 1000) };
}

function audit({ requestId, keyId, method, endpoint, status, ip }) {
  database.prepare(`INSERT INTO api_audit (request_id, key_id, method, endpoint, status, ip, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(requestId, keyId || null, method, endpoint, status, ip, new Date().toISOString());
}

function listAudit(limit = 100) {
  return database.prepare(`SELECT a.*, k.name AS key_name FROM api_audit a LEFT JOIN api_keys k ON k.id = a.key_id
    ORDER BY a.id DESC LIMIT ?`).all(limit);
}

function receipt(keyId, requestKey) {
  return database.prepare('SELECT * FROM api_idempotency WHERE key_id = ? AND request_key = ? AND expires_at > ?')
    .get(keyId, requestKey, new Date().toISOString());
}

function saveReceipt(keyId, requestKey, fingerprint, result) {
  database.prepare(`INSERT OR REPLACE INTO api_idempotency
    (key_id, request_key, fingerprint, status, response, expires_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(keyId, requestKey, fingerprint, result.status, JSON.stringify(result.body), new Date(Date.now() + 86400000).toISOString());
}

function prune() {
  database.prepare('DELETE FROM api_idempotency WHERE expires_at <= ?').run(new Date().toISOString());
  database.prepare('DELETE FROM api_audit WHERE created_at < ?').run(new Date(Date.now() - 90 * 86400000).toISOString());
}

module.exports = { init, transaction, insertKey, getKey, listKeys, revokeKey, useKey, audit, listAudit, receipt, saveReceipt, prune };
