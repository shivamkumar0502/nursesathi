// Admin-only routes. Everything on the site can be changed from here.
const express = require('express');
const router = express.Router();
const { z } = require('zod');
const { db } = require('../db');
const S = require('../serialize');
const cache = require('../cache');
const storage = require('../storage');
const { ah, validate, paging, slugify } = require('../middleware/helpers');
const { requireAdmin, forgetStatus, hashPassword } = require('../middleware/auth');
const { getSite, saveSite, DEFAULT_SITE } = require('../settings');
const { EXAM_CATEGORIES } = require('../access');

const DAY_MS = 864e5;

router.use(requireAdmin);

const idOf = (row) => (typeof row === 'object' ? row.id : row);
const optDate = z
  .union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'use YYYY-MM-DD'), z.literal(''), z.null()])
  .optional()
  .transform((v) => (v ? v : null));

// ---------- Dashboard ----------
router.get(
  '/stats',
  ah(async (_req, res) => {
    const c = async (table, where) => {
      const q = db(table);
      if (where) q.where(where);
      const r = await q.count({ c: '*' }).first();
      return Number(r.c);
    };
    const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 19).replace('T', ' ');
    const newUsers = await db('users').where('created_at', '>=', weekAgo).count({ c: '*' }).first();
    const attemptsWeek = await db('attempts').where('created_at', '>=', weekAgo).count({ c: '*' }).first();
    const recentUsers = await db('users').orderBy('id', 'desc').limit(5);
    const recentAttempts = await db('attempts')
      .join('users', 'users.id', 'attempts.user_id')
      .join('tests', 'tests.id', 'attempts.test_id')
      .select('attempts.id', 'attempts.score', 'attempts.total', 'attempts.accuracy', 'attempts.created_at', 'users.name', 'tests.title')
      .orderBy('attempts.id', 'desc')
      .limit(8);
    res.json({
      users: await c('users'),
      admins: await c('users', { role: 'admin' }),
      tests: await c('tests'),
      questions: await c('questions'),
      attempts: await c('attempts'),
      notes: await c('notes'),
      classes: await c('classes'),
      jobs: await c('jobs'),
      notifications: await c('notifications'),
      newUsersThisWeek: Number(newUsers.c),
      attemptsThisWeek: Number(attemptsWeek.c),
      recentUsers: recentUsers.map(S.user),
      recentAttempts: recentAttempts.map((a) => ({
        id: a.id,
        name: a.name,
        testTitle: a.title,
        score: Number(a.score),
        total: a.total,
        accuracy: a.accuracy,
        createdAt: a.created_at,
      })),
    });
  })
);

// ---------- Users ----------
router.get(
  '/users',
  ah(async (req, res) => {
    const { limit, offset, page } = paging(req, 20, 100);
    const q = String(req.query.q || '')
      .trim()
      .toLowerCase();
    const base = db('users');
    if (q)
      base.where((w) =>
        w
          .whereRaw('lower(name) like ?', [`%${q}%`])
          .orWhereRaw('lower(email) like ?', [`%${q}%`])
          .orWhere('phone', 'like', `%${q}%`)
      );
    if (req.query.role) base.andWhere({ role: req.query.role });
    if (req.query.plan === 'premium') base.andWhere('premium_until', '>', Date.now());
    if (req.query.plan === 'free') base.andWhere((w) => w.whereNull('premium_until').orWhere('premium_until', '<=', Date.now()));
    const total = await base.clone().count({ c: '*' }).first();
    const rows = await base.clone().orderBy('id', 'desc').limit(limit).offset(offset);
    res.json({ users: rows.map(S.user), total: Number(total.c), page, limit });
  })
);

