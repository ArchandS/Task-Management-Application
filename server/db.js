import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Initialize SQLite database schema and optional demo seed data.
 * @param {string} dbPath - File path or ':memory:' for tests.
 * @returns {DatabaseSync}
 */
export function initDatabase(dbPath = path.resolve(process.cwd(), 'data', 'taskflow.db')) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS server_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done')),
      priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
      category TEXT NOT NULL DEFAULT 'general',
      visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'team')),
      due_date TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_user_id ON tasks(user_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
    CREATE INDEX IF NOT EXISTS idx_tasks_visibility ON tasks(visibility);
  `);

  return db;
}

/**
 * Retrieve or persist the server's HMAC signing secret.
 * @param {DatabaseSync} db
 * @returns {string}
 */
export function getOrCreateSessionSecret(db) {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32) {
    return process.env.SESSION_SECRET;
  }

  const existing = db.prepare('SELECT value FROM server_config WHERE key = ?').get('session_secret');
  if (existing?.value) {
    return existing.value;
  }

  const secret = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO server_config (key, value) VALUES (?, ?)').run('session_secret', secret);
  return secret;
}

/**
 * Seed demo users and sample tasks only when the users table is empty.
 * @param {DatabaseSync} db
 * @param {(password: string) => string} hashPassword
 */
export function seedDemoDataIfEmpty(db, hashPassword) {
  const row = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (row && row.count > 0) {
    return;
  }

  const now = new Date().toISOString();
  const today = new Date();
  const addDays = (days) => {
    const d = new Date(today);
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  };

  const alexId = crypto.randomUUID();
  const mayaId = crypto.randomUUID();

  const insertUser = db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  insertUser.run(alexId, 'Alex Rivera', 'alex@taskflow.dev', hashPassword('TaskFlow!2026'), 'member', now);
  insertUser.run(mayaId, 'Maya Chen', 'maya@taskflow.dev', hashPassword('TaskFlow!2026'), 'admin', now);

  const insertTask = db.prepare(`
    INSERT INTO tasks (id, user_id, title, description, status, priority, category, visibility, due_date, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const sampleTasks = [
    [
      crypto.randomUUID(),
      alexId,
      'Review REST API authentication flow',
      'Verify scrypt password hashing, HttpOnly cookie flags, and 401/403 authorization guards across task routes.',
      'in_progress',
      'high',
      'Backend',
      'team',
      addDays(1),
      now,
      now,
    ],
    [
      crypto.randomUUID(),
      alexId,
      'Test real-time WebSocket multi-tab sync',
      'Open two browser tabs, update a task status, and confirm live synchronization without page refresh.',
      'todo',
      'urgent',
      'QA',
      'team',
      addDays(0),
      now,
      now,
    ],
    [
      crypto.randomUUID(),
      alexId,
      'Organize weekly sprint backlog',
      'Triage personal action items and mark completed deliverables.',
      'todo',
      'medium',
      'Planning',
      'private',
      addDays(3),
      now,
      now,
    ],
    [
      crypto.randomUUID(),
      alexId,
      'Audit mobile responsive breakpoints',
      'Check Kanban columns, bottom filters, and modal dialogs at 375px viewport width.',
      'done',
      'low',
      'UI/UX',
      'private',
      addDays(-1),
      now,
      now,
    ],
    [
      crypto.randomUUID(),
      mayaId,
      'Prepare Q4 release checklist',
      'Coordinate deployment notes and verify automated integration tests pass.',
      'in_progress',
      'high',
      'Release',
      'team',
      addDays(2),
      now,
      now,
    ],
    [
      crypto.randomUUID(),
      mayaId,
      'Private admin security review',
      'Only visible to Maya (and editable by owner). Used to demonstrate private vs team task isolation.',
      'todo',
      'medium',
      'Security',
      'private',
      addDays(5),
      now,
      now,
    ],
  ];

  for (const task of sampleTasks) {
    insertTask.run(...task);
  }
}
