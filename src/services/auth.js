const crypto = require('node:crypto');
const env = require('../env');
const db = require('../db');
const { appendSetCookie, parseCookies, serializeCookie, sendJson } = require('../lib/http');

const COOKIE_NAME = 'dash_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14;
// An active session is extended (and its cookie renewed) at most once per interval,
// so ordinary requests do not each write to the database.
const SESSION_TOUCH_INTERVAL_MS = 1000 * 60 * 60;
const SESSION_PRUNE_INTERVAL_MS = 1000 * 60 * 60;
let nextSessionPruneAt = 0;

function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function hashToken(token) {
  return crypto.createHmac('sha256', env.sessionSecret).update(token).digest('hex');
}

function expiresAt() {
  return new Date(Date.now() + SESSION_TTL_MS).toISOString();
}

// One response carries at most one session cookie: a later write (login after a touch) replaces the earlier one.
function writeSessionCookie(res, token, maxAge) {
  const current = res.getHeader('Set-Cookie');
  const others = (Array.isArray(current) ? current : current ? [String(current)] : [])
    .filter((cookie) => !cookie.startsWith(`${COOKIE_NAME}=`));
  if (others.length) res.setHeader('Set-Cookie', others);
  else res.removeHeader('Set-Cookie');
  appendSetCookie(
    res,
    serializeCookie(COOKIE_NAME, token, {
      maxAge,
      secure: env.isProduction,
      sameSite: 'Lax',
    })
  );
}

function setSessionCookie(res, token) {
  writeSessionCookie(res, token, Math.floor(SESSION_TTL_MS / 1000));
}

function clearSessionCookie(res) {
  writeSessionCookie(res, '', 0);
}

async function pruneExpiredSessions(now = Date.now()) {
  if (now < nextSessionPruneAt) return;
  nextSessionPruneAt = now + SESSION_PRUNE_INTERVAL_MS;
  try {
    await db.pruneExpiredSessions(new Date(now).toISOString());
  } catch (error) {
    console.warn('[Dash] WARNING: Could not remove expired sessions:', error.message);
  }
}

async function getOrCreateSession(req, res) {
  await pruneExpiredSessions();
  const cookies = parseCookies(req);
  const existingToken = cookies[COOKIE_NAME];
  if (existingToken) {
    const existing = await db.findSessionByTokenHash(hashToken(existingToken));
    if (existing) {
      const remaining = Date.parse(existing.expires_at) - Date.now();
      if (!(remaining > SESSION_TTL_MS - SESSION_TOUCH_INTERVAL_MS)) {
        const nextExpiry = expiresAt();
        await db.touchSession(existing.id, nextExpiry);
        setSessionCookie(res, existingToken);
        return { ...existing, expires_at: nextExpiry, token: existingToken };
      }
      return { ...existing, token: existingToken };
    }
  }

  const token = randomToken();
  const session = {
    id: randomToken(18),
    tokenHash: hashToken(token),
    csrfToken: randomToken(24),
    expiresAt: expiresAt(),
  };
  await db.createSession(session);
  setSessionCookie(res, token);
  return {
    id: session.id,
    token,
    token_hash: session.tokenHash,
    csrf_token: session.csrfToken,
    discord_id: null,
    oauth_state: '',
    expires_at: session.expiresAt,
  };
}

async function getSession(req) {
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  if (!token) return null;
  const session = await db.findSessionByTokenHash(hashToken(token));
  return session ? { ...session, token } : null;
}

async function destroySession(req, res) {
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  if (token) await db.deleteSessionByTokenHash(hashToken(token));
  clearSessionCookie(res);
}

async function requireUser(req, res) {
  const session = await getOrCreateSession(req, res);
  if (!session.discord_id) {
    sendJson(res, 401, { error: 'AUTH_REQUIRED' });
    return null;
  }
  const user = await db.getUser(session.discord_id);
  if (!user) {
    sendJson(res, 401, { error: 'AUTH_REQUIRED' });
    return null;
  }
  return { session, user };
}

function verifyCsrf(req, res, session) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;
  if (!sameSecret(req.headers['x-csrf-token'], session.csrf_token)) {
    sendJson(res, 419, { error: 'CSRF_TOKEN_INVALID' });
    return false;
  }
  return true;
}

function sameSecret(received, expected) {
  if (typeof received !== 'string' || typeof expected !== 'string' || !received || !expected) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function setOAuthState(session, state) {
  await db.setSessionOAuthState(session.id, state);
}

// Signing in issues a new session token and CSRF secret, so a token planted or
// observed before login cannot be used for the signed-in account.
async function loginSession(session, discordId, res) {
  const token = randomToken();
  const values = { tokenHash: hashToken(token), csrfToken: randomToken(24), discordId, expiresAt: expiresAt() };
  await db.rotateSession(session.id, values);
  setSessionCookie(res, token);
  Object.assign(session, {
    token,
    token_hash: values.tokenHash,
    csrf_token: values.csrfToken,
    discord_id: discordId,
    oauth_state: '',
    expires_at: values.expiresAt,
  });
}

async function clearSessionUser(session) {
  await db.clearSessionUser(session.id);
}

module.exports = {
  COOKIE_NAME,
  clearSessionUser,
  destroySession,
  getOrCreateSession,
  getSession,
  loginSession,
  randomToken,
  requireUser,
  setOAuthState,
  verifyCsrf,
};
