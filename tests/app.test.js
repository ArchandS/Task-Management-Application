import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createApp } from '../server/index.js';
import { hashPassword } from '../server/auth.js';

let instance;
let baseUrl;
let wsUrl;

function extractCookie(res) {
  const raw = res.headers.get('set-cookie');
  assert.ok(raw, 'Expected Set-Cookie header');
  return raw.split(';')[0];
}

async function apiFetch(path, { method = 'GET', body, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { res, data };
}

function connectWs({ cookie, origin = baseUrl } = {}) {
  return new Promise((resolve, reject) => {
    const headers = {};
    if (cookie) headers.Cookie = cookie;
    if (origin) headers.Origin = origin;

    const ws = new WebSocket(wsUrl, { headers });
    const messages = [];

    ws.on('message', (buf) => {
      messages.push(JSON.parse(buf.toString()));
    });
    ws.once('open', () => resolve({ ws, messages }));
    ws.once('unexpected-response', (_req, res) => {
      reject(new Error(`WS HTTP ${res.statusCode}`));
    });
    ws.once('error', (err) => reject(err));
  });
}

function waitForMessage(messages, predicate, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const timer = setInterval(() => {
      const match = messages.find(predicate);
      if (match) {
        clearInterval(timer);
        resolve(match);
      } else if (Date.now() - start > timeoutMs) {
        clearInterval(timer);
        reject(new Error('Timed out waiting for WebSocket message'));
      }
    }, 15);
  });
}