router.post(
  '/users',
  validate(
    z.object({
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().toLowerCase().email(),
      password: z.string().min(6).max(100),
      role: z.enum(['user', 'admin']).default('user'),
      phone: z.string().max(20).optional().default(''),
      state: z.string().max(60).optional().default(''),
    })
  ),
  ah(async (req, res) => {
    const b = req.body;
    if (await db('users').where({ email: b.email }).first('id')) return res.status(409).json({ error: 'Email already exists.' });
    const [row] = await db('users')
      .insert({ name: b.name, email: b.email, phone: b.phone, state: b.state, role: b.role, password_hash: await hashPassword(b.password) })
      .returning('id');
    res.status(201).json({
      user: S.user(
        await db('users')
          .where({ id: idOf(row) })
          .first()
      ),
    });
  })
);

router.patch(
  '/users/:id',
  validate(
    z.object({
      role: z.enum(['user', 'admin']).optional(),
      isBlocked: z.boolean().optional(),
      name: z.string().trim().min(2).max(120).optional(),
      newPassword: z.string().min(6).max(100).optional(),
      // Give Premium for this many days (added to any time left). 0 removes Premium.
      premiumDays: z.number().int().min(0).max(3650).optional(),
    })
  ),
  ah(async (req, res) => {
    const id = Number(req.params.id);
    if (id === req.user.id && (req.body.role === 'user' || req.body.isBlocked)) {
      return res.status(400).json({ error: 'You cannot remove your own admin access or block yourself.' });
    }
    const patch = {};
    if (req.body.role) patch.role = req.body.role;
    if (req.body.isBlocked !== undefined) patch.is_blocked = req.body.isBlocked;
    if (req.body.name) patch.name = req.body.name;
    if (req.body.newPassword) patch.password_hash = await hashPassword(req.body.newPassword);
    if (req.body.premiumDays !== undefined) {
      if (req.body.premiumDays === 0) patch.premium_until = null;
      else {
        const cur = await db('users').where({ id }).first('premium_until');
        const from = Math.max(Date.now(), Number(cur?.premium_until || 0));
        patch.premium_until = from + req.body.premiumDays * DAY_MS;
      }
    }
    if (!Object.keys(patch).length) return res.status(400).json({ error: 'Nothing to change.' });
    const n = await db('users').where({ id }).update(patch);
    if (!n) return res.status(404).json({ error: 'User not found.' });
    forgetStatus(id);
    res.json({ user: S.user(await db('users').where({ id }).first()) });
  })
);

router.delete(
  '/users/:id',
  ah(async (req, res) => {
    const id = Number(req.params.id);
    if (id === req.user.id) return res.status(400).json({ error: 'You cannot delete your own account.' });
    await db('users').where({ id }).del();
    forgetStatus(id);
    cache.clear('leaderboard:');
    res.json({ ok: true });
  })
);

// ---------- Tests ----------
const testSchema = z.object({
  title: z.string().trim().min(3).max(255),
  examType: z.string().trim().min(2).max(80),
  kind: z.enum(['mock', 'pyq']).default('mock'),
  durationMinutes: z.number().int().min(1).max(600),
  negativeMarking: z.number().min(0).max(5),
  difficulty: z.string().max(60).optional().default(''),
  tags: z.array(z.string().trim().max(40)).max(12).default([]),
  description: z.string().max(5000).optional().default(''),
  isPublished: z.boolean().default(true),
  isFeatured: z.boolean().default(true),
  isFree: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});

const testRow = (b) => ({
  title: b.title,
  exam_type: b.examType,
  kind: b.kind,
  duration_minutes: b.durationMinutes,
  negative_marking: b.negativeMarking,
  difficulty: b.difficulty,
  tags: db.toJson(b.tags),
  description: b.description,
  is_published: b.isPublished,
  is_featured: b.isFeatured,
  is_free: b.isFree,
  sort_order: b.sortOrder,
});

function clearTestCaches(id) {
  cache.clear('tests:');
  if (id) {
    cache.clear(`questions:${id}`);
    cache.clear(`leaderboard:${id}`);
  }
}

