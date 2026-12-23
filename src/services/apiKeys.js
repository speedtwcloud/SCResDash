const crypto = require('node:crypto');
const db = require('../db');
const store = require('../apiStore');
const env = require('../env');

const SCOPES = Object.freeze([
  'status:read', 'users:read', 'resources:read', 'servers:read', 'catalog:read',
  'coins:write', 'redeem-codes:write', 'logs:write',
]);

function fail(code, statusCode = 400) {
  throw Object.assign(new Error(code), { statusCode });
}

async function ownerIsActive(id) {
  const user = id && await db.getUser(id);
  return Boolean(user && user.admin === 1 && !db.isBanActive(user));
}

async function publicKey(key) {
  return {
    id: key.id, name: key.name, prefix: `dash_live_${key.id}`, scopes: key.scopes,
    created_by: key.created_by, created_at: key.created_at, expires_at: key.expires_at,
    revoked_at: key.revoked_at, last_used_at: key.last_used_at, last_used_ip: key.last_used_ip,
    rate_limit: key.rate_limit,
    status: key.revoked_at ? 'revoked' : key.expires_at && Date.parse(key.expires_at) <= Date.now()
      ? 'expired' : !await ownerIsActive(key.created_by) ? 'inactive' : 'active',
  };
}

async function createKey(body, ownerId) {
  if (!await ownerIsActive(ownerId)) fail('ADMIN_REQUIRED', 403);
  if (!body || Array.isArray(body) || typeof body !== 'object') fail('INVALID_API_KEY');
  if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 80) fail('INVALID_API_KEY_NAME');
  if (!Array.isArray(body.scopes) || !body.scopes.length || body.scopes.some((scope) => !SCOPES.includes(scope))) fail('INVALID_API_KEY_SCOPES');
  const rate = body.rate_limit ?? env.api.defaultRateLimit;
  if (!Number.isInteger(rate) || rate < 1 || rate > 6000) fail('INVALID_API_KEY_RATE_LIMIT');
  let expiry = body.expires_at === undefined ? new Date(Date.now() + 90 * 86400000).toISOString() : body.expires_at;
  if (expiry !== null) {
    if (typeof expiry !== 'string' || !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(expiry)
      || !Number.isFinite(Date.parse(expiry)) || Date.parse(expiry) <= Date.now()) fail('INVALID_API_KEY_EXPIRY');
    expiry = new Date(expiry).toISOString();
  }
  const id = crypto.randomBytes(8).toString('hex');
  const token = `dash_live_${id}_${crypto.randomBytes(32).toString('base64url')}`;
  return await store.transaction(async () => {
    const key = await store.insertKey({ id, name: body.name.trim(), token_hash: hash(token),
      scopes: [...new Set(body.scopes)], created_by: ownerId, created_at: new Date().toISOString(),
      expires_at: expiry, rate_limit: rate });
    await db.logUserAction(ownerId, 'api_key_create', `建立 API key ${key.id} (${key.name})`);
    return { key: await publicKey(key), token };
  });
}

async function revokeKey(id, actorId) {
  if (!await ownerIsActive(actorId)) fail('ADMIN_REQUIRED', 403);
  if (!await store.getKey(id)) fail('API_KEY_NOT_FOUND', 404);
  return await store.transaction(async () => {
    const key = await store.revokeKey(id);
    await db.logUserAction(actorId, 'api_key_revoke', `撤銷 API key ${key.id} (${key.name})`);
    return await publicKey(key);
  });
}

async function rotateKey(id, actorId) {
  if (!await ownerIsActive(actorId)) fail('ADMIN_REQUIRED', 403);
  const current = await store.getKey(id);
  if (!current) fail('API_KEY_NOT_FOUND', 404);
  if ((await publicKey(current)).status !== 'active') fail('API_KEY_NOT_ACTIVE', 409);
  return await store.transaction(async () => {
    const result = await createKey(current, actorId);
    await revokeKey(id, actorId);
    return result;
  });
}

function hash(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function authenticate(req) {
  const auth = req.headers.authorization;
  const headerKey = req.headers['x-api-key'];
  // Never accept credentials in URLs, cookies or request bodies, or choose
  // between conflicting credentials supplied by proxies/clients.
  const headers = req.rawHeaders || [];
  for (const name of ['authorization', 'x-api-key']) {
    if (headers.filter((value, index) => index % 2 === 0 && value.toLowerCase() === name).length > 1) fail('API_KEY_INVALID', 401);
  }
  if (auth !== undefined && headerKey !== undefined) fail('API_KEY_INVALID', 401);
  let token;
  if (auth !== undefined) {
    const match = typeof auth === 'string' && auth.match(/^Bearer (\S+)$/i);
    if (!match) fail('API_KEY_INVALID', 401);
    token = match[1];
  } else {
    token = headerKey;
  }
  if (!token) fail('API_KEY_REQUIRED', 401);
  if (typeof token !== 'string' || !/^dash_live_[a-f0-9]{16}_[A-Za-z0-9_-]{43}$/.test(token)) fail('API_KEY_INVALID', 401);
  const key = await store.getKey(token.slice(10, 26));
  const expected = Buffer.from(key?.token_hash || '0'.repeat(64), 'hex');
  if (!crypto.timingSafeEqual(Buffer.from(hash(token), 'hex'), expected) || !key || (await publicKey(key)).status !== 'active') fail('API_KEY_INVALID', 401);
  return key;
}

module.exports = { SCOPES, publicKey, createKey, revokeKey, rotateKey, authenticate, fail };
