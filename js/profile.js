import { getTodayIso } from './storage.js';

const PROFILE_KEY = 'taskflow.profile.v1';
const FRIENDS_KEY = 'taskflow.friends.v1';

function getYesterdayIso() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function defaultProfile() {
  return {
    name: 'You',
    bio: 'Building daily habits with TaskFlow',
    points: 0,
    currentStreak: 0,
    bestStreak: 0,
    lastActiveDate: null,
    totalCompleted: 0,
    rewardedDate: null,
    rewardedIds: [],
  };
}

export function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return defaultProfile();
    const parsed = JSON.parse(raw);
    const today = getTodayIso();
    const yesterday = getYesterdayIso();

    let currentStreak = Number(parsed.currentStreak) || 0;
    const lastActive = parsed.lastActiveDate || null;
    if (lastActive && lastActive !== today && lastActive !== yesterday) {
      currentStreak = 0;
    }

    return {
      ...defaultProfile(),
      ...parsed,
      points: Math.max(0, Number(parsed.points) || 0),
      currentStreak,
      bestStreak: Math.max(currentStreak, Number(parsed.bestStreak) || 0),
      totalCompleted: Math.max(0, Number(parsed.totalCompleted) || 0),
      rewardedIds: Array.isArray(parsed.rewardedIds) ? parsed.rewardedIds : [],
    };
  } catch {
    return defaultProfile();
  }
}

export function saveProfile(profile) {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

export function updateProfileDetails({ name, bio }) {
  const profile = loadProfile();
  profile.name = String(name || '').trim().slice(0, 40) || 'You';
  profile.bio = String(bio || '').trim().slice(0, 100);
  saveProfile(profile);
  return profile;
}

export function getLevelInfo(points) {
  if (points >= 500) return { level: 5, title: 'Legend', emoji: '👑' };
  if (points >= 250) return { level: 4, title: 'Master', emoji: '🚀' };
  if (points >= 120) return { level: 3, title: 'On Fire', emoji: '🔥' };
  if (points >= 40) return { level: 2, title: 'Consistent', emoji: '⚡' };
  return { level: 1, title: 'Starter', emoji: '🌱' };
}

/**
 * Award points and update daily streak when a task is completed.
 * Prevents duplicate point farming on the same task in the same day.
 */
export function recordTaskCompletion(task) {
  const profile = loadProfile();
  const today = getTodayIso();
  const yesterday = getYesterdayIso();

  if (profile.rewardedDate !== today) {
    profile.rewardedDate = today;
    profile.rewardedIds = [];
  }

  if (profile.rewardedIds.includes(task.id)) {
    return { pointsEarned: 0, streakUpdated: false, profile };
  }

  const isRoutine = task.repeat && task.repeat !== 'none';
  const priorityBonus = task.priority === 'urgent' || task.priority === 'high' ? 5 : 0;
  const pointsEarned = (isRoutine ? 20 : 10) + priorityBonus;

  let streakUpdated = false;
  if (profile.lastActiveDate !== today) {
    if (profile.lastActiveDate === yesterday) {
      profile.currentStreak += 1;
    } else {
      profile.currentStreak = 1;
    }
    profile.lastActiveDate = today;
    streakUpdated = true;
  }

  profile.bestStreak = Math.max(profile.bestStreak, profile.currentStreak);
  profile.points += pointsEarned;
  profile.totalCompleted += 1;
  profile.rewardedIds.push(task.id);

  saveProfile(profile);
  return { pointsEarned, streakUpdated, profile };
}

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64) {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function buildProfileShareUrl(profile) {
  const payload = {
    n: profile.name,
    b: profile.bio,
    p: profile.points,
    s: profile.currentStreak,
    bs: profile.bestStreak,
    c: profile.totalCompleted,
    u: new Date().toISOString().slice(0, 10),
  };
  const encoded = toBase64Url(JSON.stringify(payload));
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('friend', encoded);
  return url.toString();
}

export function decodeFriendFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('friend');
    if (!raw) return null;
    const data = JSON.parse(fromBase64Url(raw));
    if (!data || typeof data.n !== 'string') return null;

    return {
      name: String(data.n).trim().slice(0, 40) || 'Friend',
      bio: String(data.b || '').trim().slice(0, 100),
      points: Math.max(0, Number(data.p) || 0),
      currentStreak: Math.max(0, Number(data.s) || 0),
      bestStreak: Math.max(0, Number(data.bs) || 0),
      totalCompleted: Math.max(0, Number(data.c) || 0),
      updatedAt: typeof data.u === 'string' ? data.u : getTodayIso(),
    };
  } catch {
    return null;
  }
}

export function loadFriends() {
  try {
    const raw = localStorage.getItem(FRIENDS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveFriend(friend) {
  const friends = loadFriends();
  const key = friend.name.trim().toLowerCase();
  const idx = friends.findIndex((f) => f.name.trim().toLowerCase() === key);
  const entry = {
    id: idx !== -1 ? friends[idx].id : `friend-${Date.now()}`,
    ...friend,
  };
  if (idx !== -1) {
    friends[idx] = entry;
  } else {
    friends.push(entry);
  }
  localStorage.setItem(FRIENDS_KEY, JSON.stringify(friends));
  return friends;
}

export function removeFriend(friendId) {
  const next = loadFriends().filter((f) => f.id !== friendId);
  localStorage.setItem(FRIENDS_KEY, JSON.stringify(next));
  return next;
}