router.get(
  '/tests',
  ah(async (_req, res) => {
    const counts = db('questions').select('test_id').count({ c: '*' }).groupBy('test_id').as('qc');
    const attempts = db('attempts').select('test_id').count({ a: '*' }).groupBy('test_id').as('ac');
    const rows = await db('tests')
      .leftJoin(counts, 'qc.test_id', 'tests.id')
      .leftJoin(attempts, 'ac.test_id', 'tests.id')
      .select('tests.*', 'qc.c as question_count', 'ac.a as attempts_count')
      .orderBy([{ column: 'tests.sort_order' }, { column: 'tests.id', order: 'desc' }]);
    res.json({ tests: rows.map((r) => S.test(r)) });
  })
);

router.post(
  '/tests',
  validate(testSchema),
  ah(async (req, res) => {
    let slug = slugify(req.body.title) || 'test';
    if (await db('tests').where({ slug }).first('id')) slug = `${slug}-${Date.now().toString(36)}`;
    const [row] = await db('tests')
      .insert({ ...testRow(req.body), slug })
      .returning('id');
    clearTestCaches();
    res.status(201).json({
      test: S.test(
        await db('tests')
          .where({ id: idOf(row) })
          .first(),
        0
      ),
    });
  })
);

router.put(
  '/tests/:id',
  validate(testSchema),
  ah(async (req, res) => {
    const id = Number(req.params.id);
    const n = await db('tests').where({ id }).update(testRow(req.body));
    if (!n) return res.status(404).json({ error: 'Test not found.' });
    clearTestCaches(id);
    res.json({ test: S.test(await db('tests').where({ id }).first()) });
  })
);

router.delete(
  '/tests/:id',
  ah(async (req, res) => {
    const id = Number(req.params.id);
    await db('tests').where({ id }).del();
    clearTestCaches(id);
    res.json({ ok: true });
  })
);

