// Online Premium payments with Razorpay.
// Flow: student picks a plan -> POST /order creates a Razorpay order -> Razorpay
// Checkout takes the payment -> POST /verify checks Razorpay's signature and turns
// Premium on. The webhook does the same from Razorpay's side, so Premium is given
// even if the student closes the page right after paying. Giving Premium is done
// once per order, whichever arrives first.
const crypto = require('crypto');
const router = require('express').Router();
const { z } = require('zod');
const config = require('../config');
const { db } = require('../db');
const S = require('../serialize');
const { ah, validate } = require('../middleware/helpers');
const { requireAuth, forgetStatus } = require('../middleware/auth');
const { getSite } = require('../settings');

const DAY_MS = 864e5;
const enabled = () => Boolean(config.razorpayKeyId && config.razorpayKeySecret);

function cleanPlans(list) {
  return (Array.isArray(list) ? list : [])
    .map((p) => ({ id: String(p.id || '').slice(0, 40), name: String(p.name || ''), days: Number(p.days), price: Number(p.price) }))
    .filter((p) => p.id && p.name && Number.isInteger(p.days) && p.days > 0 && p.price >= 1);
}

function safeEqualHex(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
const hmacHex = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');

async function razorpay(method, path, body) {
  const auth = Buffer.from(`${config.razorpayKeyId}:${config.razorpayKeySecret}`).toString('base64');
  const res = await fetch(`${config.razorpayApiBase}${path}`, {
    method,
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.description || `Razorpay error (${res.status})`);
  return data;
}

// Marks the order paid and adds the plan's days. Safe to call many times.
async function markPaid(orderId, paymentId) {
  return db
    .transaction(async (trx) => {
      const n = await trx('payments')
        .where({ order_id: orderId, status: 'created' })
        .update({ status: 'paid', payment_id: paymentId, paid_at: db.fn.now() });
      const p = await trx('payments').where({ order_id: orderId }).first();
      if (!p) return null;
      if (n === 1) {
        const u = await trx('users').where({ id: p.user_id }).first('premium_until');
        const from = Math.max(Date.now(), Number(u?.premium_until || 0));
        await trx('users')
          .where({ id: p.user_id })
          .update({ premium_until: from + p.days * DAY_MS });
      }
      return p;
    })
    .then((p) => {
      if (p) forgetStatus(p.user_id);
      return p;
    });
}

router.get(
  '/plans',
  ah(async (_req, res) => {
    const site = await getSite();
    res.json({ enabled: enabled(), keyId: enabled() ? config.razorpayKeyId : '', plans: cleanPlans(site.premiumPlans) });
  })
);

router.post(
  '/order',
  requireAuth,
  validate(z.object({ planId: z.string().min(1).max(40) })),
  ah(async (req, res) => {
    if (!enabled()) return res.status(400).json({ error: 'Online payment is not set up yet. Please contact the helpline.' });
    const site = await getSite();
    const plan = cleanPlans(site.premiumPlans).find((p) => p.id === req.body.planId);
    if (!plan) return res.status(400).json({ error: 'This plan is not available.' });
    const amount = Math.round(plan.price * 100);
    let order;
    try {
      order = await razorpay('POST', '/orders', {
        amount,
        currency: 'INR',
        receipt: `ns_${req.user.id}_${Date.now().toString(36)}`,
        notes: { userId: String(req.user.id), planId: plan.id },
      });
    } catch (e) {
      console.error('[payments] order failed:', e.message);
      return res.status(502).json({ error: 'Could not start the payment. Please try again.' });
    }
    await db('payments').insert({
      user_id: req.user.id,
      plan_id: plan.id,
      plan_name: plan.name,
      days: plan.days,
      amount,
      currency: 'INR',
      order_id: order.id,
    });
    const u = await db('users').where({ id: req.user.id }).first();
    res.status(201).json({
      keyId: config.razorpayKeyId,
      orderId: order.id,
      amount,
      currency: 'INR',
      plan,
      name: `${site.brandName || ''} ${site.brandHighlight || ''}`.trim(),
      prefill: { name: u.name, email: u.email, contact: u.phone || '' },
    });
  })
);

router.post(
  '/verify',
  requireAuth,
  validate(
    z.object({
      razorpay_order_id: z.string().min(1).max(80),
      razorpay_payment_id: z.string().min(1).max(80),
      razorpay_signature: z.string().min(1).max(200),
    })
  ),
  ah(async (req, res) => {
    if (!enabled()) return res.status(400).json({ error: 'Online payment is not set up.' });
    const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig } = req.body;
    const row = await db('payments').where({ order_id: orderId }).first();
    if (!row || row.user_id !== req.user.id) return res.status(404).json({ error: 'Payment not found.' });
    if (!safeEqualHex(hmacHex(config.razorpayKeySecret, `${orderId}|${paymentId}`), sig)) {
      return res.status(400).json({ error: 'Payment could not be verified. If money was taken, contact the helpline.' });
    }
    await markPaid(orderId, paymentId);
    const u = await db('users').where({ id: req.user.id }).first();
    res.json({ ok: true, user: S.user(u) });
  })
);

// Razorpay calls this (set it in Razorpay Dashboard → Webhooks, events: payment.captured, order.paid).
// Needs the raw body for the signature, so app.js mounts it before the JSON parser.
async function webhook(req, res) {
  if (!config.razorpayWebhookSecret) return res.status(400).json({ error: 'Webhook not set up.' });
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
  if (!safeEqualHex(hmacHex(config.razorpayWebhookSecret, raw), req.get('x-razorpay-signature') || '')) {
    return res.status(400).json({ error: 'Bad signature.' });
  }
  let event;
  try {
    event = JSON.parse(raw.toString('utf8'));
  } catch {
    return res.status(400).json({ error: 'Invalid JSON.' });
  }
  const payment = event?.payload?.payment?.entity;
  if (['payment.captured', 'order.paid'].includes(event.event) && payment?.order_id && payment?.id) {
    await markPaid(payment.order_id, payment.id);
  }
  res.json({ ok: true });
}

module.exports = { router, webhook: (req, res, next) => webhook(req, res).catch(next), markPaid, cleanPlans };
