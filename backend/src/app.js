const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const cors = require('cors');
const morgan = require('morgan');
const { rateLimit } = require('express-rate-limit');
const config = require('./config');
const { db } = require('./db');
const storage = require('./storage');
const { rateLimitStore } = require('./redis');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Logs requests slower than SLOW_MS (handy to find bottlenecks).
if (process.env.SLOW_MS) {
  const limit = Number(process.env.SLOW_MS);
  app.use((req, res, next) => {
    const t = Date.now();
    res.on('finish', () => Date.now() - t > limit && console.warn(`[slow] ${Date.now() - t} ms ${req.method} ${req.originalUrl}`));
    res.on('close', () => !res.writableFinished && console.warn(`[closed early] ${Date.now() - t} ms ${req.method} ${req.originalUrl}`));
    next();
  });
}

app.use(helmet());
app.use(compression());
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || config.corsOrigin.includes('*') || config.corsOrigin.includes(origin)) return cb(null, true);
      cb(null, false);
    },
  })
);
// Razorpay webhook needs the exact raw body to check its signature, so it comes before the JSON parser.
const payments = require('./routes/payments');
app.post('/api/payments/webhook', express.raw({ type: '*/*', limit: '1mb' }), payments.webhook);
app.use(express.json({ limit: '2mb' }));
if (config.nodeEnv !== 'production' && process.env.LOG_REQUESTS !== '0') app.use(morgan('dev'));

// A general limit per IP to protect against floods. Normal students never reach it.
app.use(
  '/api',
  rateLimit({
    windowMs: 60 * 1000,
    limit: Number(process.env.API_RATE_LIMIT || 300),
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down.' },
    store: rateLimitStore('api'),
  })
);

app.get('/api/health', async (_req, res) => {
  try {
    await db.raw('select 1');
    res.json({ ok: true, db: db.isPg ? 'postgres' : 'sqlite', redis: Boolean(config.redisUrl), pid: process.pid });
  } catch (e) {
    res.status(500).json({ ok: false });
  }
});

app.get('/api/uploads/:file', (req, res) => {
  const filePath = storage.resolveLocalFile(req.params.file);
  if (!filePath) return res.status(404).json({ error: 'File not found.' });
  // PDFs open only with a fresh signed link (given to students allowed to see them).
  // Thumbnails are public.
  if (storage.needsSignature(req.params.file) && !storage.checkSignature(req.params.file, req.query.exp, req.query.sig)) {
    return res.status(403).json({ error: 'This link has expired. Please open the file again from the website.' });
  }
  res.setHeader('Content-Type', storage.contentTypeFor(req.params.file));
  res.setHeader('Content-Disposition', 'inline');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  // File names are unique and never change. Images can be kept for a year;
  // PDFs only privately, until their link expires.
  res.setHeader('Cache-Control', storage.needsSignature(req.params.file) ? 'private, max-age=3600' : 'public, max-age=31536000, immutable');
  res.sendFile(filePath);
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api/tests', require('./routes/tests').router);
app.use('/api/payments', payments.router);
app.use('/api/admin', require('./routes/admin'));
app.use('/api', require('./routes/public'));

app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

app.use((err, _req, res, _next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Uploaded file is too large.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

module.exports = app;