// ---------- Questions ----------
const questionSchema = z
  .object({
    qNum: z.number().int().min(1).optional(),
    exam: z.string().max(255).optional().default(''),
    subject: z.string().max(120).optional().default(''),
    topic: z.string().max(160).optional().default(''),
    level: z.enum(['Easy', 'Moderate', 'Hard']).default('Moderate'),
    question: z.string().trim().min(3).max(5000),
    imageUrl: z
      .string()
      .trim()
      .max(1000)
      .optional()
      .default('')
      .refine((v) => !v || v.startsWith('/api/uploads/') || /^https:\/\//i.test(v), 'must be an uploaded image or a link starting with https://'),
    options: z
      .array(z.object({ id: z.string().trim().min(1).max(4), text: z.string().trim().min(1).max(1000) }))
      .min(2)
      .max(8),
    correctAnswer: z.string().trim().min(1).max(4),
    explanation: z.array(z.string().max(3000)).default([]),
    whyOtherOptionsWrong: z
      .array(z.object({ option: z.string().max(4), title: z.string().max(500).optional().default(''), text: z.string().max(3000) }))
      .default([]),
    priorityNursingTip: z.string().max(3000).optional().default(''),
    examTip: z.string().max(3000).optional().default(''),
    highYieldKeyPoints: z.array(z.string().max(1000)).default([]),
  })
  .refine((q) => q.options.some((o) => o.id === q.correctAnswer), {
    message: 'correct answer must match one option id',
    path: ['correctAnswer'],
  });

const clean = (b) => ({
  ...b,
  explanation: b.explanation.filter((s) => s.trim()),
  highYieldKeyPoints: b.highYieldKeyPoints.filter((s) => s.trim()),
  whyOtherOptionsWrong: b.whyOtherOptionsWrong.filter((w) => w.text.trim()),
});

async function nextQNum(testId) {
  const r = await db('questions').where({ test_id: testId }).max({ m: 'q_num' }).first();
  return Number(r.m || 0) + 1;
}

router.get(
  '/tests/:id/questions',
  ah(async (req, res) => {
    const rows = await db('questions')
      .where({ test_id: Number(req.params.id) })
      .orderBy([{ column: 'q_num' }, { column: 'id' }]);
    res.json({ questions: rows.map((q) => S.question(q, true)) });
  })
);

router.post(
  '/tests/:id/questions',
  validate(questionSchema),
  ah(async (req, res) => {
    const testId = Number(req.params.id);
    if (!(await db('tests').where({ id: testId }).first('id'))) return res.status(404).json({ error: 'Test not found.' });
    const body = clean(req.body);
    body.qNum = body.qNum || (await nextQNum(testId));
    const [row] = await db('questions').insert(S.questionToRow(body, testId)).returning('id');
    clearTestCaches(testId);
    res.status(201).json({
      question: S.question(
        await db('questions')
          .where({ id: idOf(row) })
          .first()
      ),
    });
  })
);

// Bulk import: send a JSON array of questions in the same shape.
router.post(
  '/tests/:id/questions/import',
  ah(async (req, res) => {
    const testId = Number(req.params.id);
    if (!(await db('tests').where({ id: testId }).first('id'))) return res.status(404).json({ error: 'Test not found.' });
    const list = Array.isArray(req.body) ? req.body : req.body.questions;
    if (!Array.isArray(list) || !list.length) return res.status(400).json({ error: 'Send a JSON array of questions.' });
    if (list.length > 500) return res.status(400).json({ error: 'At most 500 questions per import.' });
    const parsed = [];
    for (let i = 0; i < list.length; i++) {
      const r = questionSchema.safeParse(list[i]);
      if (!r.success) {
        const f = r.error.issues[0];
        return res.status(400).json({ error: `Question ${i + 1}: ${f.path.join('.')} ${f.message}` });
      }
      parsed.push(clean(r.data));
    }
    let n = await nextQNum(testId);
    // One batched insert instead of one query per question (much faster for 500 questions).
    const rows = parsed.map((q) => S.questionToRow({ ...q, qNum: n++ }, testId));
    await db.transaction((trx) => trx.batchInsert('questions', rows, 100));
    clearTestCaches(testId);
    res.status(201).json({ imported: parsed.length });
  })
);

router.put(
  '/questions/:id',
  validate(questionSchema),
  ah(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await db('questions').where({ id }).first();
    if (!existing) return res.status(404).json({ error: 'Question not found.' });
    const body = clean(req.body);
    body.qNum = body.qNum || existing.q_num;
    await db('questions').where({ id }).update(S.questionToRow(body, existing.test_id));
    clearTestCaches(existing.test_id);
    res.json({ question: S.question(await db('questions').where({ id }).first()) });
  })
);

router.delete(
  '/questions/:id',
  ah(async (req, res) => {
    const q = await db('questions')
      .where({ id: Number(req.params.id) })
      .first();
    if (q) {
      await db('questions').where({ id: q.id }).del();
      clearTestCaches(q.test_id);
    }
    res.json({ ok: true });
  })
);

// ---------- Attempts (read only) ----------
router.get(
  '/attempts',
  ah(async (req, res) => {
    const { limit, offset, page } = paging(req, 25, 100);
    const base = db('attempts').join('users', 'users.id', 'attempts.user_id').join('tests', 'tests.id', 'attempts.test_id');
    if (req.query.testId) base.where('attempts.test_id', Number(req.query.testId));
    const total = await base.clone().count({ c: '*' }).first();
    const rows = await base
      .clone()
      .select('attempts.*', 'users.name', 'users.email', 'tests.title')
      .orderBy('attempts.id', 'desc')
      .limit(limit)
      .offset(offset);
    res.json({
      total: Number(total.c),
      page,
      limit,
      attempts: rows.map((a) => ({
        id: a.id,
        name: a.name,
        email: a.email,
        testTitle: a.title,
        score: Number(a.score),
        total: a.total,
        accuracy: a.accuracy,
        timeSpent: a.time_spent,
        createdAt: a.created_at,
      })),
    });
  })
);

// ---------- PDF Uploads ----------
const pdfUrlSchema = z
  .string()
  .trim()
  .max(1000)
  .optional()
  .default('')
  .refine(
    (v) => !v || v.startsWith('/api/uploads/') || /^https?:\/\//i.test(v),
    'PDF link must be an uploaded PDF or start with http(s)://'
  );

