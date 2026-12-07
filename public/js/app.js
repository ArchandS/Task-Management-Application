import { api } from './api.js';
import { initThemeControls } from './theme.js';
import { initAccessibilityEnhancements } from './validation.js';
import { createTaskSocket } from './ws.js';

const STATUS_LABELS = {
  todo: 'To Do',
  in_progress: 'In Progress',
  done: 'Done',
};

const PRIORITY_LABELS = {
  urgent: 'Urgent',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

const PRIORITY_RANK = { urgent: 0, high: 1, medium: 2, low: 3 };
const STATUS_RANK = { todo: 0, in_progress: 1, done: 2 };

const state = {
  user: null,
  tasks: [],
  view: 'board',
  filters: {
    q: '',
    visibility: 'all',
    priority: 'all',
    status: 'all',
  },
  editingTaskId: null,
  deletingTaskId: null,
  draggingTaskId: null,
  pendingToasts: [],
};

const els = {
  authView: document.getElementById('auth-view'),
  appView: document.getElementById('app-view'),
  userMenu: document.getElementById('user-menu'),
  userNameLabel: document.getElementById('user-name-label'),
  userRoleLabel: document.getElementById('user-role-label'),
  logoutBtn: document.getElementById('logout-btn'),
  wsStatus: document.getElementById('ws-status'),
  wsStatusText: document.getElementById('ws-status-text'),
  workspaceSubtitle: document.getElementById('workspace-subtitle'),

  tabSignin: document.getElementById('tab-signin'),
  tabSignup: document.getElementById('tab-signup'),
  signinForm: document.getElementById('signin-form'),
  signupForm: document.getElementById('signup-form'),
  authServerError: document.getElementById('auth-server-error'),
  signinSubmit: document.getElementById('signin-submit'),
  signupSubmit: document.getElementById('signup-submit'),

  viewBoardBtn: document.getElementById('view-board-btn'),
  viewListBtn: document.getElementById('view-list-btn'),
  boardView: document.getElementById('board-view'),
  listView: document.getElementById('list-view'),
  newTaskBtn: document.getElementById('new-task-btn'),

  statTotal: document.getElementById('stat-total'),
  statTodo: document.getElementById('stat-todo'),
  statProgress: document.getElementById('stat-progress'),
  statDone: document.getElementById('stat-done'),
  statPct: document.getElementById('stat-pct'),
  completionProgress: document.getElementById('completion-progress'),

  filterForm: document.getElementById('filter-form'),
  searchInput: document.getElementById('search-input'),
  filterVisibility: document.getElementById('filter-visibility'),
  filterPriority: document.getElementById('filter-priority'),
  filterStatus: document.getElementById('filter-status'),
  clearFiltersBtn: document.getElementById('clear-filters-btn'),

  lists: {
    todo: document.getElementById('list-todo'),
    in_progress: document.getElementById('list-in_progress'),
    done: document.getElementById('list-done'),
  },
  counts: {
    todo: document.getElementById('count-todo'),
    in_progress: document.getElementById('count-in_progress'),
    done: document.getElementById('count-done'),
  },
  tableBody: document.getElementById('table-body'),

  taskDialog: document.getElementById('task-dialog'),
  taskDialogTitle: document.getElementById('task-dialog-title'),
  taskDialogClose: document.getElementById('task-dialog-close'),
  taskForm: document.getElementById('task-form'),
  taskFormError: document.getElementById('task-form-error'),
  taskTitleInput: document.getElementById('task-title'),
  taskDescInput: document.getElementById('task-description'),
  taskStatusInput: document.getElementById('task-status'),
  taskPriorityInput: document.getElementById('task-priority'),
  taskCategoryInput: document.getElementById('task-category'),
  taskDueDateInput: document.getElementById('task-due-date'),
  taskCancelBtn: document.getElementById('task-cancel-btn'),
  taskSaveBtn: document.getElementById('task-save-btn'),

  deleteDialog: document.getElementById('delete-dialog'),
  deleteDialogClose: document.getElementById('delete-dialog-close'),
  deleteDialogBody: document.getElementById('delete-dialog-body'),

  toastRegion: document.getElementById('toast-region'),
  liveAnnouncer: document.getElementById('live-announcer'),
};

const a11y = initAccessibilityEnhancements(els.liveAnnouncer);
const supportsPopover = Object.hasOwn(HTMLElement.prototype, 'popover');

function announceMessage(message) {
  if (typeof document.ariaNotify === 'function') {
    document.ariaNotify(message);
    return;
  }
  if (els.liveAnnouncer) {
    els.liveAnnouncer.textContent = '';
    setTimeout(() => {
      els.liveAnnouncer.textContent = message;
    }, 50);
  }
}

function reindexToasts() {
  const openToasts = [...els.toastRegion.querySelectorAll('.toast-item')];
  openToasts.forEach((toast, idx) => {
    toast.style.setProperty('--toast-index', String(idx));
  });
}

function showToast(message, tone = 'info') {
  if (document.querySelector('dialog:modal')) {
    state.pendingToasts.push({ message, tone });
    return;
  }

  const toast = document.createElement('div');
  toast.className = 'toast-item';
  toast.dataset.tone = tone;
  toast.setAttribute('popover', 'manual');

  const text = document.createElement('span');
  text.textContent = message;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn btn-ghost btn-sm';
  closeBtn.setAttribute('aria-label', 'Dismiss notification');
  closeBtn.textContent = 'Close';

  toast.append(text, closeBtn);
  els.toastRegion.append(toast);

  let timer = null;
  let paused = false;

  const dismiss = () => {
    clearTimeout(timer);
    if (supportsPopover && toast.matches(':popover-open')) {
      toast.hidePopover();
    } else {
      toast.classList.remove(':popover-open');
    }
    toast.remove();
    reindexToasts();
  };

  const scheduleAutoDismiss = () => {
    clearTimeout(timer);
    if (paused) return;
    timer = setTimeout(() => {
      if (toast.contains(document.activeElement)) {
        paused = true;
        return;
      }
      dismiss();
    }, 4500);
  };

  toast.addEventListener('focusin', () => {
    paused = true;
    clearTimeout(timer);
  });
  toast.addEventListener('focusout', () => {
    if (!toast.contains(document.activeElement)) {
      paused = false;
      scheduleAutoDismiss();
    }
  });
  toast.addEventListener('mouseenter', () => {
    paused = true;
    clearTimeout(timer);
  });
  toast.addEventListener('mouseleave', () => {
    paused = false;
    scheduleAutoDismiss();
  });

  closeBtn.addEventListener('click', () => {
    const prevFocus = document.activeElement;
    dismiss();
    const nextClose = els.toastRegion.querySelector('.toast-item button');
    if (prevFocus === closeBtn && nextClose) {
      nextClose.focus();
    }
  });

  if (supportsPopover) {
    toast.showPopover();
  } else {
    toast.classList.add(':popover-open');
  }
  reindexToasts();
  scheduleAutoDismiss();
  announceMessage(message);
}

function flushPendingToasts() {
  if (document.querySelector('dialog:modal')) return;
  while (state.pendingToasts.length > 0) {
    const next = state.pendingToasts.shift();
    showToast(next.message, next.tone);
  }
}

function canModifyTask(task) {
  if (!state.user) return false;
  if (task.user_id === state.user.id) return true;
  return task.visibility === 'team' && state.user.role === 'admin';
}

function isOverdue(task) {
  if (!task.due_date || task.status === 'done') return false;
  const todayStr = new Date().toISOString().slice(0, 10);
  return task.due_date < todayStr;
}

function formatDueDate(isoDate) {
  if (!isoDate) return 'No due date';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

function sortTasks(list) {
  return [...list].sort((a, b) => {
    const s = (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9);
    if (s !== 0) return s;
    const p = (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9);
    if (p !== 0) return p;
    return b.updated_at.localeCompare(a.updated_at);
  });
}

function getFilteredTasks() {
  const q = state.filters.q.trim().toLowerCase();
  return sortTasks(
    state.tasks.filter((t) => {
      if (state.filters.visibility !== 'all' && t.visibility !== state.filters.visibility) return false;
      if (state.filters.priority !== 'all' && t.priority !== state.filters.priority) return false;
      if (state.filters.status !== 'all' && t.status !== state.filters.status) return false;
      if (q) {
        const hay = `${t.title} ${t.description} ${t.category} ${t.owner_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }),
  );
}

function updateStats(tasks) {
  const total = tasks.length;
  const todo = tasks.filter((t) => t.status === 'todo').length;
  const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
  const done = tasks.filter((t) => t.status === 'done').length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  els.statTotal.textContent = String(total);
  els.statTodo.textContent = String(todo);
  els.statProgress.textContent = String(inProgress);
  els.statDone.textContent = String(done);
  els.statPct.textContent = `${pct}%`;
  els.completionProgress.value = pct;
}

function createBadge(text, className = '') {
  const span = document.createElement('span');
  span.className = `badge ${className}`.trim();
  span.textContent = text;
  return span;
}

function buildTaskCard(task) {
  const li = document.createElement('li');
  li.className = 'task-card-wrap';

  const article = document.createElement('article');
  article.className = 'task-card';
  article.dataset.taskId = task.id;

  const editable = canModifyTask(task);
  if (editable) {
    article.draggable = true;
    article.addEventListener('dragstart', (e) => {
      state.draggingTaskId = task.id;
      article.classList.add('is-dragging');
      e.dataTransfer?.setData('text/plain', task.id);
    });
    article.addEventListener('dragend', () => {
      state.draggingTaskId = null;
      article.classList.remove('is-dragging');
    });
  }

  const top = document.createElement('div');
  top.className = 'task-card-top';
  const priClass = task.priority === 'urgent' ? 'badge-urgent' : task.priority === 'high' ? 'badge-high' : '';
  top.append(createBadge(PRIORITY_LABELS[task.priority] || task.priority, priClass));
  top.append(createBadge(task.visibility === 'team' ? 'Team' : 'Private', task.visibility === 'team' ? 'badge-team' : ''));
  top.append(createBadge(task.category));
  if (isOverdue(task)) {
    top.append(createBadge('Overdue', 'badge-overdue'));
  }

  const title = document.createElement('h3');
  title.className = 'task-title';
  title.textContent = task.title;

  article.append(top, title);

  if (task.description) {
    const desc = document.createElement('p');
    desc.className = 'task-desc';
    desc.textContent = task.description;
    article.append(desc);
  }

  const meta = document.createElement('div');
  meta.className = 'task-meta';
  const dueSpan = document.createElement('span');
  dueSpan.textContent = `Due: ${formatDueDate(task.due_date)}`;
  const ownerSpan = document.createElement('span');
  ownerSpan.textContent = task.user_id === state.user?.id ? 'Owner: You' : `Owner: ${task.owner_name}`;
  meta.append(dueSpan, ownerSpan);
  article.append(meta);

  const actions = document.createElement('div');
  actions.className = 'task-actions';

  if (editable) {
    const moveGroup = document.createElement('div');
    moveGroup.className = 'task-move-group';

    for (const targetStatus of ['todo', 'in_progress', 'done']) {
      if (targetStatus === task.status) continue;
      const moveBtn = document.createElement('button');
      moveBtn.type = 'button';
      moveBtn.className = 'btn btn-secondary btn-sm';
      moveBtn.textContent = `→ ${STATUS_LABELS[targetStatus]}`;
      moveBtn.addEventListener('click', () => handleStatusMove(task, targetStatus));
      moveGroup.append(moveBtn);
    }

    const crudGroup = document.createElement('div');
    crudGroup.className = 'task-crud-group';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn btn-ghost btn-sm';
    editBtn.textContent = 'Edit';
    editBtn.addEventListener('click', () => openEditTaskDialog(task));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-ghost btn-sm';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', () => openDeleteDialog(task));

    crudGroup.append(editBtn, delBtn);
    actions.append(moveGroup, crudGroup);
  } else {
    const roBadge = document.createElement('span');
    roBadge.className = 'hint';
    roBadge.textContent = 'View only (owned by teammate)';
    actions.append(roBadge);
  }

  article.append(actions);
  li.append(article);
  return li;
}

function renderBoard(filtered) {
  for (const status of ['todo', 'in_progress', 'done']) {
    const listEl = els.lists[status];
    const items = filtered.filter((t) => t.status === status);
    els.counts[status].textContent = String(items.length);
    listEl.replaceChildren();

    if (items.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'empty-state';
      empty.textContent = `No ${STATUS_LABELS[status].toLowerCase()} tasks match.`;
      listEl.append(empty);
    } else {
      const frag = document.createDocumentFragment();
      for (const task of items) {
        frag.append(buildTaskCard(task));
      }
      listEl.append(frag);
    }
  }
}

function renderTable(filtered) {
  els.tableBody.replaceChildren();

  if (filtered.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 8;
    td.textContent = 'No tasks match your current filters.';
    tr.append(td);
    els.tableBody.append(tr);
    return;
  }

  const frag = document.createDocumentFragment();
  for (const task of filtered) {
    const tr = document.createElement('tr');
    const editable = canModifyTask(task);

    const tdTitle = document.createElement('td');
    const strong = document.createElement('strong');
    strong.textContent = task.title;
    tdTitle.append(strong);

    const tdStatus = document.createElement('td');
    if (editable) {
      const sel = document.createElement('select');
      sel.setAttribute('aria-label', `Status for ${task.title}`);
      for (const key of ['todo', 'in_progress', 'done']) {
        const opt = document.createElement('option');
        opt.value = key;
        opt.textContent = STATUS_LABELS[key];
        opt.selected = task.status === key;
        sel.append(opt);
      }
      sel.addEventListener('change', () => handleStatusMove(task, sel.value));
      tdStatus.append(sel);
    } else {
      tdStatus.textContent = STATUS_LABELS[task.status] || task.status;
    }

    const tdPriority = document.createElement('td');
    tdPriority.textContent = PRIORITY_LABELS[task.priority] || task.priority;

    const tdScope = document.createElement('td');
    tdScope.textContent = task.visibility === 'team' ? 'Team' : 'Private';

    const tdCat = document.createElement('td');
    tdCat.textContent = task.category;

    const tdDue = document.createElement('td');
    tdDue.textContent = formatDueDate(task.due_date);

    const tdOwner = document.createElement('td');
    tdOwner.textContent = task.user_id === state.user?.id ? 'You' : task.owner_name;

    const tdActions = document.createElement('td');
    const actWrap = document.createElement('div');
    actWrap.className = 'table-actions';
    if (editable) {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-ghost btn-sm';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => openEditTaskDialog(task));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-ghost btn-sm';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => openDeleteDialog(task));
      actWrap.append(editBtn, delBtn);
    } else {
      actWrap.textContent = 'Read only';
    }
    tdActions.append(actWrap);

    tr.append(tdTitle, tdStatus, tdPriority, tdScope, tdCat, tdDue, tdOwner, tdActions);
    frag.append(tr);
  }
  els.tableBody.append(frag);
}

function renderWorkspace() {
  const filtered = getFilteredTasks();
  updateStats(filtered);
  renderBoard(filtered);
  renderTable(filtered);
}

function upsertTask(task) {
  const idx = state.tasks.findIndex((t) => t.id === task.id);
  if (idx >= 0) {
    state.tasks[idx] = task;
  } else {
    state.tasks.push(task);
  }
  renderWorkspace();
}

function removeTaskById(id) {
  state.tasks = state.tasks.filter((t) => t.id !== id);
  renderWorkspace();
}

async function handleStatusMove(task, nextStatus) {
  if (task.status === nextStatus) return;
  try {
    const res = await api.tasks.update(task.id, { status: nextStatus });
    upsertTask(res.task);
    showToast(`Moved "${res.task.title}" to ${STATUS_LABELS[nextStatus]}.`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openCreateTaskDialog() {
  state.editingTaskId = null;
  els.taskDialogTitle.textContent = 'New task';
  els.taskSaveBtn.textContent = 'Create task';
  els.taskFormError.hidden = true;
  a11y.resetFormValidation(els.taskForm);
  els.taskCategoryInput.value = 'General';
  els.taskPriorityInput.value = 'medium';
  els.taskStatusInput.value = 'todo';
  els.taskForm.querySelector('input[name="visibility"][value="private"]').checked = true;
  els.taskDialog.showModal();
  els.taskTitleInput.focus();
}

function openEditTaskDialog(task) {
  state.editingTaskId = task.id;
  els.taskDialogTitle.textContent = 'Edit task';
  els.taskSaveBtn.textContent = 'Save changes';
  els.taskFormError.hidden = true;
  a11y.resetFormValidation(els.taskForm);

  els.taskTitleInput.value = task.title;
  els.taskDescInput.value = task.description || '';
  els.taskStatusInput.value = task.status;
  els.taskPriorityInput.value = task.priority;
  els.taskCategoryInput.value = task.category || 'General';
  els.taskDueDateInput.value = task.due_date || '';
  const visRadio = els.taskForm.querySelector(`input[name="visibility"][value="${task.visibility}"]`);
  if (visRadio) visRadio.checked = true;

  els.taskDialog.showModal();
  els.taskTitleInput.focus();
}

function openDeleteDialog(task) {
  state.deletingTaskId = task.id;
  els.deleteDialogBody.textContent = `This will permanently delete "${task.title}". This action cannot be undone.`;
  els.deleteDialog.showModal();
}

const wsClient = createTaskSocket({
  onStatusChange(status, label) {
    els.wsStatus.dataset.state = status;
    els.wsStatusText.textContent = label;
  },
  onEvent(msg) {
    if (!state.user) return;
    if (msg.type === 'task:created' && msg.task) {
      const existed = state.tasks.some((t) => t.id === msg.task.id);
      upsertTask(msg.task);
      if (!existed && msg.actorName && msg.task.user_id !== state.user.id) {
        showToast(`${msg.actorName} shared "${msg.task.title}".`);
      }
    } else if (msg.type === 'task:updated' && msg.task) {
      upsertTask(msg.task);
    } else if (msg.type === 'task:deleted' && msg.taskId) {
      removeTaskById(msg.taskId);
    }
  },
});

async function enterAuthenticatedSession(user) {
  state.user = user;
  els.authView.hidden = true;
  els.appView.hidden = false;
  els.userMenu.hidden = false;
  els.wsStatus.hidden = false;

  els.userNameLabel.textContent = user.name;
  els.userRoleLabel.textContent = user.role;
  els.workspaceSubtitle.textContent =
    user.role === 'admin'
      ? 'Admin access: manage your private tasks and moderate all team-shared tasks.'
      : 'Member access: manage your own tasks and collaborate on team-shared tasks.';

  wsClient.connect();
  try {
    const data = await api.tasks.list();
    state.tasks = data.tasks || [];
    renderWorkspace();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function exitAuthenticatedSession() {
  state.user = null;
  state.tasks = [];
  wsClient.disconnect();
  els.appView.hidden = true;
  els.userMenu.hidden = true;
  els.wsStatus.hidden = true;
  els.authView.hidden = false;
  els.authServerError.hidden = true;
}

function setAuthTab(mode) {
  const isSignIn = mode === 'signin';
  els.tabSignin.setAttribute('aria-selected', String(isSignIn));
  els.tabSignup.setAttribute('aria-selected', String(!isSignIn));
  els.signinForm.hidden = !isSignIn;
  els.signupForm.hidden = isSignIn;
  els.authServerError.hidden = true;
}

function setupEventListeners() {
  els.tabSignin.addEventListener('click', () => setAuthTab('signin'));
  els.tabSignup.addEventListener('click', () => setAuthTab('signup'));

  for (const btn of document.querySelectorAll('.toggle-password-btn')) {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.toggleFor);
      if (!target) return;
      const reveal = target.type === 'password';
      target.type = reveal ? 'text' : 'password';
      btn.setAttribute('aria-pressed', String(reveal));
      btn.setAttribute('aria-label', reveal ? 'Hide password' : 'Show password');
      btn.textContent = reveal ? 'Hide' : 'Show';
    });
  }

  for (const btn of document.querySelectorAll('.demo-login-btn')) {
    btn.addEventListener('click', async () => {
      const email = btn.dataset.email;
      els.authServerError.hidden = true;
      btn.disabled = true;
      try {
        const res = await api.auth.login({ email, password: 'TaskFlow!2026' });
        await enterAuthenticatedSession(res.user);
        showToast(`Signed in as ${res.user.name}.`, 'success');
      } catch (err) {
        els.authServerError.textContent = err.message;
        els.authServerError.hidden = false;
      } finally {
        btn.disabled = false;
      }
    });
  }

  els.signinForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    els.authServerError.hidden = true;
    if (!a11y.triggerInvalidSubmit(els.signinForm)) return;

    els.signinSubmit.disabled = true;
    try {
      const fd = new FormData(els.signinForm);
      const res = await api.auth.login({
        email: String(fd.get('email') || ''),
        password: String(fd.get('password') || ''),
      });
      a11y.resetFormValidation(els.signinForm);
      await enterAuthenticatedSession(res.user);
      showToast(`Welcome back, ${res.user.name}.`, 'success');
    } catch (err) {
      els.authServerError.textContent = err.message;
      els.authServerError.hidden = false;
    } finally {
      els.signinSubmit.disabled = false;
    }
  });

  els.signupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    els.authServerError.hidden = true;
    if (!a11y.triggerInvalidSubmit(els.signupForm)) return;

    els.signupSubmit.disabled = true;
    try {
      const fd = new FormData(els.signupForm);
      const res = await api.auth.register({
        name: String(fd.get('name') || ''),
        email: String(fd.get('email') || ''),
        password: String(fd.get('password') || ''),
      });
      a11y.resetFormValidation(els.signupForm);
      await enterAuthenticatedSession(res.user);
      showToast(`Account created. Welcome, ${res.user.name}!`, 'success');
    } catch (err) {
      els.authServerError.textContent = err.message;
      els.authServerError.hidden = false;
    } finally {
      els.signupSubmit.disabled = false;
    }
  });

  els.logoutBtn.addEventListener('click', async () => {
    try {
      await api.auth.logout();
    } finally {
      exitAuthenticatedSession();
      showToast('Signed out.');
    }
  });

  els.viewBoardBtn.addEventListener('click', () => {
    state.view = 'board';
    els.viewBoardBtn.setAttribute('aria-pressed', 'true');
    els.viewListBtn.setAttribute('aria-pressed', 'false');
    els.boardView.hidden = false;
    els.listView.hidden = true;
  });

  els.viewListBtn.addEventListener('click', () => {
    state.view = 'list';
    els.viewBoardBtn.setAttribute('aria-pressed', 'false');
    els.viewListBtn.setAttribute('aria-pressed', 'true');
    els.boardView.hidden = true;
    els.listView.hidden = false;
  });

  els.newTaskBtn.addEventListener('click', openCreateTaskDialog);

  els.searchInput.addEventListener('input', () => {
    state.filters.q = els.searchInput.value;
    renderWorkspace();
  });
  els.filterVisibility.addEventListener('change', () => {
    state.filters.visibility = els.filterVisibility.value;
    renderWorkspace();
  });
  els.filterPriority.addEventListener('change', () => {
    state.filters.priority = els.filterPriority.value;
    renderWorkspace();
  });
  els.filterStatus.addEventListener('change', () => {
    state.filters.status = els.filterStatus.value;
    renderWorkspace();
  });
  els.clearFiltersBtn.addEventListener('click', () => {
    state.filters = { q: '', visibility: 'all', priority: 'all', status: 'all' };
    els.filterForm.reset();
    renderWorkspace();
  });

  // Drag & Drop across board columns
  for (const col of document.querySelectorAll('.board-col')) {
    const targetStatus = col.dataset.status;
    col.addEventListener('dragover', (e) => {
      if (!state.draggingTaskId) return;
      e.preventDefault();
      col.classList.add('drag-over');
    });
    col.addEventListener('dragleave', (e) => {
      if (!col.contains(e.relatedTarget)) {
        col.classList.remove('drag-over');
      }
    });
    col.addEventListener('drop', (e) => {
      e.preventDefault();
      col.classList.remove('drag-over');
      const taskId = e.dataTransfer?.getData('text/plain') || state.draggingTaskId;
      const task = state.tasks.find((t) => t.id === taskId);
      if (task && targetStatus) {
        handleStatusMove(task, targetStatus);
      }
    });
  }

  // Task Modal Form
  els.taskDialogClose.addEventListener('click', () => els.taskDialog.close('cancel'));
  els.taskCancelBtn.addEventListener('click', () => els.taskDialog.close('cancel'));
  els.taskDialog.addEventListener('close', () => {
    els.taskDialog.returnValue = '';
    flushPendingToasts();
  });

  els.taskForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    els.taskFormError.hidden = true;
    if (!a11y.triggerInvalidSubmit(els.taskForm)) return;

    const fd = new FormData(els.taskForm);
    const payload = {
      title: String(fd.get('title') || ''),
      description: String(fd.get('description') || ''),
      status: String(fd.get('status') || 'todo'),
      priority: String(fd.get('priority') || 'medium'),
      category: String(fd.get('category') || 'General'),
      visibility: String(fd.get('visibility') || 'private'),
      due_date: String(fd.get('due_date') || '') || null,
    };

    els.taskSaveBtn.disabled = true;
    try {
      if (state.editingTaskId) {
        const res = await api.tasks.update(state.editingTaskId, payload);
        upsertTask(res.task);
        els.taskDialog.close('saved');
        showToast(`Updated "${res.task.title}".`, 'success');
      } else {
        const res = await api.tasks.create(payload);
        upsertTask(res.task);
        els.taskDialog.close('saved');
        showToast(`Created "${res.task.title}".`, 'success');
      }
    } catch (err) {
      els.taskFormError.textContent = err.message;
      els.taskFormError.hidden = false;
    } finally {
      els.taskSaveBtn.disabled = false;
    }
  });

  // Delete Confirmation Dialog
  els.deleteDialogClose.addEventListener('click', () => els.deleteDialog.close('cancel'));
  els.deleteDialog.addEventListener('close', async () => {
    const choice = els.deleteDialog.returnValue;
    els.deleteDialog.returnValue = '';
    const targetId = state.deletingTaskId;
    state.deletingTaskId = null;

    if (choice === 'delete' && targetId) {
      try {
        await api.tasks.remove(targetId);
        removeTaskById(targetId);
        showToast('Task deleted.', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
    flushPendingToasts();
  });
}

async function bootstrap() {
  initThemeControls();
  setupEventListeners();

  try {
    const res = await api.auth.me();
    await enterAuthenticatedSession(res.user);
  } catch {
    exitAuthenticatedSession();
  }
}

bootstrap();
