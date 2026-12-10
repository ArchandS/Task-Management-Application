const TASKS_KEY = 'taskflow.tasks.v1';
const SEEDED_KEY = 'taskflow.seeded.v1';

function createId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `task-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function addDays(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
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
        title: 'Plan today’s top 3 priorities',
        description: 'Pick the most important tasks for today and move them to In Progress.',
        status: 'in_progress',
        priority: 'high',
        category: 'Planning',
        visibility: 'private',
        due_date: addDays(0),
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
        created_at: now,
        updated_at: now,
      },
      {
        id: createId(),
        title: 'Explore Board & List views',
        description: 'Switch between Kanban columns, mobile status tabs, and the table view.',
        status: 'done',
        priority: 'low',
        category: 'UI/UX',
        visibility: 'private',
        due_date: addDays(-1),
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
    return Array.isArray(parsed) ? parsed : [];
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
    const task = {
      id: createId(),
      title: String(payload.title || '').trim(),
      description: String(payload.description || '').trim(),
      status: ['todo', 'in_progress', 'done'].includes(payload.status) ? payload.status : 'todo',
      priority: ['low', 'medium', 'high', 'urgent'].includes(payload.priority) ? payload.priority : 'medium',
      category: String(payload.category || 'General').trim() || 'General',
      visibility: payload.visibility === 'team' ? 'team' : 'private',
      due_date: payload.due_date || null,
      created_at: now,
      updated_at: now,
    };

    const tasks = loadAllTasks();
    tasks.unshift(task);
    saveAllTasks(tasks);
    return task;
  },

  update(id, patch) {
    const tasks = loadAllTasks();
    const idx = tasks.findIndex((t) => t.id === id);
    if (idx === -1) return null;

    const updated = {
      ...tasks[idx],
      ...patch,
      updated_at: new Date().toISOString(),
    };
    tasks[idx] = updated;
    saveAllTasks(tasks);
    return updated;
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
      .map((t) => ({
        id: typeof t.id === 'string' && t.id ? t.id : createId(),
        title: t.title.trim().slice(0, 140),
        description: typeof t.description === 'string' ? t.description.slice(0, 2000) : '',
        status: ['todo', 'in_progress', 'done'].includes(t.status) ? t.status : 'todo',
        priority: ['low', 'medium', 'high', 'urgent'].includes(t.priority) ? t.priority : 'medium',
        category: typeof t.category === 'string' && t.category.trim() ? t.category.trim().slice(0, 40) : 'General',
        visibility: t.visibility === 'team' ? 'team' : 'private',
        due_date: typeof t.due_date === 'string' && t.due_date ? t.due_date : null,
        created_at: t.created_at || new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }));

    saveAllTasks(validTasks);
    return validTasks.length;
  },
};
