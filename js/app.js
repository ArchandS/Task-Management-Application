import { applyTranslations, getLang, setLang, t } from './i18n.js';
import {
  buildProfileShareUrl,
  decodeFriendFromUrl,
  getLevelInfo,
  loadFriends,
  loadProfile,
  recordTaskCompletion,
  removeFriend,
  saveFriend,
  updateProfileDetails,
} from './profile.js';
import {
  formatTime12h,
  getNotificationState,
  requestNotificationPermission,
  startReminderScheduler,
} from './reminders.js';
import { taskStore } from './storage.js';
import { initThemeControls } from './theme.js';
import { initAccessibilityEnhancements } from './validation.js';
import { createVoiceController, isVoiceSupported, parseVoiceTask } from './voice.js';

function getStatusLabel(status) {
  if (status === 'todo') return t('statusTodo');
  if (status === 'in_progress') return t('statusInProgress');
  if (status === 'done') return t('statusDone');
  return status;
}

function getPriorityLabel(priority) {
  if (priority === 'low') return t('prioLow');
  if (priority === 'medium') return t('prioMedium');
  if (priority === 'high') return t('prioHigh');
  if (priority === 'urgent') return t('prioUrgent');
  return priority;
}

function getRepeatLabel(repeat) {
  if (repeat === 'daily') return t('repeatDaily');
  if (repeat === 'weekdays') return t('repeatWeekdays');
  if (repeat === 'weekly') return t('repeatWeekly');
  return '';
}

const state = {
  tasks: [],
  viewMode: 'board',
  mobileTab: 'all',
  speechLang: getLang() === 'ta' ? 'ta-IN' : 'en-IN',
  filters: {
    q: '',
    visibility: 'all',
    priority: 'all',
    status: 'all',
  },
  editingTaskId: null,
  deletingTaskId: null,
  dragTaskId: null,
  installPromptEvent: null,
};

const el = {
  profileBtn: document.getElementById('profile-btn'),
  headerStreak: document.getElementById('header-streak'),
  headerPoints: document.getElementById('header-points'),
  profileDialog: document.getElementById('profile-dialog'),
  profileDialogClose: document.getElementById('profile-dialog-close'),
  friendHighlightBanner: document.getElementById('friend-highlight-banner'),
  profileAvatar: document.getElementById('profile-avatar'),
  profileDisplayName: document.getElementById('profile-display-name'),
  profileLevelBadge: document.getElementById('profile-level-badge'),
  profileStreakVal: document.getElementById('profile-streak-val'),
  profileBestVal: document.getElementById('profile-best-val'),
  profilePointsVal: document.getElementById('profile-points-val'),
  profileCompletedVal: document.getElementById('profile-completed-val'),
  profileForm: document.getElementById('profile-form'),
  profileNameInput: document.getElementById('profile-name-input'),
  profileBioInput: document.getElementById('profile-bio-input'),
  shareProfileBtn: document.getElementById('share-profile-btn'),
  friendsList: document.getElementById('friends-list'),

  installBtn: document.getElementById('install-app-btn'),
  alertsBtn: document.getElementById('alerts-btn'),
  alertsBtnText: document.getElementById('alerts-btn-text'),
  exportBtn: document.getElementById('export-btn'),
  importBtn: document.getElementById('import-btn'),
  importInput: document.getElementById('import-file-input'),
  langButtons: [...document.querySelectorAll('[data-lang-choice]')],
  speechLangButtons: [...document.querySelectorAll('[data-speech-lang]')],

  viewBoardBtn: document.getElementById('view-board-btn'),
  viewListBtn: document.getElementById('view-list-btn'),
  voiceTaskBtn: document.getElementById('voice-task-btn'),
  newTaskBtn: document.getElementById('new-task-btn'),
  fabVoiceTaskBtn: document.getElementById('fab-voice-task'),
  fabNewTaskBtn: document.getElementById('fab-new-task'),

  voiceDialog: document.getElementById('voice-dialog'),
  voiceDialogClose: document.getElementById('voice-dialog-close'),
  voiceOrb: document.getElementById('voice-orb'),
  voiceStatusText: document.getElementById('voice-status-text'),
  voiceTranscriptInput: document.getElementById('voice-transcript-input'),
  voiceDetectedChips: document.getElementById('voice-detected-chips'),
  voiceEditBtn: document.getElementById('voice-edit-btn'),
  voiceSaveBtn: document.getElementById('voice-save-btn'),

  dictateTitleBtn: document.getElementById('dictate-title-btn'),
  dictateDescBtn: document.getElementById('dictate-desc-btn'),

  statTotal: document.getElementById('stat-total'),
  statTodo: document.getElementById('stat-todo'),
  statProgress: document.getElementById('stat-progress'),
  statDone: document.getElementById('stat-done'),
  statPct: document.getElementById('stat-pct'),
  completionProgress: document.getElementById('completion-progress'),

  searchInput: document.getElementById('search-input'),
  filterVisibility: document.getElementById('filter-visibility'),
  filterPriority: document.getElementById('filter-priority'),
  filterStatus: document.getElementById('filter-status'),
  clearFiltersBtn: document.getElementById('clear-filters-btn'),

  mobileStatusTabs: [...document.querySelectorAll('[data-mobile-tab]')],
  boardView: document.getElementById('board-view'),
  listView: document.getElementById('list-view'),
  tableBody: document.getElementById('table-body'),

  columns: {
    todo: document.getElementById('list-todo'),
    in_progress: document.getElementById('list-in_progress'),
    done: document.getElementById('list-done'),
  },
  boardColEls: {
    todo: document.querySelector('.board-col[data-status="todo"]'),
    in_progress: document.querySelector('.board-col[data-status="in_progress"]'),
    done: document.querySelector('.board-col[data-status="done"]'),
  },
  counts: {
    todo: document.getElementById('count-todo'),
    in_progress: document.getElementById('count-in_progress'),
    done: document.getElementById('count-done'),
  },

  taskDialog: document.getElementById('task-dialog'),
  taskDialogTitle: document.getElementById('task-dialog-title'),
  taskDialogClose: document.getElementById('task-dialog-close'),
  taskForm: document.getElementById('task-form'),
  taskFormError: document.getElementById('task-form-error'),
  taskTitle: document.getElementById('task-title'),
  taskDescription: document.getElementById('task-description'),
  taskStatus: document.getElementById('task-status'),
  taskPriority: document.getElementById('task-priority'),
  taskCategory: document.getElementById('task-category'),
  taskDueDate: document.getElementById('task-due-date'),
  taskRepeat: document.getElementById('task-repeat'),
  taskReminderTime: document.getElementById('task-reminder-time'),
  taskCancelBtn: document.getElementById('task-cancel-btn'),
  taskSaveBtn: document.getElementById('task-save-btn'),

  deleteDialog: document.getElementById('delete-dialog'),
  deleteDialogClose: document.getElementById('delete-dialog-close'),
  deleteDialogBody: document.getElementById('delete-dialog-body'),

  toastRegion: document.getElementById('toast-region'),
  liveAnnouncer: document.getElementById('live-announcer'),
};

