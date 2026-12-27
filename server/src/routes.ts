import { Router, type Request, type Response } from 'express';
import { randomUUID } from 'node:crypto';
import pool from './db.js';
import { isValidUUID, validateAttempt } from './validation.js';
import { getHashedClientIp } from './ipHash.js';

const router = Router();

// POST /api/register-anon
// creates or re-registers an anonymous user, returns { userId }
router.post('/register-anon', async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown> | undefined;
    const id = (body?.userId && isValidUUID(body.userId)) ? body.userId : randomUUID();
    const ipHash = getHashedClientIp(req);
    
    await pool.query(
      `INSERT INTO users (id, ip_hash) VALUES ($1, $2)
       ON CONFLICT (id) DO UPDATE SET last_seen = now(), ip_hash = $2`,
      [id, ipHash],
    );
    res.status(201).json({ userId: id });
  } catch {
    console.error('register-anon error');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/attempt — records one problem attempt
router.post('/attempt', async (req: Request, res: Response) => {
  const { data, errors } = validateAttempt(req.body);
  if (errors) {
    res.status(400).json({ errors });
    return;
  }

  try {
    const userCheck = await pool.query('SELECT id FROM users WHERE id = $1', [data!.userId]);
    if (userCheck.rowCount === 0) {
      res.status(404).json({ error: 'User not found. Call /api/register-anon first.' });
      return;
    }

    await pool.query('UPDATE users SET last_seen = now() WHERE id = $1', [data!.userId]);

    await pool.query(
      `INSERT INTO attempts (user_id, problem_type, difficulty, time_ms, correct, client_ts)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        data!.userId,
        data!.problemType,
        data!.difficulty,
        data!.timeMs,
        data!.correct,
        data!.clientTs ?? null,
      ],
    );

    res.status(201).json({ ok: true });
  } catch {
    console.error('attempt error');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/progress?userId=... — aggregate stats + 14 day trend
router.get('/progress', async (req: Request, res: Response) => {
  const userId = req.query.userId as string;
  if (!isValidUUID(userId)) {
    res.status(400).json({ error: 'userId query param must be a valid UUID' });
    return;
  }

  try {
    const totalsResult = await pool.query(
      `SELECT
         COUNT(*)::int                                          AS attempts,
         COUNT(*) FILTER (WHERE correct)::int                   AS correct_count,
         CASE WHEN COUNT(*) > 0
              THEN ROUND(100.0 * COUNT(*) FILTER (WHERE correct) / COUNT(*), 1)
              ELSE 0
         END                                                    AS accuracy
       FROM attempts
       WHERE user_id = $1`,
      [userId],
    );

    const totals = totalsResult.rows[0] ?? { attempts: 0, correct_count: 0, accuracy: 0 };

    const medianAllResult = await pool.query(
      `SELECT PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY time_ms)::int AS median
       FROM attempts WHERE user_id = $1`,
      [userId],
    );
    const medianTimeMs = medianAllResult.rows[0]?.median ?? null;

    const medianCorrectResult = await pool.query(
      `SELECT PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY time_ms)::int AS median
       FROM attempts WHERE user_id = $1 AND correct = true`,
      [userId],
    );
    const medianCorrectTimeMs = medianCorrectResult.rows[0]?.median ?? null;

    const perDayResult = await pool.query(
      `SELECT
         d.day::date                                            AS date,
         COUNT(a.id)::int                                       AS attempts,
         CASE WHEN COUNT(a.id) > 0
              THEN ROUND(100.0 * COUNT(a.id) FILTER (WHERE a.correct) / COUNT(a.id), 1)
              ELSE 0
         END                                                    AS accuracy,
         PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY a.time_ms)::int AS "medianTimeMs"
       FROM generate_series(
              (CURRENT_DATE - INTERVAL '13 days'),
              CURRENT_DATE,
              '1 day'
            ) AS d(day)
       LEFT JOIN attempts a
         ON a.user_id = $1
         AND a.created_at::date = d.day::date
       GROUP BY d.day
       ORDER BY d.day`,
      [userId],
    );

    res.json({
      totals: {
        attempts: totals.attempts,
        correct: totals.correct_count,
        accuracy: Number(totals.accuracy),
      },
      medianTimeMs,
      medianCorrectTimeMs,
      perDay: perDayResult.rows.map((r) => ({
        date: r.date,
        attempts: r.attempts,
        accuracy: Number(r.accuracy),
        medianTimeMs: r.medianTimeMs,
      })),
    });
  } catch {
    console.error('progress error');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/session/start — open a new session, returns { sessionId }
router.post('/session/start', async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown> | undefined;
    const userId = body?.userId;
    
    if (!userId || !isValidUUID(userId)) {
      res.status(400).json({ error: 'userId is required and must be a valid UUID' });
      return;
    }

    const ipHash = getHashedClientIp(req);

    const sessionId = randomUUID();
    const result = await pool.query(
      `INSERT INTO sessions (user_id, ip_hash, write_token)
       SELECT id, $2, $3 FROM users WHERE id = $1`,
      [userId, ipHash, sessionId],
    );
    if (!result.rowCount) {
      res.status(404).json({ error: 'Unknown user.' });
      return;
    }
    res.status(201).json({ sessionId });
  } catch {
    console.error('session/start error');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Only the client holding the opaque ID returned by /start can update an open session.
function saveSession(finish: boolean) {
  return async (req: Request, res: Response) => {
    const { sessionId, attempts = 0, correct = 0, totalTimeMs = 0 } = req.body ?? {};
    const counters = [attempts, correct, totalTimeMs];
    if (!isValidUUID(sessionId) || !counters.every(n => Number.isSafeInteger(n) && n >= 0)
        || correct > attempts || attempts > 2147483647) {
      res.status(400).json({ error: 'Invalid session or counters.' });
      return;
    }
    try {
      const result = await pool.query(
        `UPDATE sessions SET attempts = $2, correct = $3, total_time_ms = $4,
         ended_at = CASE WHEN $5 THEN now() ELSE NULL END
         WHERE write_token = $1 AND ended_at IS NULL`,
        [sessionId, attempts, correct, totalTimeMs, finish],
      );
      if (!result.rowCount) {
        res.status(404).json({ error: 'No open session.' });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Internal server error' });
    }
  };
}
router.post('/session/update', saveSession(false));
router.post('/session/end', saveSession(true));

export default router;
