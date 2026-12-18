const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const querystring = require('node:querystring');
const zlib = require('node:zlib');
const { promisify } = require('node:util');

const brotliCompress = promisify(zlib.brotliCompress);
const gzip = promisify(zlib.gzip);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

// scriptHashes allow specific inline scripts, such as the page's import map.
function contentSecurityPolicy({ scriptHashes = [] } = {}) {
  return [
    "default-src 'self'",
    ["script-src 'self'", ...scriptHashes.map((hash) => `'${hash}'`)].join(' '),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https://cdn.discordapp.com https://media.discordapp.net",
    "connect-src 'self'",
    "font-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

function securityHeaders(extra = {}) {
  return {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy': contentSecurityPolicy(),
    ...extra,
  };
}

function send(res, status, body, headers = {}) {
  const content = Buffer.isBuffer(body) ? body : Buffer.from(String(body || ''));
  res.writeHead(status, {
    ...securityHeaders(headers),
    'Content-Length': content.length,
  });
  res.end(content);
}

function sendJson(res, status, payload, headers = {}) {
  send(res, status, JSON.stringify(payload), {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
}

// An error with an HTTP statusCode was written for the client and keeps its message.
// Anything else is unexpected (a bug, a database or network failure): the client gets
// a generic code and a reference, and only the server log gets the details.
function sendError(res, error) {
  if (res.headersSent) {
    console.error(error);
    res.end();
    return;
  }
  const status = Number(error?.statusCode);
  if (!Number.isInteger(status) || status < 400 || status > 599) {
    const reference = crypto.randomBytes(6).toString('hex');
    console.error(`[Dash] Unexpected error (reference ${reference}):`, error);
    sendJson(res, 500, { error: 'INTERNAL_ERROR', reference });
    return;
  }
  if (status >= 500) console.error(error);
  sendJson(res, status, {
    error: error.message || 'INTERNAL_ERROR',
    ...(status < 500 && typeof error.field === 'string' ? { field: error.field } : {}),
    ...(error.params && typeof error.params === 'object' ? { params: error.params } : {}),
  });
}

function redirect(res, location, status = 302, headers = {}) {
  res.writeHead(status, securityHeaders({ Location: location, ...headers }));
  res.end();
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = Object.create(null);
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (!key) continue;
    // A malformed value from another site or an old client must not fail every request.
    try {
      cookies[key] = decodeURIComponent(rest.join('=') || '');
    } catch {
      continue;
    }
  }
  return cookies;
}

function appendSetCookie(res, cookie) {
  const current = res.getHeader('Set-Cookie');
  if (!current) {
    res.setHeader('Set-Cookie', cookie);
    return;
  }
  if (Array.isArray(current)) {
    res.setHeader('Set-Cookie', [...current, cookie]);
    return;
  }
  res.setHeader('Set-Cookie', [current, cookie]);
}

function serializeCookie(name, value, options = {}) {
  const pairs = [`${name}=${encodeURIComponent(value)}`];
  if (options.maxAge !== undefined) pairs.push(`Max-Age=${options.maxAge}`);
  pairs.push(`Path=${options.path || '/'}`);
  if (options.httpOnly !== false) pairs.push('HttpOnly');
  pairs.push(`SameSite=${options.sameSite || 'Lax'}`);
  if (options.secure) pairs.push('Secure');
  return pairs.join('; ');
}

function readBytes(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    let tooLarge = false;
    const chunks = [];
    req.on('data', (chunk) => {
      if (tooLarge) return;
      total += chunk.length;
      if (total > limit) {
        tooLarge = true;
        chunks.length = 0;
        reject(Object.assign(new Error('PAYLOAD_TOO_LARGE'), { statusCode: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
    req.on('aborted', () => reject(Object.assign(new Error('REQUEST_ABORTED'), { statusCode: 400 })));
  });
}

async function readBody(req, limit) {
  return (await readBytes(req, limit)).toString('utf8');
}

async function readJson(req) {
  const raw = await readBody(req);
  if (!raw.trim()) return {};
  const type = req.headers['content-type'] || '';
  if (type.includes('application/x-www-form-urlencoded')) {
    return querystring.parse(raw);
  }
  try {
    return JSON.parse(raw);
  } catch {
    const error = new Error('INVALID_JSON');
    error.statusCode = 400;
    throw error;
  }
}

// Static files are read once per version (size + mtime), hashed for ETag and URL versions,
// and compressed once per encoding. Large files are served without being kept in memory.
const COMPRESSIBLE = new Set(['.html', '.css', '.js', '.json', '.svg', '.txt']);
const MIN_COMPRESS_BYTES = 1024;
const MAX_CACHED_FILE_BYTES = 4 * 1024 * 1024;
const MAX_CACHED_FILES = 256;
const fileCache = new Map();

async function loadFile(filePath, stat) {
  const key = `${stat.size}:${stat.mtimeMs}`;
  const cached = fileCache.get(filePath);
  if (cached?.key === key) return cached;
  const body = await fs.promises.readFile(filePath);
  const hash = crypto.createHash('sha256').update(body).digest('base64url');
  const entry = { key, body, hash, etag: `W/"${hash.slice(0, 27)}"`, encoded: new Map() };
  if (body.length <= MAX_CACHED_FILE_BYTES) {
    fileCache.delete(filePath);
    fileCache.set(filePath, entry);
    if (fileCache.size > MAX_CACHED_FILES) fileCache.delete(fileCache.keys().next().value);
  }
  return entry;
}

// The content hash of a file, or '' when it cannot be read.
async function fileHash(filePath) {
  try {
    const stat = await fs.promises.stat(filePath);
    if (!stat.isFile()) return '';
    return (await loadFile(filePath, stat)).hash;
  } catch {
    return '';
  }
}

function preferredEncoding(req) {
  const accepted = new Map();
  for (const part of String(req?.headers?.['accept-encoding'] || '').split(',')) {
    const [name, ...params] = part.trim().toLowerCase().split(';');
    if (!name) continue;
    const quality = params.map((param) => param.trim()).find((param) => param.startsWith('q='));
    accepted.set(name, quality ? Number(quality.slice(2)) : 1);
  }
  if (accepted.get('br') > 0) return 'br';
  if (accepted.get('gzip') > 0) return 'gzip';
  return '';
}

function encodedBody(entry, encoding) {
  if (!entry.encoded.has(encoding)) {
    const pending = encoding === 'br'
      ? brotliCompress(entry.body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: entry.body.length } })
      : gzip(entry.body, { level: 9 });
    entry.encoded.set(encoding, pending);
    pending.catch(() => entry.encoded.delete(encoding));
  }
  return entry.encoded.get(encoding);
}

function etagMatches(req, etag) {
  const header = req?.headers?.['if-none-match'];
  if (!header) return false;
  const weak = (value) => value.trim().replace(/^W\//, '');
  return header.split(',').some((value) => value.trim() === '*' || weak(value) === weak(etag));
}

async function sendFile(req, res, filePath, { cacheControl, contentType } = {}) {
  const ext = path.extname(filePath).toLowerCase();
  const stat = await fs.promises.stat(filePath);
  const entry = await loadFile(filePath, stat);
  const compressible = COMPRESSIBLE.has(ext) && entry.body.length >= MIN_COMPRESS_BYTES;
  const headers = {
    'Content-Type': contentType || MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': cacheControl || (ext === '.html' ? 'no-store' : 'public, max-age=3600'),
    ETag: entry.etag,
    ...(compressible ? { Vary: 'Accept-Encoding' } : {}),
  };
  if (etagMatches(req, entry.etag)) {
    res.writeHead(304, securityHeaders(headers));
    res.end();
    return;
  }
  const encoding = compressible ? preferredEncoding(req) : '';
  const body = encoding ? await encodedBody(entry, encoding) : entry.body;
  send(res, 200, body, encoding ? { ...headers, 'Content-Encoding': encoding } : headers);
}

async function serveStatic(req, res, publicRoot, urlPath, { cacheControl } = {}) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    sendJson(res, 400, { error: 'Bad path.' });
    return true;
  }

  const relativePath = decoded.replace(/^\/+/, '');
  const filePath = path.resolve(publicRoot, relativePath);
  const root = path.resolve(publicRoot);
  if (filePath !== root && !filePath.startsWith(root + path.sep)) {
    sendJson(res, 403, { error: 'Forbidden.' });
    return true;
  }

  let stat;
  try {
    stat = await fs.promises.stat(filePath);
  } catch {
    return false;
  }
  if (!stat.isFile()) return false;
  await sendFile(req, res, filePath, { cacheControl: await cacheControl?.(urlPath) });
  return true;
}

module.exports = {
  appendSetCookie,
  contentSecurityPolicy,
  fileHash,
  parseCookies,
  readBody,
  readBytes,
  readJson,
  redirect,
  securityHeaders,
  send,
  sendError,
  sendFile,
  sendJson,
  serializeCookie,
  serveStatic,
};