const a11y = initAccessibilityEnhancements(el.liveAnnouncer);
initThemeControls();

// Register Service Worker for offline mobile PWA support
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Ignore registration failure on unsupported/non-HTTPS contexts
    });
  });
}

// PWA Install prompt handling (Android Chrome / Edge / Desktop)
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  state.installPromptEvent = event;
  if (el.installBtn) {
    el.installBtn.hidden = false;
  }
});

window.addEventListener('appinstalled', () => {
  state.installPromptEvent = null;
  if (el.installBtn) {
    el.installBtn.hidden = true;
  }
  showToast('TaskFlow installed on your device.', 'success');
});

el.installBtn?.addEventListener('click', async () => {
  if (!state.installPromptEvent) return;
  state.installPromptEvent.prompt();
  const choice = await state.installPromptEvent.userChoice;
  state.installPromptEvent = null;
  el.installBtn.hidden = true;
  if (choice?.outcome === 'accepted') {
    showToast('Installing TaskFlow…', 'success');
  }
});

// Toast Notifications using Popover API
const activeToasts = [];
const supportsPopover = typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype;

function layoutToasts() {
  activeToasts.forEach((toast, idx) => {
    toast.style.setProperty('--toast-index', String(idx));
  });
}

function showToast(message, tone = 'info', duration = 3500) {
  const toast = document.createElement('div');
  toast.className = 'toast-item';
  toast.setAttribute('popover', 'manual');
  toast.dataset.tone = tone;
  toast.setAttribute('role', tone === 'error' ? 'alert' : 'status');

  const text = document.createElement('span');
  text.textContent = message;

  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.className = 'icon-btn';
  dismiss.setAttribute('aria-label', 'Dismiss notification');
  dismiss.textContent = '×';

  let timer = null;
  const remove = () => {
    clearTimeout(timer);
    const idx = activeToasts.indexOf(toast);
    if (idx !== -1) activeToasts.splice(idx, 1);
    if (supportsPopover && toast.matches(':popover-open')) {
      try {
        toast.hidePopover();
      } catch {
        // Ignore
      }
    } else {
      toast.classList.remove(':popover-open');
    }
    toast.remove();
    layoutToasts();
  };

  dismiss.addEventListener('click', remove);
  toast.append(text, dismiss);
  el.toastRegion.append(toast);
  activeToasts.push(toast);
  layoutToasts();

  if (supportsPopover) {
    try {
      toast.showPopover();
    } catch {
      toast.classList.add(':popover-open');
    }
  } else {
    toast.classList.add(':popover-open');
  }

  timer = setTimeout(remove, duration);
}

function isOverdue(task) {
  if (!task.due_date || task.status === 'done') return false;
  const today = new Date().toISOString().slice(0, 10);
  return task.due_date < today;
}