router.post(
  '/uploads/pdf',
  express.raw({ type: 'application/pdf', limit: '25mb' }),
  ah(async (req, res) => {
    try {
      const file = await storage.savePdf(req.body, req.query.filename);
      res.status(201).json({ file });
    } catch (e) {
      res.status(400).json({ error: e.message || 'Invalid PDF upload.' });
    }
  })
);

// Video thumbnails (JPG, PNG or WebP, up to 2 MB).
router.post(
  '/uploads/image',
  express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '2mb' }),
  ah(async (req, res) => {
    try {
      const file = await storage.saveImage(req.body, req.query.filename);
      res.status(201).json({ file });
    } catch (e) {
      res.status(400).json({ error: e.message || 'Invalid image upload.' });
    }
  })
);

router.get('/exam-categories', (_req, res) => res.json({ categories: EXAM_CATEGORIES }));

// ---------- Notes ----------
const noteSchema = z
  .object({
    title: z.string().trim().min(2).max(255),
    subject: z.string().trim().max(120).optional().default(''),
    chapter: z.string().trim().max(160).optional().default(''),
    category: z.enum(['clinical', 'exam']).default('clinical'),
    content: z.string().trim().max(20000).optional().default(''),
    keyPoints: z.array(z.string().max(1000)).default([]),
    pdfUrl: pdfUrlSchema,
    pdfName: z.string().trim().max(255).optional().default(''),
    pdfSize: z.number().int().min(0).optional().default(0),
    isFree: z.boolean().default(true),
    isPublished: z.boolean().default(true),
    sortOrder: z.number().int().default(0),
  })
  .refine((n) => n.content.trim().length > 0 || n.pdfUrl.trim().length > 0, {
    message: 'Add note text or upload a PDF.',
    path: ['content'],
  });
const noteRow = (b) => ({
  title: b.title,
  subject: b.subject,
  chapter: b.chapter,
  category: b.category,
  content: b.content || '',
  key_points: db.toJson(b.keyPoints.filter((s) => s.trim())),
  pdf_url: storage.stripSignature(b.pdfUrl || ''),
  pdf_name: b.pdfUrl ? b.pdfName || 'notes.pdf' : '',
  pdf_size: b.pdfUrl ? b.pdfSize || 0 : 0,
  is_free: b.isFree,
  is_published: b.isPublished,
  sort_order: b.sortOrder,
});

router.get(
  '/notes',
  ah(async (_req, res) =>
    res.json({
      notes: (await db('notes').orderBy([{ column: 'sort_order' }, { column: 'id', order: 'desc' }])).map((n) => S.note(n, null, true)),
    })
  )
);
router.post(
  '/notes',
  validate(noteSchema),
  ah(async (req, res) => {
    const [row] = await db('notes').insert(noteRow(req.body)).returning('id');
    cache.clear('notes:');
    res.status(201).json({
      note: S.note(
        await db('notes')
          .where({ id: idOf(row) })
          .first(),
        null,
        true
      ),
    });
  })
);
router.put(
  '/notes/:id',
  validate(noteSchema),
  ah(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await db('notes').where({ id }).first();
    if (!existing) return res.status(404).json({ error: 'Note not found.' });
    const nextRow = noteRow(req.body);
    await db('notes').where({ id }).update(nextRow);
    if (existing.pdf_url && existing.pdf_url !== nextRow.pdf_url) {
      await storage.deleteManagedPdf(existing.pdf_url);
    }
    cache.clear('notes:');
    res.json({ note: S.note(await db('notes').where({ id }).first(), null, true) });
  })
);
router.delete(
  '/notes/:id',
  ah(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await db('notes').where({ id }).first();
    if (existing) {
      await db('notes').where({ id }).del();
      await storage.deleteManagedPdf(existing.pdf_url);
      cache.clear('notes:');
    }
    res.json({ ok: true });
  })
);

