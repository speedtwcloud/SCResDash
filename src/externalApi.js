const crypto = require('node:crypto');
const env = require('./env');
const db = require('./db');
const store = require('./apiStore');
const keys = require('./services/apiKeys');
const { accountState } = require('./services/loginRules');
const loginSettings = require('./services/loginSettings');
const { readBody, sendJson } = require('./lib/http');

const fail = keys.fail;
const routes = [
  { method: 'GET', path: '/status', scope: 'status:read', pattern: /^\/status$/, action: () => ({
    ok: true, service: 'speedcloud-dash', version: 'v1', time: new Date().toISOString(), uptime: Math.floor(process.uptime()),
  }) },
  { method: 'GET', path: '/auth/verify', scope: null, pattern: /^\/auth\/verify$/, action: async ({ key }) => ({ key: await keys.publicKey(key) }) },
  { method: 'GET', path: '/openapi.json', scope: null, pattern: /^\/openapi\.json$/, action: () => ({
    ...require('./openapi.json'), servers: [{ url: `${env.appUrl}/api/v1` }],
  }) },
  { method: 'GET', path: '/users/{discord_id}', scope: 'users:read', pattern: /^\/users\/([^/]+)$/,
    action: async ({ match }) => ({ user: await serializeUser(await requireUser(match[1])) }) },
  { method: 'GET', path: '/users/{discord_id}/resources', scope: 'resources:read', pattern: /^\/users\/([^/]+)\/resources$/,
    action: async ({ match }) => ({ resources: await db.getResourceUsage((await requireUser(match[1])).discord_id) }) },
  { method: 'GET', path: '/users/{discord_id}/servers', scope: 'servers:read', pattern: /^\/users\/([^/]+)\/servers$/,
    action: async ({ match }) => ({ servers: (await db.listServersForUser((await requireUser(match[1])).discord_id)).map((server) => ({
      id: server.id, identifier: server.identifier, name: server.name, status: server.status,
      suspended: server.suspended === 1, cpu: server.cpu, ram: server.ram, disk: server.disk,
      databases: server.databases, backup: server.backup, additional_port: server.additional_port,
      created_at: server.created_at, updated_at: server.updated_at,
    })) }) },
  { method: 'GET', path: '/catalog', scope: 'catalog:read', pattern: /^\/catalog$/, action: async () => ({
    nodes: (await db.listNodes()).map((node) => ({ id: node.ptero_node_id, name: node.display_name || node.name, location: node.location })),
    eggs: (await db.listEggs()).map((egg) => ({ id: egg.egg_id, name: egg.egg_name, description: egg.egg_description })),
    prices: await db.getResourcePrices(),
  }) },
  { method: 'POST', path: '/users/{discord_id}/coins', scope: 'coins:write', pattern: /^\/users\/([^/]+)\/coins$/,
    action: async ({ match, body, key }) => {
      fields(body, ['amount', 'reason']);
      const user = await requireUser(match[1]);
      if (!Number.isSafeInteger(body.amount) || body.amount === 0) fail('COIN_AMOUNT_REQUIRED');
      if (Math.abs(body.amount) > env.api.maxCoinAdjustment) fail('COIN_AMOUNT_TOO_LARGE');
      const reason = text(body.reason, 'INVALID_REASON', 180, 'Dash API');
      const updated = await db.adjustUserCoins(user.discord_id, body.amount, `${key.id}: ${reason}`);
      return { discord_id: updated.discord_id, coin: updated.coin, adjustment: { amount: body.amount, reason } };
    } },
  { method: 'POST', path: '/redeem-codes', scope: 'redeem-codes:write', pattern: /^\/redeem-codes$/, status: 201,
    action: async ({ body, key }) => {
      const payload = redeemCode(body);
      let code;
      try { code = await db.createRedeemCode(payload); }
      catch (error) { if (error.statusCode === 409) fail('REDEEM_CODE_EXISTS', 409); throw error; }
      await db.logUserAction(key.created_by, 'api_code_create', `API 建立兌換碼 ${code.code}`);
      return { code };
    } },
  { method: 'POST', path: '/logs', scope: 'logs:write', pattern: /^\/logs$/, status: 201,
    action: async ({ body, key }) => {
      fields(body, ['discord_id', 'type', 'detail']);
      const user = await requireUser(body.discord_id);
      if (typeof body.type !== 'string' || !/^[a-z0-9_-]{1,48}$/.test(body.type)) fail('INVALID_EVENT_TYPE');
      const detail = text(body.detail, 'LOG_DETAIL_REQUIRED', 500);
      await db.logUserAction(user.discord_id, 'api_event', `API 紀錄 ${body.type}: [${key.id}] ${detail}`);
      return { logged: true };
    } },
];

