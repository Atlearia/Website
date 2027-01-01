import express, { type ErrorRequestHandler } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import apiRouter from './routes.js';
import adminRouter from './adminRoutes.js';
import guestbookRouter from './guestbookRoutes.js';
import visitorLogRouter from './visitorRoutes.js';
import pool from './db.js';
import { applySchema, checkGuestbook } from './schema.js';
import { setTimeout as sleep } from 'node:timers/promises';
import { ensureIpHashKey, getHashedClientIp } from './ipHash.js';
import { runRetentionCleanup, scheduleRetentionCleanup } from './retention.js';

dotenv.config();

// crash immediately if IP_HASH_KEY is missing
ensureIpHashKey();

const app = express();
const PORT = parseInt(process.env.PORT || '3001', 10);

// Trust the immediate proxy on Render. Local connections default to the socket.
const trustProxy = process.env.TRUST_PROXY ?? (process.env.RENDER === 'true' ? '1' : '0');
app.set(
  'trust proxy',
  trustProxy === 'true' ? 1
    : trustProxy === 'false' ? false
    : /^\d+$/.test(trustProxy) ? parseInt(trustProxy, 10)
    : trustProxy,
);

// security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
    },
  },
  crossOriginEmbedderPolicy: false,
  hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
}));
app.disable('x-powered-by');

// CORS
const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim());

app.use(
  cors({
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }),
);

app.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// rate limits
const generalLimiter = rateLimit({
  windowMs: 60_000,
  max: 100,
  keyGenerator: getHashedClientIp,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
});

const attemptLimiter = rateLimit({
  windowMs: 60_000,
  max: 30,
  keyGenerator: getHashedClientIp,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts submitted. Slow down!' },
});

const registerLimiter = rateLimit({
  windowMs: 60_000,
  max: 5,
  keyGenerator: getHashedClientIp,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many registrations. Try again later.' },
});

const guestbookLimiter = rateLimit({
  windowMs: 10 * 60_000,
  max: 3,
  keyGenerator: getHashedClientIp,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many messages. Try again in a few minutes.' },
});

const visitorBeaconLimiter = rateLimit({
  windowMs: 60_000,
  max: 6,
  keyGenerator: getHashedClientIp,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests.' },
});

let migrated = false;

export async function initializeDatabase() {
  let delay = 2_000;
  while (!migrated) {
    try {
      await applySchema();
      migrated = true;
      console.log('Migration complete');
    } catch {
      // Never log a driver error, which may contain the connection details.
      console.error(`Database migration failed. Retrying in ${delay / 1000}s.`);
      await sleep(delay);
      delay = Math.min(delay * 2, 60_000);
    }
  }
}

app.use('/api', generalLimiter);
app.use('/api', (_req, res, next) => {
  if (migrated) return next();
  res.status(503).json({ error: 'Service unavailable' });
});
app.use('/api', express.json({ limit: '16kb', inflate: false }));
app.use('/api/register-anon', registerLimiter);
app.use('/api/attempt', attemptLimiter);

// routes
app.use('/api', apiRouter);
app.use('/api/admin', adminRouter);
app.use('/api/guestbook', guestbookLimiter, guestbookRouter);
app.use('/api/visitor-log', visitorBeaconLimiter, visitorLogRouter);

// Render probes the process. The site separately checks guestbook readiness.
app.get('/live', (_req, res) => {
  res.json({ status: 'alive' });
});

app.get('/health', async (_req, res) => {
  if (!migrated) {
    res.status(503).json({ status: 'error' });
    return;
  }
  try {
    await checkGuestbook();
    res.json({ status: 'ok', guestbook: true });
  } catch {
    res.status(503).json({ status: 'error' });
  }
});

const handleError: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  const status = [400, 413, 415].includes(err?.status) ? err.status : 500;
  res.status(status).json({ error: status === 500 ? 'Internal server error' : 'Invalid request.' });
};
app.use(handleError);

if (process.env.NODE_ENV !== 'test') app.listen(PORT, async () => {
  console.log(`Server listening on port ${PORT}`);
  await initializeDatabase();

  // clean old data on boot, then daily
  runRetentionCleanup().catch(() =>
    console.error('Initial retention cleanup failed'),
  );
  scheduleRetentionCleanup();
});

export default app;