describe('TaskFlow full-stack integration suite', () => {
  before(async () => {
    instance = createApp({ dbPath: ':memory:', seedDemo: false });
    await new Promise((resolve) => {
      instance.server.listen(0, '127.0.0.1', resolve);
    });
    const addr = instance.server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
    wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    const now = new Date().toISOString();
    instance.db
      .prepare('INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run('admin-1', 'Admin User', 'admin@taskflow.dev', hashPassword('Admin!1234'), 'admin', now);
  });

  after(() => {
    instance.close();
  });

  it('rejects unauthenticated access to protected routes', async () => {
    const me = await apiFetch('/api/auth/me');
    assert.equal(me.res.status, 401);

    const tasks = await apiFetch('/api/tasks');
    assert.equal(tasks.res.status, 401);
  });

  it('supports registration, validation, login, and session revocation on logout', async () => {
    const weak = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: { name: 'Bad Pass', email: 'bad@example.com', password: 'weak' },
    });
    assert.equal(weak.res.status, 400);

    const reg = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: { name: 'Alice Member', email: 'alice@example.com', password: 'Password!1' },
    });
    assert.equal(reg.res.status, 201);
    assert.equal(reg.data.user.role, 'member');
    const setCookieHeader = reg.res.headers.get('set-cookie');
    assert.match(setCookieHeader, /HttpOnly/i);
    assert.match(setCookieHeader, /SameSite=Lax/i);

    const cookie = extractCookie(reg.res);
    const me = await apiFetch('/api/auth/me', { cookie });
    assert.equal(me.res.status, 200);
    assert.equal(me.data.user.email, 'alice@example.com');

    const dup = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: { name: 'Alice 2', email: 'alice@example.com', password: 'Password!1' },
    });
    assert.equal(dup.res.status, 409);

    const logout = await apiFetch('/api/auth/logout', { method: 'POST', cookie });
    assert.equal(logout.res.status, 200);

    const meAfterLogout = await apiFetch('/api/auth/me', { cookie });
    assert.equal(meAfterLogout.res.status, 401);
  });

  it('enforces CRUD, filtering, and role/ownership authorization', async () => {
    const aliceLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email: 'alice@example.com', password: 'Password!1' },
    });
    assert.equal(aliceLogin.res.status, 200);
    const aliceCookie = extractCookie(aliceLogin.res);

    const bobReg = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: { name: 'Bob Member', email: 'bob@example.com', password: 'Password!1' },
    });
    assert.equal(bobReg.res.status, 201);
    const bobCookie = extractCookie(bobReg.res);

    const adminLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@taskflow.dev', password: 'Admin!1234' },
    });
    assert.equal(adminLogin.res.status, 200);
    const adminCookie = extractCookie(adminLogin.res);

    // Alice creates a private task and a team task
    const privCreate = await apiFetch('/api/tasks', {
      method: 'POST',
      cookie: aliceCookie,
      body: { title: 'Alice Private Secret', priority: 'high', visibility: 'private', category: 'Personal' },
    });
    assert.equal(privCreate.res.status, 201);
    const privId = privCreate.data.task.id;

    const teamCreate = await apiFetch('/api/tasks', {
      method: 'POST',
      cookie: aliceCookie,
      body: { title: 'Team Sprint Task', priority: 'urgent', visibility: 'team', category: 'Backend' },
    });
    assert.equal(teamCreate.res.status, 201);
    const teamId = teamCreate.data.task.id;

    // Bob sees the team task, NOT Alice's private task
    const bobList = await apiFetch('/api/tasks?q=Team', { cookie: bobCookie });
    assert.equal(bobList.res.status, 200);
    assert.equal(bobList.data.tasks.length, 1);
    assert.equal(bobList.data.tasks[0].id, teamId);

    const bobReadPriv = await apiFetch(`/api/tasks/${privId}`, { cookie: bobCookie });
    assert.equal(bobReadPriv.res.status, 403);

    const bobEditTeam = await apiFetch(`/api/tasks/${teamId}`, {
      method: 'PATCH',
      cookie: bobCookie,
      body: { status: 'done' },
    });
    assert.equal(bobEditTeam.res.status, 403);

    // Admin CANNOT view or modify Alice's private task, CAN moderate team task
    const adminReadPriv = await apiFetch(`/api/tasks/${privId}`, { cookie: adminCookie });
    assert.equal(adminReadPriv.res.status, 403);

    const adminEditTeam = await apiFetch(`/api/tasks/${teamId}`, {
      method: 'PATCH',
      cookie: adminCookie,
      body: { status: 'in_progress' },
    });
    assert.equal(adminEditTeam.res.status, 200);
    assert.equal(adminEditTeam.data.task.status, 'in_progress');

    // Alice updates and deletes her private task
    const alicePatch = await apiFetch(`/api/tasks/${privId}`, {
      method: 'PATCH',
      cookie: aliceCookie,
      body: { status: 'done', title: 'Alice Updated Secret' },
    });
    assert.equal(alicePatch.res.status, 200);
    assert.equal(alicePatch.data.task.title, 'Alice Updated Secret');

    const aliceDelete = await apiFetch(`/api/tasks/${privId}`, {
      method: 'DELETE',
      cookie: aliceCookie,
    });
    assert.equal(aliceDelete.res.status, 200);

    const afterDelete = await apiFetch(`/api/tasks/${privId}`, { cookie: aliceCookie });
    assert.equal(afterDelete.res.status, 404);
  });

  it('validates WebSocket origin/auth and broadcasts authorized task events in real time', async () => {
    const aliceLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email: 'alice@example.com', password: 'Password!1' },
    });
    const aliceCookie = extractCookie(aliceLogin.res);

    const bobLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email: 'bob@example.com', password: 'Password!1' },
    });
    const bobCookie = extractCookie(bobLogin.res);

    // Unauthenticated WS rejected
    await assert.rejects(() => connectWs({ origin: baseUrl }), /WS HTTP 401/);

    // Untrusted origin WS rejected
    await assert.rejects(
      () => connectWs({ cookie: aliceCookie, origin: 'https://evil.example' }),
      /WS HTTP 403/,
    );

    const bobConn = await connectWs({ cookie: bobCookie });
    try {
      await waitForMessage(bobConn.messages, (m) => m.type === 'connected');

      // Alice creates a private task -> Bob must NOT receive it
      await apiFetch('/api/tasks', {
        method: 'POST',
        cookie: aliceCookie,
        body: { title: 'Hidden Private WS Task', visibility: 'private' },
      });

      // Alice creates a team task -> Bob MUST receive task:created
      const teamRes = await apiFetch('/api/tasks', {
        method: 'POST',
        cookie: aliceCookie,
        body: { title: 'Live Team WS Task', visibility: 'team' },
      });
      const createdMsg = await waitForMessage(
        bobConn.messages,
        (m) => m.type === 'task:created' && m.task.id === teamRes.data.task.id,
      );
      assert.equal(createdMsg.task.title, 'Live Team WS Task');
      assert.equal(
        bobConn.messages.some((m) => m.task?.title === 'Hidden Private WS Task'),
        false,
      );

      // Alice updates team task -> Bob receives task:updated
      await apiFetch(`/api/tasks/${teamRes.data.task.id}`, {
        method: 'PATCH',
        cookie: aliceCookie,
        body: { status: 'done' },
      });
      const updatedMsg = await waitForMessage(
        bobConn.messages,
        (m) => m.type === 'task:updated' && m.task.id === teamRes.data.task.id && m.task.status === 'done',
      );
      assert.equal(updatedMsg.task.status, 'done');

      // Alice deletes team task -> Bob receives task:deleted
      await apiFetch(`/api/tasks/${teamRes.data.task.id}`, {
        method: 'DELETE',
        cookie: aliceCookie,
      });
      const deletedMsg = await waitForMessage(
        bobConn.messages,
        (m) => m.type === 'task:deleted' && m.taskId === teamRes.data.task.id,
      );
      assert.equal(deletedMsg.taskId, teamRes.data.task.id);
    } finally {
      bobConn.ws.close();
    }
  });
});
