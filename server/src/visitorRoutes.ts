import { Router, type Request, type Response } from 'express';
import { adminAuth } from './adminAuth.js';
import pool from './db.js';
import { getHashedClientIp } from './ipHash.js';

const router = Router();

// A coarse page count only. Never forward a visitor's address or store device fingerprints.
router.post('/', async (req: Request, res: Response) => {
  if (!req.is('application/json')) {
    res.status(415).json({ error: 'Expected JSON.' });
    return;
  }
  if (req.get('DNT') === '1' || req.get('Sec-GPC') === '1') {
    res.status(204).end();
    return;
  }
  const device = req.body?.deviceType;
  if (device !== 'mobile' && device !== 'desktop') {
    res.status(400).json({ error: 'Invalid device type.' });
    return;
  }
  try {
    await pool.query('INSERT INTO visitor_log (ip_hash, device_type) VALUES ($1, $2)',
      [getHashedClientIp(req), device]);
    res.status(201).json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ── GET /api/visitor-log — admin only ──
// returns visits grouped by IP hash, with linked guestbook messages
router.get('/', adminAuth, async (req: Request, res: Response) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit as string) || 50, 1), 200);
  const offset = Math.max(parseInt(req.query.offset as string) || 0, 0);

  try {
    // Letters must be available even when visitors declined analytics.
    const activity = `
      SELECT ip_hash, created_at, device_type, true AS visit FROM visitor_log
      UNION ALL
      SELECT ip_hash, created_at, NULL, false FROM guestbook
    `;
    const groupResult = await pool.query(
      `SELECT ip_hash, (COUNT(*) FILTER (WHERE visit))::int AS visit_count,
        MIN(created_at) AS first_seen, MAX(created_at) AS last_seen,
        (array_agg(device_type ORDER BY created_at DESC) FILTER (WHERE visit))[1] AS device_type
       FROM (${activity}) AS events WHERE ip_hash IS NOT NULL
       GROUP BY ip_hash ORDER BY MAX(created_at) DESC, ip_hash
       LIMIT $1 OFFSET $2`,
      [limit, offset],
    );
    const countResult = await pool.query(
      `SELECT COUNT(DISTINCT ip_hash)::int AS total FROM (${activity}) AS events`,
    );

    // for each IP hash, fetch linked guestbook messages
    const ipHashes = groupResult.rows.map((r: Record<string, unknown>) => r.ip_hash as string);
    const messagesByIp: Record<string, Array<Record<string, unknown>>> = {};

    if (ipHashes.length > 0) {
      const msgResult = await pool.query(
        `SELECT id, name, email, message, ip_hash, created_at
         FROM guestbook
         WHERE ip_hash = ANY($1)
         ORDER BY created_at DESC`,
        [ipHashes],
      );
      for (const row of msgResult.rows) {
        const hash = row.ip_hash as string;
        if (!messagesByIp[hash]) messagesByIp[hash] = [];
        messagesByIp[hash].push({
          id: Number(row.id),
          name: row.name,
          email: row.email || null,
          message: row.message,
          createdAt: row.created_at,
        });
      }
    }

    const visitors = groupResult.rows.map((r: Record<string, unknown>) => {
      const hash = r.ip_hash as string;
      return {
        ipHash: hash.slice(0, 12),
        visitCount: r.visit_count,
        firstSeen: r.first_seen,
        lastSeen: r.last_seen,
        location: {},
        hardware: { deviceType: r.device_type || null },
        messages: messagesByIp[hash] || [],
      };
    });

    res.json({
      visitors,
      total: countResult.rows[0].total,
      limit,
      offset,
    });
  } catch {
    console.error('[visitor-log] GET failed');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