function formatDueDate(dueDate) {
  if (!dueDate) return t('noDueDate');
  const [y, m, d] = dueDate.split('-').map(Number);
  if (!y || !m || !d) return dueDate;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function makeBadge(text, extraClass = '') {
  const span = document.createElement('span');
  span.className = `badge ${extraClass}`.trim();
  span.textContent = text;
  return span;
}

function renderStats(tasks) {
  const total = tasks.length;
  const todo = tasks.filter((t) => t.status === 'todo').length;
  const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
  const done = tasks.filter((t) => t.status === 'done').length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  el.statTotal.textContent = String(total);
  el.statTodo.textContent = String(todo);
  el.statProgress.textContent = String(inProgress);
  el.statDone.textContent = String(done);
  el.statPct.textContent = `${pct}%`;
  el.completionProgress.value = pct;
}

function createTaskCard(task) {
  const li = document.createElement('li');
  li.className = 'task-card-wrap';

  const article = document.createElement('article');
  article.className = 'task-card';
  article.dataset.taskId = task.id;
  article.dataset.priority = task.priority || 'medium';
  const isTouchDevice = window.matchMedia?.('(pointer: coarse)').matches;
  article.draggable = !isTouchDevice;
  if (!isTouchDevice) {
    article.addEventListener('dragstart', (e) => {
      state.dragTaskId = task.id;
      article.classList.add('is-dragging');
      e.dataTransfer?.setData('text/plain', task.id);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
    });
    article.addEventListener('dragend', () => {
      state.dragTaskId = null;
      article.classList.remove('is-dragging');
    });
  }

  const top = document.createElement('div');
  top.className = 'task-card-top';

  const priorityClass =
    task.priority === 'urgent' ? 'badge-urgent' : task.priority === 'high' ? 'badge-high' : '';
  top.append(makeBadge(getPriorityLabel(task.priority), priorityClass));
  top.append(
    makeBadge(
      task.visibility === 'team' ? t('optTeam') : t('optPersonal'),
      task.visibility === 'team' ? 'badge-team' : '',
    ),
  );
  if (task.category) {
    top.append(makeBadge(task.category));
  }
  if (task.repeat && task.repeat !== 'none') {
    top.append(makeBadge(`🔁 ${getRepeatLabel(task.repeat)}`, 'badge-repeat'));
  }
  if (task.reminder_time) {
    top.append(makeBadge(`⏰ ${formatTime12h(task.reminder_time)}`, 'badge-time'));
  }
  if (isOverdue(task)) {
    top.append(makeBadge(t('overdue'), 'badge-overdue'));
  }

  const title = document.createElement('h3');
  title.className = 'task-title';
  title.textContent = task.title;

  const desc = document.createElement('p');
  desc.className = 'task-desc';
  desc.textContent = task.description || t('noDesc');

  const meta = document.createElement('div');
  meta.className = 'task-meta';
  const dueSpan = document.createElement('span');
  dueSpan.textContent = `${t('duePrefix')}: ${formatDueDate(task.due_date)}`;
  meta.append(dueSpan);

  const actions = document.createElement('div');
  actions.className = 'task-actions';

  const moveGroup = document.createElement('div');
  moveGroup.className = 'task-move-group';
  for (const targetStatus of ['todo', 'in_progress', 'done']) {
    if (targetStatus === task.status) continue;
    const moveBtn = document.createElement('button');
    moveBtn.type = 'button';
    moveBtn.className = 'btn btn-secondary btn-sm';
    moveBtn.textContent = `→ ${getStatusLabel(targetStatus)}`;
    moveBtn.addEventListener('click', () => handleStatusMove(task, targetStatus));
    moveGroup.append(moveBtn);
  }

  const crudGroup = document.createElement('div');
  crudGroup.className = 'task-crud-group';

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.className = 'btn btn-ghost btn-sm';
  editBtn.textContent = t('editBtn');
  editBtn.addEventListener('click', () => openEditTaskDialog(task));

  const delBtn = document.createElement('button');
  delBtn.type = 'button';
  delBtn.className = 'btn btn-danger btn-sm';
  delBtn.textContent = t('deleteShortBtn');
  delBtn.addEventListener('click', () => openDeleteDialog(task));

  crudGroup.append(editBtn, delBtn);
  actions.append(moveGroup, crudGroup);

  article.append(top, title, desc, meta, actions);
  li.append(article);
  return li;
}

function renderBoard(tasks) {
  const buckets = { todo: [], in_progress: [], done: [] };
  for (const task of tasks) {
    if (buckets[task.status]) buckets[task.status].push(task);
  }

  for (const status of ['todo', 'in_progress', 'done']) {
    const listEl = el.columns[status];
    const items = buckets[status];
    el.counts[status].textContent = String(items.length);
    listEl.replaceChildren();

    if (items.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'empty-state';
      empty.textContent = t('emptyColumn');
      listEl.append(empty);
    } else {
      for (const task of items) {
        listEl.append(createTaskCard(task));
      }
    }

    const colEl = el.boardColEls[status];
    if (colEl) {
      const showCol = state.mobileTab === 'all' || state.mobileTab === status;
      colEl.dataset.mobileVisible = showCol ? 'true' : 'false';
    }
  }
}

function renderTable(tasks) {
  el.tableBody.replaceChildren();

  if (tasks.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 7;
    td.className = 'empty-state';
    td.textContent = t('emptyTable');
    tr.append(td);
    el.tableBody.append(tr);
    return;
  }

  for (const task of tasks) {
    const tr = document.createElement('tr');

    const titleTd = document.createElement('td');
    const strong = document.createElement('strong');
    strong.textContent = task.title;
    titleTd.append(strong);
    if (task.repeat && task.repeat !== 'none') {
      titleTd.append(' ', makeBadge(`🔁 ${getRepeatLabel(task.repeat)}`, 'badge-repeat'));
    }
    if (task.reminder_time) {
      titleTd.append(' ', makeBadge(`⏰ ${formatTime12h(task.reminder_time)}`, 'badge-time'));
    }

    const statusTd = document.createElement('td');
    const sel = document.createElement('select');
    sel.setAttribute('aria-label', `Status for ${task.title}`);
    for (const val of ['todo', 'in_progress', 'done']) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = getStatusLabel(val);
      opt.selected = task.status === val;
      sel.append(opt);
    }
    sel.addEventListener('change', () => handleStatusMove(task, sel.value));
    statusTd.append(sel);

    const prioTd = document.createElement('td');
    const prioClass =
      task.priority === 'urgent' ? 'badge-urgent' : task.priority === 'high' ? 'badge-high' : '';
    prioTd.append(makeBadge(getPriorityLabel(task.priority), prioClass));

    const visTd = document.createElement('td');
    visTd.append(
      makeBadge(
        task.visibility === 'team' ? t('optTeam') : t('optPersonal'),
        task.visibility === 'team' ? 'badge-team' : '',
      ),
    );

    const catTd = document.createElement('td');
    catTd.textContent = task.category || 'General';

    const dueTd = document.createElement('td');
    dueTd.textContent = formatDueDate(task.due_date);
    if (isOverdue(task)) {
      dueTd.append(' ', makeBadge(t('overdue'), 'badge-overdue'));
    }

    const actTd = document.createElement('td');
    const actWrap = document.createElement('div');
    actWrap.className = 'table-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn btn-ghost btn-sm';
    editBtn.textContent = t('editBtn');
    editBtn.addEventListener('click', () => openEditTaskDialog(task));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-danger btn-sm';
    delBtn.textContent = t('deleteShortBtn');
    delBtn.addEventListener('click', () => openDeleteDialog(task));

    actWrap.append(editBtn, delBtn);
    actTd.append(actWrap);

    tr.append(titleTd, statusTd, prioTd, visTd, catTd, dueTd, actTd);
    el.tableBody.append(tr);
  }
}

