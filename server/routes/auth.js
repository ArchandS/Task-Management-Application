import express from 'express';
import crypto from 'node:crypto';
import {
  createSession,
  deleteSession,
  formatClearSessionCookie,
  formatSessionCookie,
  hashPassword,
  requireAuth,
  verifyPassword,
} from '../auth.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_RE = /^(?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[\W_]).{8,}$/;

/**
 * Create authentication routes (/api/auth/*).
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {string} secret
 */
export function createAuthRouter(db, secret) {
  const router = express.Router();

  router.post('/register', (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (name.length < 2 || name.length > 80) {
      return res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
    }
    if (!EMAIL_RE.test(email) || email.length > 160) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (!PASSWORD_RE.test(password)) {
      return res.status(400).json({
        error: 'Password must be at least 8 characters and include uppercase, lowercase, number, and symbol.',
      });
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);

    db.prepare(`
      INSERT INTO users (id, name, email, password_hash, role, created_at)
      VALUES (?, ?, ?, ?, 'member', ?)
    `).run(id, name, email, passwordHash, now);

    const user = { id, name, email, role: 'member', created_at: now };
    const session = createSession(db, secret, id);
    res.setHeader('Set-Cookie', formatSessionCookie(req, session.token));
    return res.status(201).json({ user });
  });

  router.post('/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!EMAIL_RE.test(email) || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const row = db
      .prepare('SELECT id, name, email, password_hash, role, created_at FROM users WHERE email = ?')
      .get(email);

    if (!row || !verifyPassword(password, row.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const session = createSession(db, secret, row.id);
    res.setHeader('Set-Cookie', formatSessionCookie(req, session.token));
    return res.json({
      user: {
        id: row.id,
        name: row.name,
        email: row.email,
        role: row.role,
        created_at: row.created_at,
      },
    });
  });

  router.post('/logout', (req, res) => {
    if (req.sessionId) {
      deleteSession(db, req.sessionId);
    }
    res.setHeader('Set-Cookie', formatClearSessionCookie(req));
    return res.json({ ok: true });
  });

  router.get('/me', requireAuth, (req, res) => {
    return res.json({ user: req.user });
  });

  return router;
}
