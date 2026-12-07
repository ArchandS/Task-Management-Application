import { WebSocketServer } from 'ws';
import { COOKIE_NAME, parseCookies, verifySessionToken } from './auth.js';

/**
 * Attach a secure WebSocket server to the HTTP server using noServer mode.
 * Validates Origin header on upgrade and authenticates using the HttpOnly session cookie.
 *
 * @param {import('node:http').Server} httpServer
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {string} secret
 * @param {{ allowedOrigins?: Set<string> }} [options]
 */
export function attachWebSocketServer(httpServer, db, secret, options = {}) {
  const wss = new WebSocketServer({ noServer: true });
  const clients = new Set();

  function isOriginAllowed(req) {
    const origin = req.headers.origin;
    if (!origin) return false;

    if (options.allowedOrigins && options.allowedOrigins.has(origin)) {
      return true;
    }

    const host = req.headers.host;
    if (!host) return false;
    return origin === `http://${host}` || origin === `https://${host}`;
  }

  httpServer.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {});

    let pathname = '/';
    try {
      pathname = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`).pathname;
    } catch {
      socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
      return;
    }

    if (pathname !== '/ws') {
      socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
      return;
    }

    if (!isOriginAllowed(req)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
      return;
    }

    const cookies = parseCookies(req.headers.cookie);
    const verified = verifySessionToken(db, secret, cookies[COOKIE_NAME]);
    if (!verified) {
      socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req, verified);
    });
  });

  wss.on('connection', (ws, _req, verified) => {
    const client = {
      ws,
      user: verified.user,
      sessionId: verified.sessionId,
      isAlive: true,
    };
    clients.add(client);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg?.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        }
      } catch {
        // Ignore malformed client messages
      }
    });

    ws.on('close', () => {
      clients.delete(client);
    });

    ws.send(
      JSON.stringify({
        type: 'connected',
        userId: client.user.id,
        activeConnections: clients.size,
      }),
    );
  });

  const heartbeat = setInterval(() => {
    for (const client of clients) {
      if (!client.isAlive) {
        clients.delete(client);
        client.ws.terminate();
        continue;
      }
      client.isAlive = false;
      client.ws.ping();
    }
  }, 30_000);
  heartbeat.unref();

  function sendToClient(client, payload) {
    if (client.ws.readyState === 1) {
      client.ws.send(JSON.stringify(payload));
    }
  }

  /**
   * Broadcast task mutations to authorized connected clients.
   * Handles visibility transitions (team <-> private) cleanly.
   */
  function broadcastTaskMutation(eventType, task, { previousVisibility = null, actorName = '' } = {}) {
    const ts = new Date().toISOString();

    for (const client of clients) {
      const isOwner = client.user.id === task.user_id;

      if (eventType === 'task:created') {
        if (task.visibility === 'team' || isOwner) {
          sendToClient(client, { type: 'task:created', task, actorName, ts });
        }
        continue;
      }

      if (eventType === 'task:deleted') {
        if (task.visibility === 'team' || isOwner) {
          sendToClient(client, { type: 'task:deleted', taskId: task.id, task, actorName, ts });
        }
        continue;
      }

      if (eventType === 'task:updated') {
        if (previousVisibility === 'team' && task.visibility === 'private' && !isOwner) {
          sendToClient(client, { type: 'task:deleted', taskId: task.id, task, actorName, ts });
        } else if (previousVisibility === 'private' && task.visibility === 'team' && !isOwner) {
          sendToClient(client, { type: 'task:created', task, actorName, ts });
        } else if (task.visibility === 'team' || isOwner) {
          sendToClient(client, { type: 'task:updated', task, actorName, ts });
        }
      }
    }
  }

  function closeAll() {
    clearInterval(heartbeat);
    for (const client of clients) {
      client.ws.close(1001, 'Server shutting down');
    }
    clients.clear();
    wss.close();
  }

  return {
    wss,
    broadcastTaskMutation,
    closeAll,
    getConnectionCount: () => clients.size,
  };
}
