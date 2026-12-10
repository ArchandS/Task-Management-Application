import crypto from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { attachAuthUser, hashPassword } from './auth.js';
import { getOrCreateSessionSecret, initDatabase, seedDemoDataIfEmpty } from './db.js';
import { createAuthRouter } from './routes/auth.js';
import { createTasksRouter } from './routes/tasks.js';
import { attachWebSocketServer } from './ws.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');

const THEME_INIT_SCRIPT =
  "try{document.querySelector('meta[name=\"color-scheme\"]').content=localStorage.getItem('color-scheme')??'light dark';}catch{}";
const THEME_INIT_HASH = crypto.createHash('sha256').update(THEME_INIT_SCRIPT).digest('base64');

/**
 * Parse comma-separated allowed WebSocket origins from an env string.
 * @param {string | undefined} raw
 * @returns {Set<string> | undefined}
 */
function parseAllowedOrigins(raw) {
  if (!raw) return undefined;
  const origins = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return origins.length > 0 ? new Set(origins) : undefined;
}

/**
 * List non-internal IPv4 URLs so users can open TaskFlow from phones and other laptops on the same LAN.
 * @param {number} port
 * @returns {string[]}
 */
export function getLanUrls(port) {
  const urls = [];
  const interfaces = os.networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal) {
        urls.push(`http://${entry.address}:${port}`);
      }
    }
  }
  return urls;
}

/**
 * Create configured HTTP server, Express app, SQLite DB, and WebSocket hub.
 * @param {{ dbPath?: string, seedDemo?: boolean, allowedOrigins?: Set<string> }} [options]
 */
export function createApp(options = {}) {
  const dbPath = options.dbPath ?? process.env.DB_PATH;
  const allowedOrigins = options.allowedOrigins ?? parseAllowedOrigins(process.env.ALLOWED_ORIGINS);

  const db = initDatabase(dbPath);
  const secret = getOrCreateSessionSecret(db);

  if (options.seedDemo !== false) {
    seedDemoDataIfEmpty(db, hashPassword);
  }

  const app = express();
  const server = http.createServer(app);
  const wsHub = attachWebSocketServer(server, db, secret, {
    allowedOrigins,
  });

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        `script-src 'self' 'sha256-${THEME_INIT_HASH}'`,
        "style-src 'self'",
        "img-src 'self' data:",
        "connect-src 'self' ws: wss:",
        "object-src 'none'",
        "base-uri 'none'",
        "frame-ancestors 'none'",
        "form-action 'self'",
      ].join('; '),
    );
    next();
  });

  app.use(attachAuthUser(db, secret));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      wsConnections: wsHub.getConnectionCount(),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', createAuthRouter(db, secret));
  app.use('/api/tasks', createTasksRouter(db, wsHub));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.get('/favicon.ico', (_req, res) => {
    res.status(204).end();
  });

  app.use(express.static(PUBLIC_DIR));

  app.use((_req, res) => {
    res.sendFile('index.html', { root: PUBLIC_DIR });
  });

  app.use((err, _req, res, _next) => {
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Malformed JSON request body.' });
    }
    console.error('Unhandled server error:', err);
    return res.status(500).json({ error: 'Internal server error.' });
  });

  function close() {
    wsHub.closeAll();
    server.close();
    db.close();
  }

  return { app, server, db, wsHub, close };
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST?.trim() || undefined;
  const instance = createApp();

  const onListening = () => {
    const addr = instance.server.address();
    const actualPort = typeof addr === 'object' && addr ? addr.port : port;
    const isWildcard = !host || host === '0.0.0.0' || host === '::';

    if (!isWildcard) {
      console.log(`TaskFlow server listening on http://${host}:${actualPort}`);
      return;
    }

    console.log('TaskFlow server listening:');
    console.log(`  Local:   http://localhost:${actualPort}`);
    const lanUrls = getLanUrls(actualPort);
    for (const url of lanUrls) {
      console.log(`  Network: ${url}`);
    }
  };

  if (host) {
    instance.server.listen(port, host, onListening);
  } else {
    instance.server.listen(port, onListening);
  }
}
