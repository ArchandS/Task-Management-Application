const TASKS_KEY = 'taskflow.tasks.v1';
const SEEDED_KEY = 'taskflow.seeded.v1';

export function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function createId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `task-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function addDays(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function normalizeTask(t) {
  return {
    id: t.id || createId(),
    title: String(t.title || '').trim(),
    description: String(t.description || '').trim(),
    status: ['todo', 'in_progress', 'done'].includes(t.status) ? t.status : 'todo',
    priority: ['low', 'medium', 'high', 'urgent'].includes(t.priority) ? t.priority : 'medium',
    category: String(t.category || 'General').trim() || 'General',
    visibility: t.visibility === 'team' ? 'team' : 'private',
    due_date: t.due_date || null,
    repeat: ['none', 'daily', 'weekdays', 'weekly'].includes(t.repeat) ? t.repeat : 'none',
    reminder_time: /^\d{2}:\d{2}$/.test(t.reminder_time || '') ? t.reminder_time : null,
    last_completed_date: t.last_completed_date || null,
    last_notified_date: t.last_notified_date || null,
    created_at: t.created_at || new Date().toISOString(),
    updated_at: t.updated_at || new Date().toISOString(),
  };
}

function isWeekday(date = new Date()) {
  const day = date.getDay();
  return day >= 1 && day <= 5;
}

function daysBetweenIso(fromIso, toIso) {
  const a = new Date(`${fromIso}T00:00:00`);
  const b = new Date(`${toIso}T00:00:00`);
  return Math.round((b - a) / 86_400_000);
}

/**
 * Automatically reset completed recurring tasks (e.g. Daily LeetCode) when their next scheduled day arrives.
 */
export function isScheduledForToday(task, today = getTodayIso()) {
  if (!task.repeat || task.repeat === 'none') return true;
  if (task.repeat === 'daily') return true;
  if (task.repeat === 'weekdays') return isWeekday();
  if (task.repeat === 'weekly') {
    if (!task.last_completed_date) return true;
    return daysBetweenIso(task.last_completed_date, today) >= 7;
  }
  return true;
}

function seedTasksIfFirstRun() {
  try {
    if (localStorage.getItem(SEEDED_KEY)) return;
    const existing = localStorage.getItem(TASKS_KEY);
    if (existing) {
      localStorage.setItem(SEEDED_KEY, '1');
      return;
    }

    const now = new Date().toISOString();
    const starterTasks = [
      {
        id: createId(),
        title: 'Practice LeetCode (1 problem)',
        description: 'Daily coding routine — resets automatically every day and notifies at 7:00 PM.',
        status: 'todo',
        priority: 'high',
        category: 'Coding',
        visibility: 'private',
        due_date: getTodayIso(),
        repeat: 'daily',
        reminder_time: '19:00',
        last_completed_date: null,
        last_notified_date: null,
        created_at: now,
        updated_at: now,
      },
      {
        id: createId(),
        title: 'Plan today’s top 3 priorities',
        description: 'Pick the most important tasks for today and move them to In Progress.',
        status: 'in_progress',
        priority: 'high',
        category: 'Planning',
        visibility: 'private',
        due_date: addDays(0),
        repeat: 'none',
        reminder_time: null,
        last_completed_date: null,
        last_notified_date: null,
        created_at: now,
        updated_at: now,
      },
      {
        id: createId(),
        title: 'Add TaskFlow to Home Screen',
        description: 'Tap the browser menu and choose "Add to Home screen" or "Install app" for quick mobile access.',
        status: 'todo',
        priority: 'urgent',
        category: 'Mobile',
        visibility: 'private',
        due_date: addDays(1),
        repeat: 'none',
        reminder_time: null,
        last_completed_date: null,
        last_notified_date: null,
        created_at: now,
        updated_at: now,
      },
      {
        id: createId(),
        title: 'Share weekly team milestones',
        description: 'Review shared items, update due dates, and mark finished work as Done.',
        status: 'todo',
        priority: 'medium',
        category: 'Team',
        visibility: 'team',
        due_date: addDays(3),
        repeat: 'weekly',
        reminder_time: null,
        last_completed_date: null,
        last_notified_date: null,
        created_at: now,
        updated_at: now,
      },
    ];

    localStorage.setItem(TASKS_KEY, JSON.stringify(starterTasks));
    localStorage.setItem(SEEDED_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

export function loadAllTasks() {
  seedTasksIfFirstRun();
  try {
    const raw = localStorage.getItem(TASKS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];

    const today = getTodayIso();
    let changed = false;

    const tasks = parsed.map((rawTask) => {
      const task = normalizeTask(rawTask);
      if (
        task.repeat !== 'none' &&
        task.status === 'done' &&
        task.last_completed_date &&
        task.last_completed_date < today &&
        isScheduledForToday(task, today)
      ) {
        changed = true;
        return {
          ...task,
          status: 'todo',
          due_date: today,
          updated_at: new Date().toISOString(),
        };
      }
      return task;
    });

    if (changed) {
      saveAllTasks(tasks);
    }
    return tasks;
  } catch {
    return [];
  }
}

function saveAllTasks(tasks) {
  localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
}

export const taskStore = {
  list(filters = {}) {
    const q = (filters.q || '').trim().toLowerCase();
    const visibility = filters.visibility || 'all';
    const priority = filters.priority || 'all';
    const status = filters.status || 'all';

    return loadAllTasks().filter((task) => {
      if (visibility !== 'all' && task.visibility !== visibility) return false;
      if (priority !== 'all' && task.priority !== priority) return false;
      if (status !== 'all' && task.status !== status) return false;
      if (q) {
        const hay = `${task.title} ${task.description || ''} ${task.category || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  },

  create(payload) {
    const now = new Date().toISOString();
    const today = getTodayIso();
    const status = ['todo', 'in_progress', 'done'].includes(payload.status) ? payload.status : 'todo';
    const task = normalizeTask({
      ...payload,
      id: createId(),
      status,
      last_completed_date: status === 'done' ? today : null,
      created_at: now,
      updated_at: now,
    });

    const tasks = loadAllTasks();
    tasks.unshift(task);
    saveAllTasks(tasks);
    return task;
  },

  update(id, patch) {
    const tasks = loadAllTasks();
    const idx = tasks.findIndex((t) => t.id === id);
    if (idx === -1) return null;

    const current = tasks[idx];
    const nextStatus = patch.status ?? current.status;
    const today = getTodayIso();

    let lastCompleted = patch.last_completed_date !== undefined ? patch.last_completed_date : current.last_completed_date;
    if (patch.status === 'done' && current.status !== 'done') {
      lastCompleted = today;
    } else if (patch.status && patch.status !== 'done' && current.status === 'done') {
      lastCompleted = null;
    }

    const updated = normalizeTask({
      ...current,
      ...patch,
      status: nextStatus,
      last_completed_date: lastCompleted,
      updated_at: new Date().toISOString(),
    });
    tasks[idx] = updated;
    saveAllTasks(tasks);
    return updated;
  },

  markNotifiedToday(id, today = getTodayIso()) {
    const tasks = loadAllTasks();
    const idx = tasks.findIndex((t) => t.id === id);
    if (idx === -1) return;
    tasks[idx] = { ...tasks[idx], last_notified_date: today };
    saveAllTasks(tasks);
  },

  remove(id) {
    const tasks = loadAllTasks();
    const next = tasks.filter((t) => t.id !== id);
    saveAllTasks(next);
    return next.length !== tasks.length;
  },

  exportJson() {
    return JSON.stringify(
      {
        app: 'TaskFlow',
        exportedAt: new Date().toISOString(),
        tasks: loadAllTasks(),
      },
      null,
      2,
    );
  },

  importJson(rawText) {
    const parsed = JSON.parse(rawText);
    const incoming = Array.isArray(parsed) ? parsed : parsed?.tasks;
    if (!Array.isArray(incoming)) {
      throw new Error('Invalid backup file format.');
    }

    const validTasks = incoming
      .filter((t) => t && typeof t.title === 'string' && t.title.trim())
      .map((t) => normalizeTask(t));

    saveAllTasks(validTasks);
    return validTasks.length;
  },
};
