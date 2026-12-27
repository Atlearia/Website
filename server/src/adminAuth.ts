import { timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';

export const adminAuth: RequestHandler = (req, res, next) => {
  const secret = process.env.ADMIN_KEY;
  if (!secret?.trim()) {
    res.status(503).json({ error: 'Unavailable.' });
    return;
  }
  const header = req.get('Authorization');
  const actual = Buffer.from(header?.startsWith('Bearer ') ? header.slice(7) : '');
  const expected = Buffer.from(secret);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    res.status(401).json({ error: 'Unauthorized.' });
    return;
  }
  next();
};