function fields(body, allowed) {
  if (Object.keys(body).some((field) => !allowed.includes(field))) fail('UNKNOWN_FIELD');
}

function text(value, error, limit, fallback) {
  if (value === undefined && fallback !== undefined) return fallback;
  if (typeof value !== 'string' || !value.trim() || value.trim().length > limit) fail(error);
  return value.trim();
}

async function requireUser(id) {
  if (typeof id !== 'string' || !/^\d{16,22}$/.test(id)) fail('INVALID_DISCORD_ID');
  const user = await db.getUser(id);
  if (!user) fail('USER_NOT_FOUND', 404);
  return user;
}

async function serializeUser(user) {
  const banned = db.isBanActive(user);
  return {
    discord_id: user.discord_id, discord_name: user.discord_name, avatar_url: user.avatar_url, coin: user.coin,
    status: { key: accountState(user, banned).key },
    flags: { in_dc_server: user.in_dc_server === 1, agree_terms: user.agree_terms === 1, banned },
    // Flags are recorded as true without a check when the site does not require them.
    requirements: await loginSettings.requirements(),
    created_at: user.created_at, updated_at: user.updated_at,
  };
}

function optionalDate(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value))) fail('INVALID_DATE');
  return new Date(value).toISOString();
}

function redeemCode(body) {
  fields(body, ['code', 'type', 'max_uses', 'valid_from', 'valid_until', 'rewards']);
  const code = body.code === undefined || body.code === '' ? `SC-${crypto.randomBytes(8).toString('hex').toUpperCase()}`
    : text(body.code, 'INVALID_REDEEM_CODE', 64).toUpperCase();
  if (!/^[A-Z0-9_-]{4,64}$/.test(code)) fail('INVALID_REDEEM_CODE');
  const type = body.type ?? 'single';
  if (!['single', 'reusable'].includes(type)) fail('INVALID_REDEEM_TYPE');
  const uses = body.max_uses ?? 1;
  if (!Number.isSafeInteger(uses) || uses < 0 || uses > 1000000000) fail('INVALID_MAX_USES');
  const from = optionalDate(body.valid_from);
  const until = optionalDate(body.valid_until);
  if (from && until && from > until) fail('INVALID_DATE_RANGE');
  const rewards = body.rewards ?? {};
  if (typeof rewards !== 'object' || Array.isArray(rewards)) fail('INVALID_REWARDS');
  const resources = ['coin', 'cpu', 'ram', 'disk', 'databases', 'backup', 'port', 'server'];
  fields(rewards, resources);
  const payload = { code, type, max_uses: uses, valid_from: from, valid_until: until };
  for (const resource of resources) {
    const value = rewards[resource] ?? 0;
    if (!Number.isSafeInteger(value) || value < 0 || value > 1000000000) fail('INVALID_REWARDS');
    payload[`prize_${resource}`] = value;
  }
  return payload;
}

