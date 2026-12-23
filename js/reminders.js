import { getTodayIso, isScheduledForToday, loadAllTasks, taskStore } from './storage.js';

function getCurrentHHMM() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function formatTime12h(hhmm) {
  if (!/^\d{2}:\d{2}$/.test(hhmm || '')) return '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${mStr} ${period}`;
}

export function getNotificationState() {
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission; // 'default' | 'granted' | 'denied'
}

export async function requestNotificationPermission() {
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

async function showSystemNotification(title, body, tag) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;

  const options = {
    body,
    icon: './icon.svg',
    badge: './icon.svg',
    tag,
    renotify: true,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return;
      }
    }
    new Notification(title, options);
  } catch {
    // Fallback handled by in-app alert
  }
}

export function startReminderScheduler({ onInAppAlert, onTasksChanged } = {}) {
  let timer = null;

  async function checkReminders() {
    const today = getTodayIso();
    const nowHHMM = getCurrentHHMM();
    const tasks = loadAllTasks();
    let refreshed = false;

    for (const task of tasks) {
      if (!task.reminder_time) continue;
      if (task.status === 'done') continue;
      if (task.last_notified_date === today) continue;
      if (!isScheduledForToday(task, today)) continue;
      if (task.repeat === 'none' && task.due_date && task.due_date > today) continue;

      if (nowHHMM >= task.reminder_time) {
        taskStore.markNotifiedToday(task.id, today);
        refreshed = true;

        const timeLabel = formatTime12h(task.reminder_time);
        const body = task.repeat !== 'none'
          ? `Regular task reminder (${timeLabel})`
          : `Scheduled reminder (${timeLabel})`;

        await showSystemNotification(`⏰ ${task.title}`, body, `taskflow-${task.id}-${today}`);
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate([150, 80, 150]);
        }
        onInAppAlert?.(task, timeLabel);
      }
    }

    if (refreshed) {
      onTasksChanged?.();
    }
  }

  checkReminders();
  timer = setInterval(checkReminders, 20_000);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkReminders();
    }
  });

  return {
    checkNow: checkReminders,
    stop() {
      if (timer) clearInterval(timer);
    },
  };
}
