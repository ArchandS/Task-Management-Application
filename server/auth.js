import crypto from 'node:crypto';

export const COOKIE_NAME = 'taskflow_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Hash a plaintext password with a random 16-byte salt using scrypt.
 * @param {string} password
 * @returns {string}
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

/**
 * Verify a plaintext password against a stored scrypt hash in constant time.
 * @param {string} password
 * @param {string} storedHash
 * @returns {boolean}
 */
export function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, keyHex] = parts;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

/**
 * Sign a session ID with HMAC-SHA256.
 * @param {string} sessionId
 * @param {string} secret
 * @returns {string}
 */
function signSessionId(sessionId, secret) {
  return crypto.createHmac('sha256', secret).update(sessionId).digest('base64url');
}

/**
 * Create a new database-backed session and return the signed cookie token.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {string} secret
 * @param {string} userId
 * @returns {{ sessionId: string, token: string, expiresAt: string }}
 */
export function createSession(db, secret, userId) {
  const sessionId = crypto.randomUUID();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();

  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now.toISOString());
  db.prepare(`
    INSERT INTO sessions (id, user_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).run(sessionId, userId, expiresAt, now.toISOString());

  const sig = signSessionId(sessionId, secret);
  return {
    sessionId,
    token: `${sessionId}.${sig}`,
    expiresAt,
  };
}

/**
 * Parse Cookie header into key-value map.
 * @param {string | undefined} cookieHeader
 * @returns {Record<string, string>}
 */
export function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

/**
 * Verify a signed session token against HMAC and active database sessions.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {string} secret
 * @param {string | undefined} token
 * @returns {{ user: { id: string, name: string, email: string, role: string, created_at: string }, sessionId: string } | null}
 */
export function verifySessionToken(db, secret, token) {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx === -1) return null;

  const sessionId = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!sessionId || !providedSig) return null;

  const expectedSig = signSessionId(sessionId, secret);
  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  const row = db.prepare(`
    SELECT
      s.id AS session_id,
      s.expires_at AS expires_at,
      u.id AS user_id,
      u.name AS name,
      u.email AS email,
      u.role AS role,
      u.created_at AS created_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.id = ?
  `).get(sessionId);

  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
    return null;
  }

  return {
    sessionId: row.session_id,
    user: {
      id: row.user_id,
      name: row.name,
      email: row.email,
      role: row.role,
      created_at: row.created_at,
    },
  };
}

/**
 * Revoke a session by ID.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {string} sessionId
 */
export function deleteSession(db, sessionId) {
  db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
}

/**
 * Format Set-Cookie header for session authentication.
 * @param {import('express').Request} req
 * @param {string} token
 * @returns {string}
 */
export function formatSessionCookie(req, token) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttps) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

/**
 * Format Set-Cookie header to clear the session cookie.
 * @param {import('express').Request} req
 * @returns {string}
 */
export function formatClearSessionCookie(req) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isHttps) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

/**
 * Express middleware that attaches req.user when a valid session cookie is present.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {string} secret
 */
export function attachAuthUser(db, secret) {
  return (req, _res, next) => {
    const cookies = parseCookies(req.headers.cookie);
    const verified = verifySessionToken(db, secret, cookies[COOKIE_NAME]);
    if (verified) {
      req.user = verified.user;
      req.sessionId = verified.sessionId;
    } else {
      req.user = null;
      req.sessionId = null;
    }
    next();
  };
}

/**
 * Express middleware requiring an authenticated user.
 */
export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  next();
}