function stableJson(value, depth = 0) {
  if (depth > 16) fail('INVALID_JSON');
  if (Array.isArray(value)) return `[${value.map((item) => stableJson(item, depth + 1)).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableJson(value[key], depth + 1)}`).join(',')}}`;
  return JSON.stringify(value);
}

async function jsonBody(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) fail('JSON_CONTENT_TYPE_REQUIRED', 415);
  if (req.headers['content-encoding'] && req.headers['content-encoding'] !== 'identity') fail('CONTENT_ENCODING_UNSUPPORTED', 415);
  const raw = await readBody(req, 64 * 1024);
  let body;
  try { body = JSON.parse(raw); } catch { fail('INVALID_JSON'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail('JSON_OBJECT_REQUIRED');
  return body;
}

function cors(req, res) {
  res.setHeader('Vary', 'Origin');
  const origin = req.headers.origin;
  if (origin && origin !== new URL(env.appUrl).origin && !env.api.corsOrigins.includes(origin)) fail('ORIGIN_NOT_ALLOWED', 403);
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Expose-Headers', 'X-Request-Id, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, Retry-After, Idempotency-Replayed');
  }
  if (req.method !== 'OPTIONS') return false;
  if (!origin || !['GET', 'POST'].includes(req.headers['access-control-request-method'])) fail('CORS_PREFLIGHT_INVALID');
  const requested = String(req.headers['access-control-request-headers'] || '').toLowerCase().split(',').map((header) => header.trim()).filter(Boolean);
  if (requested.some((header) => !['authorization', 'x-api-key', 'content-type', 'idempotency-key'].includes(header))) fail('CORS_HEADERS_NOT_ALLOWED', 403);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, X-API-Key, Content-Type, Idempotency-Key');
  res.setHeader('Access-Control-Max-Age', '600');
  res.writeHead(204);
  res.end();
  return true;
}

// Only failed authentications use the socket-address bucket. Forwarded headers
// are deliberately not trusted; deployments can also limit at the reverse proxy.
const failures = new Map();
function failureBucket(ip) {
  const now = Date.now();
  for (const [address, bucket] of failures) if (bucket.until <= now) failures.delete(address);
  if (!failures.has(ip)) {
    if (failures.size >= 10000) fail('API_RATE_LIMITED', 429);
    failures.set(ip, { count: 0, until: now + 60000 });
  }
  return failures.get(ip);
}

let nextPrune = 0;
async function handleExternalApi(req, res, url) {
  const requestId = crypto.randomUUID();
  res.setHeader('X-Request-Id', requestId);
  res.setHeader('Cache-Control', 'no-store');
  const ip = String(req.socket.remoteAddress || 'unknown');
  const pathname = url.pathname.slice('/api/v1'.length);
  const candidates = routes.filter((route) => route.pattern.test(pathname));
  const route = candidates.find((candidate) => candidate.method === req.method);
  const endpoint = candidates[0]?.path || '/*';
  let key;
  const record = async (status) => await store.audit({ requestId, keyId: key?.id, method: req.method, endpoint: `/api/v1${endpoint}`, status, ip });
  // OpenAPI only permits its defined root fields and x-* extensions. Keep its
  // correlation ID in the response header so the downloaded document is valid.
  const respond = (status, body) => sendJson(res, status,
    endpoint === '/openapi.json' && status === 200 ? body : { ...body, request_id: requestId });
  try {
    if (!env.api.enabled) fail('API_DISABLED', 503);
    if (cors(req, res)) return true;
    if (Date.now() >= nextPrune) { await store.prune(); nextPrune = Date.now() + 3600000; }
    for (const name of url.searchParams.keys()) {
      if (/token|key|authorization|secret/i.test(name)) fail('API_CREDENTIALS_IN_URL');
    }
    try { key = await keys.authenticate(req); }
    catch (error) {
      if (error.statusCode === 401) {
        const bucket = failureBucket(ip);
        bucket.count += 1;
        if (bucket.count > 60) {
          res.setHeader('Retry-After', Math.max(1, Math.ceil((bucket.until - Date.now()) / 1000)));
          fail('API_RATE_LIMITED', 429);
        }
      }
      throw error;
    }
    const usage = await store.useKey(key, ip);
    res.setHeader('X-RateLimit-Limit', usage.limit);
    res.setHeader('X-RateLimit-Remaining', usage.remaining);
    res.setHeader('X-RateLimit-Reset', usage.reset);
    if (!usage.allowed) {
      res.setHeader('Retry-After', Math.max(1, usage.reset - Math.floor(Date.now() / 1000)));
      fail('API_RATE_LIMITED', 429);
    }
    if (!route) {
      if (candidates.length) { res.setHeader('Allow', [...new Set(candidates.map((candidate) => candidate.method)), 'OPTIONS'].join(', ')); fail('METHOD_NOT_ALLOWED', 405); }
      fail('API_ENDPOINT_NOT_FOUND', 404);
    }
    if (url.search) fail('UNKNOWN_QUERY_PARAMETER');
    if (route.scope && !key.scopes.includes(route.scope)) fail('API_SCOPE_REQUIRED', 403);
    const match = pathname.match(route.pattern);
    if (req.method === 'GET') {
      const body = await route.action({ key, match });
      await record(200);
      respond(200, body);
      return true;
    }
    const requestKey = req.headers['idempotency-key'];
    if (typeof requestKey !== 'string' || !/^[A-Za-z0-9._:-]{8,128}$/.test(requestKey)) fail('IDEMPOTENCY_KEY_REQUIRED');
    const body = await jsonBody(req);
    // Recheck after reading the body: a key can expire, be revoked, or have its
    // owner's privileges removed while a slow client is uploading a request.
    key = await keys.authenticate(req);
    const fingerprint = crypto.createHash('sha256').update(`${req.method}\n${url.pathname}\n${stableJson(body)}`).digest('hex');
    const result = await store.transaction(async () => {
      const previous = await store.receipt(key.id, requestKey);
      if (previous) {
        if (previous.fingerprint !== fingerprint) fail('IDEMPOTENCY_CONFLICT', 409);
        await record(previous.status);
        return { status: previous.status, body: JSON.parse(previous.response), replayed: true };
      }
      const result = { status: route.status || 200, body: await route.action({ key, match, body }) };
      await store.saveReceipt(key.id, requestKey, fingerprint, result);
      await record(result.status);
      return result;
    });
    if (result.replayed) res.setHeader('Idempotency-Replayed', 'true');
    respond(result.status, result.body);
  } catch (error) {
    const status = error.statusCode || 500;
    const code = status >= 500 ? status === 503 ? 'API_DISABLED' : 'INTERNAL_ERROR'
      : status === 413 ? 'PAYLOAD_TOO_LARGE' : /^[A-Z][A-Z0-9_]+$/.test(error.message) ? error.message : 'INVALID_REQUEST';
    if (status === 401) res.setHeader('WWW-Authenticate', 'Bearer realm="Dash API"');
    if (status === 429 && !res.hasHeader('Retry-After')) res.setHeader('Retry-After', '60');
    // Do not persist unauthenticated traffic or arbitrary URLs/credentials.
    // Authenticated calls are attributed to the key and the route template.
    if (key) { try { await record(status); } catch { console.error(`API audit failed: ${requestId}`); } }
    if (status >= 500 && status !== 503) console.error(`API request failed: ${requestId}`);
    respond(status, { error: code, ...(code === 'API_SCOPE_REQUIRED' ? { required_scope: route.scope } : {}) });
  }
  return true;
}

function settings() {
  return {
    enabled: env.api.enabled, base_url: `${env.appUrl}/api/v1`,
    default_rate_limit: env.api.defaultRateLimit, max_coin_adjustment: env.api.maxCoinAdjustment,
    cors_origins: env.api.corsOrigins, scopes: keys.SCOPES,
    endpoints: routes.map(({ method, path, scope }) => ({ method, path: `/api/v1${path}`, scope })),
  };
}

module.exports = { handleExternalApi, settings };