// ---------- Video & Live Classes ----------
const classSchema = z.object({
  title: z.string().trim().min(2).max(255),
  subject: z.string().trim().max(120).optional().default(''),
  chapter: z.string().trim().max(160).optional().default(''),
  instructor: z.string().trim().max(120).optional().default(''),
  type: z.enum(['live', 'recorded']).default('recorded'),
  status: z.enum(['upcoming', 'live', 'recorded']).default('recorded'),
  videoUrl: z
    .string()
    .trim()
    .url()
    .max(1000)
    .refine((u) => /^https?:\/\//i.test(u), 'Video link must start with http:// or https://'),
  pdfUrl: pdfUrlSchema,
  pdfName: z.string().trim().max(255).optional().default(''),
  thumbnailUrl: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .default('')
    .refine(
      (v) => !v || v.startsWith('/api/uploads/') || /^https?:\/\//i.test(v),
      'Thumbnail must be an uploaded image or start with http(s)://'
    ),
  description: z.string().max(10000).optional().default(''),
  scheduledAt: z.string().trim().max(40).optional().default(''),
  durationMinutes: z.number().int().min(0).max(1000).default(0),
  isFree: z.boolean().default(true),
  isPublished: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
  notifyUsers: z.boolean().default(false),
});
const classRow = (b) => ({
  title: b.title,
  subject: b.subject,
  chapter: b.chapter,
  instructor: b.instructor,
  type: b.type,
  status: b.status,
  video_url: b.videoUrl,
  pdf_url: storage.stripSignature(b.pdfUrl || ''),
  pdf_name: b.pdfUrl ? b.pdfName || 'class-notes.pdf' : '',
  thumbnail_url: b.thumbnailUrl || '',
  description: b.description || '',
  scheduled_at: b.scheduledAt || '',
  duration_minutes: b.durationMinutes || 0,
  is_free: b.isFree,
  is_published: b.isPublished,
  sort_order: b.sortOrder,
});

async function notifyClass(b, prefix = 'New class') {
  const parts = [b.isFree ? '' : 'Premium', b.subject, b.chapter, b.instructor].filter(Boolean);
  await db('notifications').insert({
    type: 'class',
    title: `${prefix}: ${b.title}`,
    message: parts.join(' • ') || 'Watch in Video & Live Classes',
    link: '/classes',
    link_label: 'Open classes',
  });
  cache.clear('notifications:');
}

router.get(
  '/classes',
  ah(async (_req, res) =>
    res.json({
      classes: (await db('classes').orderBy([{ column: 'sort_order' }, { column: 'id', order: 'desc' }])).map((c) => S.classItem(c, true)),
    })
  )
);
router.post(
  '/classes',
  validate(classSchema),
  ah(async (req, res) => {
    const [row] = await db('classes').insert(classRow(req.body)).returning('id');
    const id = idOf(row);
    if (req.body.notifyUsers && req.body.isPublished) await notifyClass(req.body);
    cache.clear('classes:');
    res.status(201).json({ classItem: S.classItem(await db('classes').where({ id }).first(), true) });
  })
);
router.put(
  '/classes/:id',
  validate(classSchema),
  ah(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await db('classes').where({ id }).first();
    if (!existing) return res.status(404).json({ error: 'Class not found.' });
    const nextRow = classRow(req.body);
    await db('classes').where({ id }).update(nextRow);
    if (existing.pdf_url && existing.pdf_url !== nextRow.pdf_url) {
      await storage.deleteManagedFile(existing.pdf_url);
    }
    if (existing.thumbnail_url && existing.thumbnail_url !== nextRow.thumbnail_url) {
      await storage.deleteManagedFile(existing.thumbnail_url);
    }
    if (req.body.notifyUsers && req.body.isPublished) await notifyClass(req.body, 'Class updated');
    cache.clear('classes:');
    res.json({ classItem: S.classItem(await db('classes').where({ id }).first(), true) });
  })
);
router.delete(
  '/classes/:id',
  ah(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await db('classes').where({ id }).first();
    if (existing) {
      await db('classes').where({ id }).del();
      await storage.deleteManagedFile(existing.pdf_url);
      await storage.deleteManagedFile(existing.thumbnail_url);
      cache.clear('classes:');
    }
    res.json({ ok: true });
  })
);

