const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { db } = require('../db');
const bus = require('../bus');

// Password hashing with scrypt (built into Node, runs off the main thread).
function hashPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) return reject(err);
      resolve(`${salt}:${key.toString('hex')}`);
    });
  });
}

function verifyPassword(password, stored) {
  return new Promise((resolve) => {
    const [salt, hash] = String(stored || '').split(':');
    if (!salt || !hash) return resolve(false);
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) return resolve(false);
      const a = Buffer.from(hash, 'hex');
      resolve(a.length === key.length && crypto.timingSafeEqual(a, key));
    });
  });
}

function signToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

function readToken(req) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) return null;
  try {
    return jwt.verify(h.slice(7), config.jwtSecret);
  } catch {
    return null;
  }
}

// Short cache of user status so blocked users are stopped quickly
// without a DB read on every single request.
const statusCache = new Map();
async function loadStatus(id) {
  const hit = statusCache.get(id);
  if (hit && hit.exp > Date.now()) return hit.v;
  const row = await db('users').select('id', 'role', 'is_blocked', 'premium_until').where({ id }).first();
  const v = row ? { role: row.role, blocked: Boolean(row.is_blocked), premiumUntil: Number(row.premium_until || 0) } : null;
  statusCache.set(id, { v, exp: Date.now() + 15000 });
  if (statusCache.size > 20000) statusCache.clear();
  return v;
}
function forgetStatus(id) {
  statusCache.delete(Number(id));
  bus.broadcast('user-status', Number(id));
}
bus.on('user-status', (id) => statusCache.delete(Number(id)));

// Express 4 does not catch errors thrown by async middleware, so these
// functions pass any error to next() themselves (otherwise the request hangs).
async function optionalAuth(req, _res, next) {
  try {
    const p = readToken(req);
    if (p) {
      const st = await loadStatus(p.id);
      if (st && !st.blocked) req.user = { id: p.id, role: st.role, premiumUntil: st.premiumUntil };
    }
  } catch (e) {
    return next(e);
  }
  next();
}

async function requireAuth(req, res, next) {
  let st;
  const p = readToken(req);
  if (!p) return res.status(401).json({ error: 'Please log in to continue.' });
  try {
    st = await loadStatus(p.id);
  } catch (e) {
    return next(e);
  }
  if (!st) return res.status(401).json({ error: 'Account not found.' });
  if (st.blocked) return res.status(403).json({ error: 'Your account is blocked. Contact the admin.' });
  req.user = { id: p.id, role: st.role, premiumUntil: st.premiumUntil };
  next();
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access only.' });
    next();
  });
}

module.exports = {
  hashPassword,
  verifyPassword,
  signToken,
  optionalAuth,
  requireAuth,
  requireAdmin,
  forgetStatus,
};
