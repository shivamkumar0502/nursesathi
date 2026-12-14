// Wraps async route handlers so errors go to the error handler.
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Validates req.body with a zod schema and replaces it with the parsed data.
const validate = (schema) => (req, res, next) => {
  const r = schema.safeParse(req.body);
  if (!r.success) {
    const first = r.error.issues[0];
    return res.status(400).json({
      error: `${first.path.join('.') || 'input'}: ${first.message}`,
      issues: r.error.issues,
    });
  }
  req.body = r.data;
  next();
};

function paging(req, defLimit = 20, maxLimit = 100) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(req.query.limit, 10) || defLimit));
  return { page, limit, offset: (page - 1) * limit };
}

const toBool = (v) => v === true || v === 1 || v === '1' || v === 'true';

function slugify(s) {
  return String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

// Turns a date-like value into YYYY-MM-DD (or null).
function dateOnly(v) {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
}

module.exports = { ah, validate, paging, toBool, slugify, dateOnly };