// ---------- Jobs ----------
const linkSchema = z.object({
  label: z.string().trim().min(1).max(80),
  url: z
    .string()
    .trim()
    .url()
    .max(500)
    .refine((u) => /^https?:\/\//i.test(u), 'link must start with http:// or https://'),
});
const jobSchema = z.object({
  title: z.string().trim().min(3).max(255),
  organization: z.string().trim().min(2).max(190),
  description: z.string().max(20000).optional().default(''),
  location: z.string().max(120).optional().default(''),
  vacancies: z.string().max(40).optional().default(''),
  qualification: z.string().max(255).optional().default(''),
  salary: z.string().max(120).optional().default(''),
  startDate: optDate,
  lastDate: optDate,
  examDate: optDate,
  links: z.array(linkSchema).max(10).default([]),
  tags: z.array(z.string().trim().max(40)).max(10).default([]),
  isImportant: z.boolean().default(false),
  isPublished: z.boolean().default(true),
  notifyUsers: z.boolean().default(true),
});
const jobRow = (b) => ({
  title: b.title,
  organization: b.organization,
  description: b.description,
  location: b.location,
  vacancies: b.vacancies,
  qualification: b.qualification,
  salary: b.salary,
  start_date: b.startDate,
  last_date: b.lastDate,
  exam_date: b.examDate,
  links: db.toJson(b.links),
  tags: db.toJson(b.tags.filter(Boolean)),
  is_important: b.isImportant,
  is_published: b.isPublished,
});

function jobMessage(b) {
  const parts = [b.organization];
  if (b.vacancies) parts.push(`${b.vacancies} posts`);
  if (b.lastDate) parts.push(`Last date: ${b.lastDate}`);
  if (b.examDate) parts.push(`Exam: ${b.examDate}`);
  return parts.join(' • ');
}

async function notifyJob(jobId, b, prefix = 'New job') {
  await db('notifications').insert({
    type: 'job',
    title: `${prefix}: ${b.title}`,
    message: jobMessage(b),
    link: `/jobs/${jobId}`,
    link_label: 'View details',
    job_id: jobId,
  });
  cache.clear('notifications:');
}

router.get(
  '/jobs',
  ah(async (req, res) => {
    const { limit, offset, page } = paging(req, 50, 200);
    const total = await db('jobs').count({ c: '*' }).first();
    const rows = await db('jobs').orderBy('id', 'desc').limit(limit).offset(offset);
    res.json({ jobs: rows.map(S.job), total: Number(total.c), page, limit });
  })
);
router.post(
  '/jobs',
  validate(jobSchema),
  ah(async (req, res) => {
    const [row] = await db('jobs').insert(jobRow(req.body)).returning('id');
    const id = idOf(row);
    if (req.body.notifyUsers && req.body.isPublished) await notifyJob(id, req.body);
    cache.clear('jobs:');
    res.status(201).json({ job: S.job(await db('jobs').where({ id }).first()) });
  })
);
router.put(
  '/jobs/:id',
  validate(jobSchema),
  ah(async (req, res) => {
    const id = Number(req.params.id);
    if (!(await db('jobs').where({ id }).update(jobRow(req.body)))) return res.status(404).json({ error: 'Job not found.' });
    if (req.body.notifyUsers && req.body.isPublished) await notifyJob(id, req.body, 'Job updated');
    cache.clear('jobs:');
    res.json({ job: S.job(await db('jobs').where({ id }).first()) });
  })
);
router.delete(
  '/jobs/:id',
  ah(async (req, res) => {
    await db('jobs')
      .where({ id: Number(req.params.id) })
      .del();
    cache.clear('jobs:');
    cache.clear('notifications:');
    res.json({ ok: true });
  })
);

// ---------- Notifications ----------
const notifSchema = z.object({
  type: z.enum(['general', 'job', 'test', 'class']).default('general'),
  title: z.string().trim().min(2).max(255),
  message: z.string().max(2000).optional().default(''),
  link: z
    .string()
    .trim()
    .max(500)
    .optional()
    .default('')
    .refine((v) => !v || v.startsWith('/') || /^https?:\/\//i.test(v), 'link must start with / or http(s)://'),
  linkLabel: z.string().max(80).optional().default(''),
});
router.get(
  '/notifications',
  ah(async (_req, res) => res.json({ notifications: (await db('notifications').orderBy('id', 'desc').limit(200)).map(S.notification) }))
);
router.post(
  '/notifications',
  validate(notifSchema),
  ah(async (req, res) => {
    const b = req.body;
    const [row] = await db('notifications')
      .insert({ type: b.type, title: b.title, message: b.message, link: b.link, link_label: b.linkLabel })
      .returning('id');
    cache.clear('notifications:');
    res.status(201).json({
      notification: S.notification(
        await db('notifications')
          .where({ id: idOf(row) })
          .first()
      ),
    });
  })
);
router.delete(
  '/notifications/:id',
  ah(async (req, res) => {
    await db('notifications')
      .where({ id: Number(req.params.id) })
      .del();
    cache.clear('notifications:');
    res.json({ ok: true });
  })
);

// ---------- Payments (read only) ----------
router.get(
  '/payments',
  ah(async (req, res) => {
    const { limit, offset, page } = paging(req, 25, 100);
    const base = db('payments').join('users', 'users.id', 'payments.user_id');
    if (req.query.status) base.where('payments.status', String(req.query.status));
    const total = await base.clone().count({ c: '*' }).first();
    const paidSum = await db('payments').where({ status: 'paid' }).sum({ s: 'amount' }).first();
    const rows = await base
      .clone()
      .select('payments.*', 'users.name', 'users.email')
      .orderBy('payments.id', 'desc')
      .limit(limit)
      .offset(offset);
    res.json({
      total: Number(total.c),
      page,
      limit,
      paidTotalRupees: Number(paidSum?.s || 0) / 100,
      payments: rows.map((p) => ({
        id: p.id,
        name: p.name,
        email: p.email,
        planName: p.plan_name,
        days: p.days,
        amountRupees: p.amount / 100,
        status: p.status,
        orderId: p.order_id,
        paymentId: p.payment_id || '',
        createdAt: p.created_at,
        paidAt: p.paid_at,
      })),
    });
  })
);

// ---------- Site settings ----------
router.get(
  '/settings',
  ah(async (_req, res) => res.json({ site: await getSite(), defaults: DEFAULT_SITE }))
);
router.put(
  '/settings',
  ah(async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const allowed = Object.keys(DEFAULT_SITE);
    const patch = {};
    for (const k of allowed) if (body[k] !== undefined) patch[k] = body[k];
    if (patch.modules && !Array.isArray(patch.modules)) return res.status(400).json({ error: 'modules must be a list.' });
    if (patch.examCategories && !Array.isArray(patch.examCategories))
      return res.status(400).json({ error: 'examCategories must be a list.' });
    if (patch.premiumPlans !== undefined) {
      if (!Array.isArray(patch.premiumPlans)) return res.status(400).json({ error: 'premiumPlans must be a list.' });
      patch.premiumPlans = require('./payments').cleanPlans(patch.premiumPlans);
      const ids = patch.premiumPlans.map((p) => p.id);
      if (new Set(ids).size !== ids.length) return res.status(400).json({ error: 'Each plan needs its own id.' });
    }
    if (JSON.stringify(patch).length > 50000) return res.status(400).json({ error: 'Settings are too large.' });
    res.json({ site: await saveSite(patch) });
  })
);
router.post(
  '/settings/reset',
  ah(async (_req, res) => {
    await db('settings').where({ key: 'site' }).del();
    cache.clear('settings:');
    res.json({ site: await getSite() });
  })
);

module.exports = router;