function renderWorkspace() {
  renderStats(state.tasks);
  const isBoard = state.viewMode === 'board';
  el.boardView.hidden = !isBoard;
  el.listView.hidden = isBoard;
  el.viewBoardBtn.setAttribute('aria-pressed', isBoard ? 'true' : 'false');
  el.viewListBtn.setAttribute('aria-pressed', !isBoard ? 'true' : 'false');

  for (const btn of el.mobileStatusTabs) {
    btn.setAttribute('aria-pressed', btn.dataset.mobileTab === state.mobileTab ? 'true' : 'false');
  }

  if (isBoard) {
    renderBoard(state.tasks);
  } else {
    renderTable(state.tasks);
  }
}

function refreshTasks() {
  state.tasks = taskStore.list(state.filters);
  renderWorkspace();
}

function handleStatusMove(task, nextStatus) {
  if (task.status === nextStatus) return;
  const updated = taskStore.update(task.id, { status: nextStatus });
  if (updated) {
    let rewardMsg = '';
    if (nextStatus === 'done') {
      const reward = recordTaskCompletion(updated);
      renderHeaderProfile();
      if (reward.pointsEarned > 0) {
        rewardMsg = ` 🔥 +${reward.pointsEarned} pts (${reward.profile.currentStreak}-day streak!)`;
      }
    }
    refreshTasks();
    showToast(`Moved "${updated.title}" to ${getStatusLabel(nextStatus)}.${rewardMsg}`, 'success');
  }
}

// View mode & mobile status tabs
el.viewBoardBtn.addEventListener('click', () => {
  state.viewMode = 'board';
  renderWorkspace();
});

el.viewListBtn.addEventListener('click', () => {
  state.viewMode = 'list';
  renderWorkspace();
});

for (const tab of el.mobileStatusTabs) {
  tab.addEventListener('click', () => {
    state.mobileTab = tab.dataset.mobileTab || 'all';
    state.viewMode = 'board';
    renderWorkspace();
  });
}

// Filters
let searchDebounce = null;
el.searchInput.addEventListener('input', () => {
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(() => {
    state.filters.q = el.searchInput.value.trim();
    refreshTasks();
  }, 150);
});

el.filterVisibility.addEventListener('change', () => {
  state.filters.visibility = el.filterVisibility.value;
  refreshTasks();
});

el.filterPriority.addEventListener('change', () => {
  state.filters.priority = el.filterPriority.value;
  refreshTasks();
});

el.filterStatus.addEventListener('change', () => {
  state.filters.status = el.filterStatus.value;
  refreshTasks();
});

