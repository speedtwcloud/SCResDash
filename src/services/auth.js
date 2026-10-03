const crypto = require('node:crypto');
const env = require('../env');
const db = require('../db');
const { appendSetCookie, parseCookies, serializeCookie, sendJson } = require('../lib/http');

const COOKIE_NAME = 'dash_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14;

function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function hashToken(token) {
  return crypto.createHmac('sha256', env.sessionSecret).update(token).digest('hex');
}

function expiresAt() {
  return new Date(Date.now() + SESSION_TTL_MS).toISOString();
}

function setSessionCookie(res, token) {
  appendSetCookie(
    res,
    serializeCookie(COOKIE_NAME, token, {
      maxAge: Math.floor(SESSION_TTL_MS / 1000),
      secure: env.isProduction,
      sameSite: 'Lax',
    })
  );
}

function clearSessionCookie(res) {
  appendSetCookie(
    res,
    serializeCookie(COOKIE_NAME, '', {
      maxAge: 0,
      secure: env.isProduction,
      sameSite: 'Lax',
    })
  );
}

function getOrCreateSession(req, res) {
  const cookies = parseCookies(req);
  const existingToken = cookies[COOKIE_NAME];
  if (existingToken) {
    const existing = db.findSessionByTokenHash(hashToken(existingToken));
    if (existing) {
      db.touchSession(existing.id, expiresAt());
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
  db.createSession(session);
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

function getSession(req) {
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  if (!token) return null;
  const session = db.findSessionByTokenHash(hashToken(token));
  return session ? { ...session, token } : null;
}

function destroySession(req, res) {
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  if (token) db.deleteSessionByTokenHash(hashToken(token));
  clearSessionCookie(res);
}

function requireUser(req, res) {
  const session = getOrCreateSession(req, res);
  if (!session.discord_id) {
    sendJson(res, 401, { error: 'AUTH_REQUIRED' });
    return null;
  }
  const user = db.getUser(session.discord_id);
  if (!user) {
    sendJson(res, 401, { error: 'AUTH_REQUIRED' });
    return null;
  }
  return { session, user };
}

function verifyCsrf(req, res, session) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;
  const token = req.headers['x-csrf-token'];
  if (!token || token !== session.csrf_token) {
    sendJson(res, 419, { error: 'CSRF_TOKEN_INVALID' });
    return false;
  }
  return true;
}

function setOAuthState(session, state) {
  db.setSessionOAuthState(session.id, state);
}

function loginSession(session, discordId) {
  db.attachSessionUser(session.id, discordId);
}

function clearSessionUser(session) {
  db.clearSessionUser(session.id);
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
