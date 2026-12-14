const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const { z } = require('zod');
const { db } = require('../db');
const S = require('../serialize');
const { ah, validate } = require('../middleware/helpers');
const { rateLimitStore } = require('../redis');
const { hashPassword, verifyPassword, signToken, requireAuth, forgetStatus } = require('../middleware/auth');

// Slows down password guessing. Counts per IP.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.AUTH_RATE_LIMIT || 30),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many tries. Please wait a few minutes and try again.' },
  store: rateLimitStore('auth'),
});

const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(190),
  password: z.string().min(6).max(100),
  phone: z.string().trim().max(20).optional().default(''),
  state: z.string().trim().max(60).optional().default(''),
});

router.post(
  '/register',
  authLimiter,
  validate(registerSchema),
  ah(async (req, res) => {
    const { name, email, password, phone, state } = req.body;
    const exists = await db('users').where({ email }).first('id');
    if (exists) return res.status(409).json({ error: 'This email is already registered. Please log in.' });
    const password_hash = await hashPassword(password);
    const [row] = await db('users').insert({ name, email, phone, state, password_hash, role: 'user' }).returning('id');
    const id = typeof row === 'object' ? row.id : row;
    const u = await db('users').where({ id }).first();
    res.status(201).json({ token: signToken(u), user: S.user(u) });
  })
);

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

router.post(
  '/login',
  authLimiter,
  validate(loginSchema),
  ah(async (req, res) => {
    const u = await db('users').where({ email: req.body.email }).first();
    if (!u || !(await verifyPassword(req.body.password, u.password_hash))) {
      return res.status(401).json({ error: 'Wrong email or password.' });
    }
    if (S.bool(u.is_blocked)) return res.status(403).json({ error: 'Your account is blocked. Contact the admin.' });
    res.json({ token: signToken(u), user: S.user(u) });
  })
);

router.get(
  '/me',
  requireAuth,
  ah(async (req, res) => {
    const u = await db('users').where({ id: req.user.id }).first();
    res.json({ user: S.user(u) });
  })
);

const updateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(20).optional(),
  state: z.string().trim().max(60).optional(),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(6).max(100).optional(),
});

router.put(
  '/me',
  requireAuth,
  validate(updateSchema),
  ah(async (req, res) => {
    const u = await db('users').where({ id: req.user.id }).first();
    const patch = {};
    for (const k of ['name', 'phone', 'state']) if (req.body[k] !== undefined) patch[k] = req.body[k];
    if (req.body.newPassword) {
      if (!(await verifyPassword(req.body.currentPassword || '', u.password_hash))) {
        return res.status(400).json({ error: 'Current password is wrong.' });
      }
      patch.password_hash = await hashPassword(req.body.newPassword);
    }
    if (Object.keys(patch).length) await db('users').where({ id: u.id }).update(patch);
    forgetStatus(u.id);
    const fresh = await db('users').where({ id: u.id }).first();
    res.json({ user: S.user(fresh) });
  })
);

module.exports = router;
