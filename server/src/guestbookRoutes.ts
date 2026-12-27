import { Router, type Request, type Response, type NextFunction } from 'express';
import { adminAuth } from './adminAuth.js';
import pool from './db.js';
import { getHashedClientIp } from './ipHash.js';

const router = Router();

// strip control chars and html to prevent stored XSS
const CONTROL_CHARS = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;
const HTML_TAGS = /<\/?[^>]+(>|$)/g;

function sanitizeText(input: string): string {
  return input
    .replace(CONTROL_CHARS, '')
    .replace(HTML_TAGS, '')
    .replace(/\0/g, '')
    .trim();
}

// reject anything that isn't application/json
const requireJson = (req: Request, res: Response, next: NextFunction): void => {
  if (!req.is('application/json')) {
    res.status(415).json({ error: 'Content-Type must be application/json' });
    return;
  }
  next();
};

// basic email format check — intentionally lenient
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST /api/guestbook — public, anyone can leave a message
router.post('/', requireJson, async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown> | undefined;

    // reject unknown fields
    if (body) {
      const allowedKeys = new Set(['name', 'email', 'message']);
      const extraKeys = Object.keys(body).filter((k) => !allowedKeys.has(k));
      if (extraKeys.length > 0) {
        res.status(400).json({ error: 'Unexpected fields in request body.' });
        return;
      }
    }

    const rawMessage = body?.message;
    if (!rawMessage || typeof rawMessage !== 'string') {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }

    const message = sanitizeText(rawMessage);
    if (message.length === 0) {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }
    if (message.length > 500) {
      res.status(400).json({ error: 'Message must be 500 characters or fewer.' });
      return;
    }

    let name = 'Anonymous';
    if (body?.name !== undefined) {
      if (typeof body.name !== 'string') {
        res.status(400).json({ error: 'Name must be a string.' });
        return;
      }
      const sanitizedName = sanitizeText(body.name);
      if (sanitizedName.length > 0) {
        name = sanitizedName.slice(0, 50);
      }
    }

    // optional email — validate format if provided
    let email: string | null = null;
    if (body?.email !== undefined) {
      if (typeof body.email !== 'string') {
        res.status(400).json({ error: 'Email must be a string.' });
        return;
      }
      const trimmedEmail = body.email.trim();
      if (trimmedEmail.length > 0) {
        if (trimmedEmail.length > 254 || !EMAIL_RE.test(trimmedEmail) || sanitizeText(trimmedEmail) !== trimmedEmail) {
          res.status(400).json({ error: 'Invalid email format.' });
          return;
        }
        email = sanitizeText(trimmedEmail).slice(0, 254);
      }
    }

    const ipHash = getHashedClientIp(req);
    await pool.query(
      'INSERT INTO guestbook (name, email, message, ip_hash) VALUES ($1, $2, $3, $4)',
      [name, email, message, ipHash],
    );

    res.status(201).json({ ok: true });
  } catch {
    console.error('[guestbook] POST failed');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/guestbook — admin only
router.get('/', adminAuth, async (req: Request, res: Response) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit as string) || 50, 1), 200);
  const offset = Math.max(parseInt(req.query.offset as string) || 0, 0);

  try {
    const result = await pool.query(
      `SELECT id, name, email, message, ip_hash, user_agent, referer, created_at
       FROM guestbook
       ORDER BY created_at DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset],
    );

    const countResult = await pool.query('SELECT COUNT(*)::int AS total FROM guestbook');

    res.json({
      messages: result.rows.map((r) => ({
        id: Number(r.id),
        name: r.name,
        email: r.email || null,
        message: r.message,
        ipHash: r.ip_hash ? r.ip_hash.slice(0, 12) : null,
        userAgent: r.user_agent || null,
        referer: r.referer || null,
        createdAt: r.created_at,
      })),
      total: countResult.rows[0].total,
      limit,
      offset,
    });
  } catch {
    console.error('[guestbook] GET failed');
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/guestbook/:id — admin only
router.delete('/:id', adminAuth, async (req: Request, res: Response) => {
  const id = req.params.id;
  if (!/^[1-9][0-9]{0,18}$/.test(id) || BigInt(id) > 9223372036854775807n) {
    res.status(400).json({ error: 'id must be a positive integer' });
    return;
  }

  try {
    const result = await pool.query('DELETE FROM guestbook WHERE id = $1', [id]);
    if (result.rowCount === 0) {
      res.status(404).json({ error: 'Not found' });
      return;
    }

    res.json({ ok: true });
  } catch {
    console.error('[guestbook] DELETE failed');
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
