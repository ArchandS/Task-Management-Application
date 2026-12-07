import express from 'express';
import crypto from 'node:crypto';
import { requireAuth } from '../auth.js';

const VALID_STATUSES = new Set(['todo', 'in_progress', 'done']);
const VALID_PRIORITIES = new Set(['low', 'medium', 'high', 'urgent']);
const VALID_VISIBILITIES = new Set(['private', 'team']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Hydrate task row with owner metadata.
 */
function selectTaskWithOwner(db, taskId) {
  return db.prepare(`
    SELECT
      t.*,
      u.name AS owner_name,
      u.email AS owner_email
    FROM tasks t
    JOIN users u ON u.id = t.user_id
    WHERE t.id = ?
  `).get(taskId);
}

/**
 * Check whether user can view a task.
 */
function canViewTask(task, user) {
  return task.user_id === user.id || task.visibility === 'team';
}

/**
 * Check whether user is authorized to modify or delete a task.
 * Private tasks: owner only. Team tasks: owner or admin.
 */
function canModifyTask(task, user) {
  if (task.user_id === user.id) return true;
  if (task.visibility === 'team' && user.role === 'admin') return true;
  return false;
}

/**
 * Validate and normalize task payload for create/update.
 */
function validateTaskInput(body, { partial = false } = {}) {
  const errors = [];
  const data = {};

  if (!partial || body.title !== undefined) {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (title.length < 1 || title.length > 140) {
      errors.push('Title must be between 1 and 140 characters.');
    } else {
      data.title = title;
    }
  }

  if (!partial || body.description !== undefined) {
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    if (description.length > 2000) {
      errors.push('Description cannot exceed 2000 characters.');
    } else {
      data.description = description;
    }
  }

  if (!partial || body.status !== undefined) {
    const status = body.status ?? 'todo';
    if (!VALID_STATUSES.has(status)) {
      errors.push('Status must be one of: todo, in_progress, done.');
    } else {
      data.status = status;
    }
  }

  if (!partial || body.priority !== undefined) {
    const priority = body.priority ?? 'medium';
    if (!VALID_PRIORITIES.has(priority)) {
      errors.push('Priority must be one of: low, medium, high, urgent.');
    } else {
      data.priority = priority;
    }
  }

  if (!partial || body.category !== undefined) {
    const category = typeof body.category === 'string' && body.category.trim()
      ? body.category.trim().slice(0, 40)
      : 'General';
    data.category = category;
  }

  if (!partial || body.visibility !== undefined) {
    const visibility = body.visibility ?? 'private';
    if (!VALID_VISIBILITIES.has(visibility)) {
      errors.push('Visibility must be private or team.');
    } else {
      data.visibility = visibility;
    }
  }

  if (!partial || body.due_date !== undefined) {
    const rawDue = body.due_date;
    if (rawDue === null || rawDue === '' || rawDue === undefined) {
      data.due_date = null;
    } else if (typeof rawDue === 'string' && DATE_RE.test(rawDue)) {
      data.due_date = rawDue;
    } else {
      errors.push('Due date must be formatted as YYYY-MM-DD or left blank.');
    }
  }

  return { errors, data };
}

/**
 * Create task CRUD routes (/api/tasks/*).
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {{ broadcastTaskMutation: Function }} wsHub
 */
export function createTasksRouter(db, wsHub) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/', (req, res) => {
    const { status, priority, visibility, q } = req.query;
    const conditions = ['(t.user_id = ? OR t.visibility = ?)'];
    const params = [req.user.id, 'team'];

    if (typeof status === 'string' && VALID_STATUSES.has(status)) {
      conditions.push('t.status = ?');
      params.push(status);
    }
    if (typeof priority === 'string' && VALID_PRIORITIES.has(priority)) {
      conditions.push('t.priority = ?');
      params.push(priority);
    }
    if (typeof visibility === 'string' && VALID_VISIBILITIES.has(visibility)) {
      conditions.push('t.visibility = ?');
      params.push(visibility);
    }
    if (typeof q === 'string' && q.trim()) {
      const term = `%${q.trim().toLowerCase()}%`;
      conditions.push('(LOWER(t.title) LIKE ? OR LOWER(t.description) LIKE ? OR LOWER(t.category) LIKE ?)');
      params.push(term, term, term);
    }

    const sql = `
      SELECT
        t.*,
        u.name AS owner_name,
        u.email AS owner_email
      FROM tasks t
      JOIN users u ON u.id = t.user_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY
        CASE t.status WHEN 'todo' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END ASC,
        CASE t.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END ASC,
        t.updated_at DESC
    `;

    const tasks = db.prepare(sql).all(...params);
    return res.json({ tasks });
  });

  router.get('/:id', (req, res) => {
    const task = selectTaskWithOwner(db, req.params.id);
    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }
    if (!canViewTask(task, req.user)) {
      return res.status(403).json({ error: 'You do not have permission to view this private task.' });
    }
    return res.json({ task });
  });

  router.post('/', (req, res) => {
    const { errors, data } = validateTaskInput(req.body || {}, { partial: false });
    if (errors.length) {
      return res.status(400).json({ error: errors[0], errors });
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO tasks (
        id, user_id, title, description, status, priority, category, visibility, due_date, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      req.user.id,
      data.title,
      data.description,
      data.status,
      data.priority,
      data.category,
      data.visibility,
      data.due_date,
      now,
      now,
    );

    const task = selectTaskWithOwner(db, id);
    wsHub?.broadcastTaskMutation('task:created', task, { actorName: req.user.name });
    return res.status(201).json({ task });
  });

  router.patch('/:id', (req, res) => {
    const existing = selectTaskWithOwner(db, req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Task not found.' });
    }
    if (!canModifyTask(existing, req.user)) {
      return res.status(403).json({ error: 'You are not authorized to modify this task.' });
    }

    const { errors, data } = validateTaskInput(req.body || {}, { partial: true });
    if (errors.length) {
      return res.status(400).json({ error: errors[0], errors });
    }

    const fields = Object.keys(data);
    if (fields.length === 0) {
      return res.status(400).json({ error: 'No valid fields provided for update.' });
    }

    const now = new Date().toISOString();
    const setClauses = fields.map((field) => `${field} = ?`);
    setClauses.push('updated_at = ?');
    const values = fields.map((field) => data[field]);
    values.push(now, existing.id);

    db.prepare(`UPDATE tasks SET ${setClauses.join(', ')} WHERE id = ?`).run(...values);

    const updated = selectTaskWithOwner(db, existing.id);
    wsHub?.broadcastTaskMutation('task:updated', updated, {
      previousVisibility: existing.visibility,
      actorName: req.user.name,
    });
    return res.json({ task: updated });
  });

  router.delete('/:id', (req, res) => {
    const existing = selectTaskWithOwner(db, req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Task not found.' });
    }
    if (!canModifyTask(existing, req.user)) {
      return res.status(403).json({ error: 'You are not authorized to delete this task.' });
    }

    db.prepare('DELETE FROM tasks WHERE id = ?').run(existing.id);
    wsHub?.broadcastTaskMutation('task:deleted', existing, { actorName: req.user.name });
    return res.json({ ok: true, id: existing.id });
  });

  return router;
}
