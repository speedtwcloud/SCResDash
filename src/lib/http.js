const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const querystring = require('node:querystring');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function securityHeaders(extra = {}) {
  return {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy': [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https://cdn.discordapp.com https://media.discordapp.net",
      "connect-src 'self'",
      "font-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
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
        reject(Object.assign(new Error('Request body is too large.'), { statusCode: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
    req.on('aborted', () => reject(Object.assign(new Error('Request aborted.'), { statusCode: 400 })));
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
    const error = new Error('Invalid JSON payload.');
    error.statusCode = 400;
    throw error;
  }
}

async function sendFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const body = await fs.promises.readFile(filePath);
  send(res, 200, body, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=3600',
  });
}

async function serveStatic(req, res, publicRoot, urlPath) {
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

  try {
    const stat = await fs.promises.stat(filePath);
    if (!stat.isFile()) return false;
    await sendFile(res, filePath);
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  appendSetCookie,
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