el.clearFiltersBtn.addEventListener('click', () => {
  state.filters = { q: '', visibility: 'all', priority: 'all', status: 'all' };
  el.searchInput.value = '';
  el.filterVisibility.value = 'all';
  el.filterPriority.value = 'all';
  el.filterStatus.value = 'all';
  refreshTasks();
});

// Drag & Drop across Board Columns (desktop)
for (const col of document.querySelectorAll('.board-col')) {
  col.addEventListener('dragover', (e) => {
    if (!state.dragTaskId) return;
    e.preventDefault();
    col.classList.add('drag-over');
  });

  col.addEventListener('dragleave', () => {
    col.classList.remove('drag-over');
  });

  col.addEventListener('drop', (e) => {
    e.preventDefault();
    col.classList.remove('drag-over');
    const taskId = e.dataTransfer?.getData('text/plain') || state.dragTaskId;
    const targetStatus = col.dataset.status;
    if (!taskId || !targetStatus) return;
    const task = state.tasks.find((t) => t.id === taskId);
    if (task) {
      handleStatusMove(task, targetStatus);
    }
  });
}

// Create / Edit Task Dialog
function openCreateTaskDialog() {
  state.editingTaskId = null;
  a11y.resetFormValidation(el.taskForm);
  el.taskFormError.hidden = true;
  el.taskDialogTitle.textContent = t('dialogNewTask');
  el.taskSaveBtn.textContent = t('createTaskBtn');
  el.taskStatus.value = state.mobileTab !== 'all' ? state.mobileTab : 'todo';
  el.taskPriority.value = 'medium';
  el.taskCategory.value = 'General';
  el.taskDueDate.value = '';
  if (el.taskRepeat) el.taskRepeat.value = 'none';
  if (el.taskReminderTime) el.taskReminderTime.value = '';
  el.taskForm.querySelector('input[name="visibility"][value="private"]').checked = true;
  el.taskDialog.showModal();
}

function openEditTaskDialog(task) {
  state.editingTaskId = task.id;
  a11y.resetFormValidation(el.taskForm);
  el.taskFormError.hidden = true;
  el.taskDialogTitle.textContent = t('dialogEditTask');
  el.taskSaveBtn.textContent = t('saveChangesBtn');
  el.taskTitle.value = task.title;
  el.taskDescription.value = task.description || '';
  el.taskStatus.value = task.status;
  el.taskPriority.value = task.priority;
  el.taskCategory.value = task.category || 'General';
  el.taskDueDate.value = task.due_date || '';
  if (el.taskRepeat) el.taskRepeat.value = task.repeat || 'none';
  if (el.taskReminderTime) el.taskReminderTime.value = task.reminder_time || '';
  const visRadio = el.taskForm.querySelector(`input[name="visibility"][value="${task.visibility}"]`);
  if (visRadio) visRadio.checked = true;
  el.taskDialog.showModal();
}

el.newTaskBtn.addEventListener('click', openCreateTaskDialog);
el.fabNewTaskBtn?.addEventListener('click', openCreateTaskDialog);
el.taskDialogClose.addEventListener('click', () => el.taskDialog.close('cancel'));
el.taskCancelBtn.addEventListener('click', () => el.taskDialog.close('cancel'));

el.taskForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  el.taskFormError.hidden = true;
  if (!a11y.triggerInvalidSubmit(el.taskForm)) return;

  const reminderTime = el.taskReminderTime?.value || null;
  const payload = {
    title: el.taskTitle.value.trim(),
    description: el.taskDescription.value.trim(),
    status: el.taskStatus.value,
    priority: el.taskPriority.value,
    category: el.taskCategory.value.trim() || 'General',
    due_date: el.taskDueDate.value || null,
    repeat: el.taskRepeat?.value || 'none',
    reminder_time: reminderTime,
    visibility: el.taskForm.querySelector('input[name="visibility"]:checked')?.value || 'private',
  };

  if (reminderTime && getNotificationState() === 'default') {
    await requestNotificationPermission();
    updateAlertsButton();
  }

  if (state.editingTaskId) {
    const updated = taskStore.update(state.editingTaskId, payload);
    if (updated) {
      if (updated.status === 'done') {
        recordTaskCompletion(updated);
        renderHeaderProfile();
      }
      el.taskDialog.close('saved');
      refreshTasks();
      showToast(`Updated "${updated.title}".`, 'success');
    }
  } else {
    const created = taskStore.create(payload);
    if (created.status === 'done') {
      recordTaskCompletion(created);
      renderHeaderProfile();
    }
    el.taskDialog.close('saved');
    refreshTasks();
    showToast(`Created "${created.title}".`, 'success');
  }
});

// Delete Confirmation Dialog
function openDeleteDialog(task) {
  state.deletingTaskId = task.id;
  el.deleteDialogBody.textContent = `This will permanently remove "${task.title}" from this device.`;
  el.deleteDialog.showModal();
}

el.deleteDialogClose.addEventListener('click', () => {
  state.deletingTaskId = null;
  el.deleteDialog.close('cancel');
});

el.deleteDialog.addEventListener('close', () => {
  const targetId = state.deletingTaskId;
  state.deletingTaskId = null;
  if (el.deleteDialog.returnValue === 'delete' && targetId) {
    taskStore.remove(targetId);
    refreshTasks();
    showToast('Task deleted.', 'info');
  }
});

// Export / Import JSON backup (for moving tasks between phone & laptop)
el.exportBtn?.addEventListener('click', () => {
  const json = taskStore.exportJson();
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `taskflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Exported tasks backup.', 'success');
});

el.importBtn?.addEventListener('click', () => {
  el.importInput?.click();
});

el.importInput?.addEventListener('change', async () => {
  const file = el.importInput.files?.[0];
  el.importInput.value = '';
  if (!file) return;

  try {
    const text = await file.text();
    const count = taskStore.importJson(text);
    refreshTasks();
    showToast(`Imported ${count} tasks.`, 'success');
  } catch (err) {
    showToast(err.message || 'Could not import backup file.', 'error');
  }
});

// Voice Assistant Modal + Inline Field Dictation
let activeDictationTarget = null;

function renderVoiceChips(rawText) {
  if (!el.voiceDetectedChips) return;
  const parsed = parseVoiceTask(rawText);
  el.voiceDetectedChips.replaceChildren();
  if (!rawText.trim()) return;

  if (parsed.detected.length === 0) {
    el.voiceDetectedChips.append(makeBadge('Status: To Do'));
    return;
  }

  for (const label of parsed.detected) {
    el.voiceDetectedChips.append(makeBadge(label, 'badge-team'));
  }
}

const voiceModalController = createVoiceController({
  onStart: () => {
    if (el.voiceOrb) el.voiceOrb.dataset.listening = 'true';
    if (el.voiceStatusText) el.voiceStatusText.textContent = t('voiceListening');
  },
  onTranscript: (text) => {
    if (el.voiceTranscriptInput) {
      el.voiceTranscriptInput.value = text;
      renderVoiceChips(text);
    }
  },
  onEnd: () => {
    if (el.voiceOrb) el.voiceOrb.dataset.listening = 'false';
    if (el.voiceStatusText) {
      el.voiceStatusText.textContent = el.voiceTranscriptInput?.value.trim()
        ? t('voiceReviewHint')
        : t('voiceTapHint');
    }
  },
  onError: (msg) => {
    if (el.voiceOrb) el.voiceOrb.dataset.listening = 'false';
    if (el.voiceStatusText) el.voiceStatusText.textContent = msg;
  },
});

function syncSpeechLangButtons() {
  for (const btn of el.speechLangButtons) {
    btn.setAttribute('aria-pressed', btn.dataset.speechLang === state.speechLang ? 'true' : 'false');
  }
}

for (const btn of el.speechLangButtons) {
  btn.addEventListener('click', () => {
    state.speechLang = btn.dataset.speechLang || 'en-IN';
    syncSpeechLangButtons();
    if (voiceModalController.isListening()) {
      voiceModalController.start({ lang: state.speechLang });
    }
  });
}

function openVoiceDialog() {
  if (!el.voiceDialog) return;
  if (el.voiceTranscriptInput) el.voiceTranscriptInput.value = '';
  renderVoiceChips('');
  syncSpeechLangButtons();
  el.voiceDialog.showModal();

  if (isVoiceSupported()) {
    voiceModalController.start({ lang: state.speechLang });
  } else if (el.voiceStatusText) {
    el.voiceStatusText.textContent =
      'Voice recognition is not supported in this browser—you can type your task below.';
  }
}

el.voiceTaskBtn?.addEventListener('click', openVoiceDialog);
el.fabVoiceTaskBtn?.addEventListener('click', openVoiceDialog);

el.voiceDialogClose?.addEventListener('click', () => {
  voiceModalController.stop();
  el.voiceDialog?.close('cancel');
});

el.voiceDialog?.addEventListener('close', () => {
  voiceModalController.stop();
});

el.voiceOrb?.addEventListener('click', () => {
  if (voiceModalController.isListening()) {
    voiceModalController.stop();
  } else {
    voiceModalController.start({ lang: state.speechLang });
  }
});

el.voiceTranscriptInput?.addEventListener('input', () => {
  renderVoiceChips(el.voiceTranscriptInput.value);
});

el.voiceSaveBtn?.addEventListener('click', async () => {
  const raw = el.voiceTranscriptInput?.value.trim() || '';
  if (!raw) {
    showToast('Speak or type a task first.', 'error');
    el.voiceTranscriptInput?.focus();
    return;
  }

  const parsed = parseVoiceTask(raw);
  const created = taskStore.create({
    title: parsed.title,
    description: '',
    status: parsed.status || (state.mobileTab !== 'all' ? state.mobileTab : 'todo'),
    priority: parsed.priority,
    category: 'General',
    due_date: parsed.due_date,
    repeat: parsed.repeat,
    reminder_time: parsed.reminder_time,
    visibility: parsed.visibility,
  });

  if (parsed.reminder_time && getNotificationState() === 'default') {
    await requestNotificationPermission();
    updateAlertsButton();
  }

  el.voiceDialog?.close('saved');
  refreshTasks();
  showToast(`Created "${created.title}".`, 'success');
});

el.voiceEditBtn?.addEventListener('click', () => {
  const raw = el.voiceTranscriptInput?.value.trim() || '';
  const parsed = parseVoiceTask(raw);
  el.voiceDialog?.close('edit');
  openCreateTaskDialog();
  if (raw) {
    el.taskTitle.value = parsed.title;
    el.taskStatus.value = parsed.status || (state.mobileTab !== 'all' ? state.mobileTab : 'todo');
    el.taskPriority.value = parsed.priority;
    el.taskDueDate.value = parsed.due_date || '';
    if (el.taskRepeat) el.taskRepeat.value = parsed.repeat || 'none';
    if (el.taskReminderTime) el.taskReminderTime.value = parsed.reminder_time || '';
    const visRadio = el.taskForm.querySelector(`input[name="visibility"][value="${parsed.visibility}"]`);
    if (visRadio) visRadio.checked = true;
  }
});

// Inline voice dictation inside the Create/Edit Task dialog
const fieldDictationController = createVoiceController({
  onStart: () => {
    if (activeDictationTarget === 'title') {
      el.dictateTitleBtn?.setAttribute('aria-pressed', 'true');
    } else if (activeDictationTarget === 'description') {
      el.dictateDescBtn?.setAttribute('aria-pressed', 'true');
    }
  },
  onTranscript: (text) => {
    if (activeDictationTarget === 'title') {
      el.taskTitle.value = text.slice(0, 140);
    } else if (activeDictationTarget === 'description') {
      el.taskDescription.value = text.slice(0, 2000);
    }
  },
  onEnd: () => {
    el.dictateTitleBtn?.setAttribute('aria-pressed', 'false');
    el.dictateDescBtn?.setAttribute('aria-pressed', 'false');
    activeDictationTarget = null;
  },
  onError: (msg) => {
    el.dictateTitleBtn?.setAttribute('aria-pressed', 'false');
    el.dictateDescBtn?.setAttribute('aria-pressed', 'false');
    activeDictationTarget = null;
    showToast(msg, 'error');
  },
});

function toggleFieldDictation(target) {
  if (!isVoiceSupported()) {
    showToast('Voice dictation is not supported in this browser—type normally.', 'error');
    return;
  }
  if (fieldDictationController.isListening() && activeDictationTarget === target) {
    fieldDictationController.stop();
    return;
  }
  activeDictationTarget = target;
  fieldDictationController.start({ lang: state.speechLang });
}

el.dictateTitleBtn?.addEventListener('click', () => toggleFieldDictation('title'));
el.dictateDescBtn?.addEventListener('click', () => toggleFieldDictation('description'));
el.taskDialog?.addEventListener('close', () => {
  fieldDictationController.stop();
});

// Notification Alerts button & scheduler
function updateAlertsButton() {
  if (!el.alertsBtn || !el.alertsBtnText) return;
  const perm = getNotificationState();
  el.alertsBtn.dataset.state = perm;
  if (perm === 'granted') {
    el.alertsBtnText.textContent = t('alertsOn');
  } else if (perm === 'denied') {
    el.alertsBtnText.textContent = t('alertsBlocked');
  } else {
    el.alertsBtnText.textContent = t('alertsEnable');
  }
}

el.alertsBtn?.addEventListener('click', async () => {
  const perm = await requestNotificationPermission();
  updateAlertsButton();
  if (perm === 'granted') {
    showToast('Task reminder notifications enabled!', 'success');
  } else if (perm === 'denied') {
    showToast('Notifications blocked in browser settings.', 'error');
  } else if (perm === 'unsupported') {
    showToast('System notifications not supported here—in-app alerts will still show.', 'info');
  }
});

// Language Switcher (English / Tamil)
for (const btn of el.langButtons) {
  btn.addEventListener('click', () => {
    const nextLang = setLang(btn.dataset.langChoice || 'en');
    state.speechLang = nextLang === 'ta' ? 'ta-IN' : 'en-IN';
    applyTranslations();
    updateAlertsButton();
    renderWorkspace();
  });
}

// Start recurring/scheduled time reminder scheduler
startReminderScheduler({
  onInAppAlert: (task, timeLabel) => {
    showToast(`⏰ ${task.title} (${timeLabel})`, 'info', 8000);
  },
  onTasksChanged: () => {
    refreshTasks();
  },
});

// Profile, Streaks & Friends Leaderboard
function renderHeaderProfile() {
  const profile = loadProfile();
  if (el.headerStreak) el.headerStreak.textContent = String(profile.currentStreak);
  if (el.headerPoints) el.headerPoints.textContent = String(profile.points);
}

function renderProfileDialog(highlightedFriend = null) {
  const profile = loadProfile();
  const level = getLevelInfo(profile.points);

  if (el.profileAvatar) {
    el.profileAvatar.textContent = (profile.name || 'Y').trim().charAt(0).toUpperCase();
  }
  if (el.profileDisplayName) el.profileDisplayName.textContent = profile.name;
  if (el.profileLevelBadge) {
    el.profileLevelBadge.textContent = `${level.emoji} Lv ${level.level} · ${level.title}`;
  }
  if (el.profileStreakVal) el.profileStreakVal.textContent = String(profile.currentStreak);
  if (el.profileBestVal) el.profileBestVal.textContent = String(profile.bestStreak);
  if (el.profilePointsVal) el.profilePointsVal.textContent = String(profile.points);
  if (el.profileCompletedVal) el.profileCompletedVal.textContent = String(profile.totalCompleted);
  if (el.profileNameInput) el.profileNameInput.value = profile.name;
  if (el.profileBioInput) el.profileBioInput.value = profile.bio || '';

  if (el.friendHighlightBanner) {
    if (highlightedFriend) {
      el.friendHighlightBanner.textContent = `👋 ${highlightedFriend.name}: 🔥 ${highlightedFriend.currentStreak}-day streak · ⭐ ${highlightedFriend.points} pts (${highlightedFriend.bio || 'TaskFlow'})`;
      el.friendHighlightBanner.hidden = false;
    } else {
      el.friendHighlightBanner.hidden = true;
    }
  }

  if (el.friendsList) {
    const friends = loadFriends();
    el.friendsList.replaceChildren();

    const combined = [
      {
        id: '__me__',
        name: `${profile.name} (You)`,
        bio: profile.bio,
        points: profile.points,
        currentStreak: profile.currentStreak,
        isMe: true,
      },
      ...friends.map((f) => ({ ...f, isMe: false })),
    ].sort((a, b) => b.points - a.points || b.currentStreak - a.currentStreak);

    if (friends.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'empty-state';
      empty.textContent = t('friendsEmpty');
      el.friendsList.append(empty);
    } else {
      for (const entry of combined) {
        const li = document.createElement('li');
        li.className = `friend-row${entry.isMe ? ' is-me' : ''}`;

        const info = document.createElement('div');
        info.className = 'friend-info';
        const strong = document.createElement('strong');
        strong.textContent = entry.name;
        const bio = document.createElement('span');
        bio.className = 'friend-bio';
        bio.textContent = entry.bio || 'TaskFlow';
        info.append(strong, bio);

        const scores = document.createElement('div');
        scores.className = 'friend-scores';
        const streakSpan = document.createElement('span');
        streakSpan.textContent = `🔥 ${entry.currentStreak}`;
        const ptsSpan = document.createElement('span');
        ptsSpan.textContent = `⭐ ${entry.points}`;
        scores.append(streakSpan, ptsSpan);

        if (!entry.isMe) {
          const rmBtn = document.createElement('button');
          rmBtn.type = 'button';
          rmBtn.className = 'icon-btn';
          rmBtn.setAttribute('aria-label', `Remove ${entry.name}`);
          rmBtn.textContent = '×';
          rmBtn.addEventListener('click', () => {
            removeFriend(entry.id);
            renderProfileDialog();
          });
          scores.append(rmBtn);
        }

        li.append(info, scores);
        el.friendsList.append(li);
      }
    }
  }
}

el.profileBtn?.addEventListener('click', () => {
  renderProfileDialog();
  el.profileDialog?.showModal();
});

el.profileDialogClose?.addEventListener('click', () => {
  el.profileDialog?.close('cancel');
});

el.profileForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  updateProfileDetails({
    name: el.profileNameInput?.value,
    bio: el.profileBioInput?.value,
  });
  renderHeaderProfile();
  renderProfileDialog();
  showToast('Profile saved.', 'success');
});

el.shareProfileBtn?.addEventListener('click', async () => {
  const profile = updateProfileDetails({
    name: el.profileNameInput?.value,
    bio: el.profileBioInput?.value,
  });
  renderHeaderProfile();
  const shareUrl = buildProfileShareUrl(profile);
  const shareText = `Check out my TaskFlow streak! 🔥 ${profile.currentStreak}-day streak · ⭐ ${profile.points} pts`;

  if (navigator.share) {
    try {
      await navigator.share({
        title: `${profile.name}'s TaskFlow Streak`,
        text: shareText,
        url: shareUrl,
      });
      return;
    } catch {
      // Fall back to clipboard copy
    }
  }

  try {
    await navigator.clipboard.writeText(shareUrl);
    showToast('Profile link copied! Send it to your friends.', 'success');
  } catch {
    showToast('Copy this link from your address bar after sharing.', 'info');
  }
});

// Sync if changed in another tab on the same browser
window.addEventListener('storage', (event) => {
  if (event.key === 'taskflow.tasks.v1') {
    refreshTasks();
  } else if (event.key === 'taskflow.profile.v1') {
    renderHeaderProfile();
  }
});

applyTranslations();
updateAlertsButton();
renderHeaderProfile();
refreshTasks();

const incomingFriend = decodeFriendFromUrl();
if (incomingFriend) {
  saveFriend(incomingFriend);
  const cleanUrl = `${window.location.pathname}${window.location.hash}`;
  window.history.replaceState({}, '', cleanUrl);
  renderProfileDialog(incomingFriend);
  el.profileDialog?.showModal();
}
