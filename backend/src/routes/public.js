// Student-facing routes: my attempts, notes, jobs, notifications, settings.
const router = require('express').Router();
const { db } = require('../db');
const S = require('../serialize');
const cache = require('../cache');
const { ah, paging } = require('../middleware/helpers');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const { getSite } = require('../settings');
const { rankFor } = require('./tests');
const { accessFor } = require('../access');

router.get(
  '/settings',
  ah(async (_req, res) => res.json({ site: await getSite() }))
);

// ---------- Attempts ----------
router.get(
  '/me/attempts',
  requireAuth,
  ah(async (req, res) => {
    const { limit, offset, page } = paging(req, 20, 50);
    const rows = await db('attempts')
      .join('tests', 'tests.id', 'attempts.test_id')
      .select(
        'attempts.id',
        'attempts.test_id',
        'attempts.score',
        'attempts.accuracy',
        'attempts.correct',
        'attempts.incorrect',
        'attempts.unattempted',
        'attempts.total',
        'attempts.time_spent',
        'attempts.created_at',
        'tests.title',
        'tests.exam_type'
      )
      .where('attempts.user_id', req.user.id)
      .orderBy('attempts.created_at', 'desc')
      .orderBy('attempts.id', 'desc')
      .limit(limit)
      .offset(offset);
    const totals = await db('attempts')
      .where({ user_id: req.user.id })
      .select(db.raw('count(*) as c'), db.raw('avg(accuracy) as acc'), db.raw('sum(correct) as cor'), db.raw('sum(incorrect) as inc'))
      .first();
    res.json({
      page,
      attempts: rows.map((r) => ({
        id: r.id,
        testId: r.test_id,
        testTitle: r.title,
        examType: r.exam_type,
        score: Number(r.score),
        accuracy: r.accuracy,
        correct: r.correct,
        incorrect: r.incorrect,
        unattempted: r.unattempted,
        total: r.total,
        timeSpent: r.time_spent,
        createdAt: r.created_at,
      })),
      summary: {
        totalAttempts: Number(totals.c || 0),
        avgAccuracy: Math.round(Number(totals.acc || 0)),
        totalCorrect: Number(totals.cor || 0),
        totalIncorrect: Number(totals.inc || 0),
      },
    });
  })
);

// Full result + solutions for one attempt (owner or admin only).
router.get(
  '/attempts/:id',
  requireAuth,
  ah(async (req, res) => {
    const a = await db('attempts')
      .where({ id: Number(req.params.id) })
      .first();
    if (!a || (a.user_id !== req.user.id && req.user.role !== 'admin')) {
      return res.status(404).json({ error: 'Result not found.' });
    }
    const t = await db('tests').where({ id: a.test_id }).first();
    const questions = await db('questions')
      .where({ test_id: a.test_id })
      .orderBy([{ column: 'q_num' }, { column: 'id' }]);
    const rankStats = await rankFor(a.test_id, a.user_id, Number(a.score), a.time_spent);
    res.json({
      result: {
        attemptId: a.id,
        test: S.test(t, questions.length),
        answers: db.fromJson(a.answers, {}),
        marked: db.fromJson(a.marked, []),
        correctCount: a.correct,
        incorrectCount: a.incorrect,
        unattemptedCount: a.unattempted,
        totalMarks: a.total,
        score: Number(a.score),
        accuracy: a.accuracy,
        rankStats,
        timeSpentSeconds: a.time_spent,
        completedAt: a.created_at,
      },
      questions: questions.map((q) => S.question(q, true)),
    });
  })
);

// ---------- Notes ----------
router.get(
  '/notes',
  optionalAuth,
  ah(async (req, res) => {
    // Raw rows are cached once for everyone; paid content is hidden per student below.
    const rows = await cache.wrap('notes:published', () =>
      db('notes')
        .where({ is_published: true })
        .orderBy([{ column: 'sort_order' }, { column: 'id', order: 'desc' }])
    );
    const all = rows.map((n) => ({
      ...S.note(n, req.user),
      _search: [n.title, n.subject, n.chapter, n.content, n.key_points].join(' ').toLowerCase(),
    }));
    let list = all;
    const { category, subject, chapter, q } = req.query;
    if (category && category !== 'all') list = list.filter((n) => n.category === category);
    if (subject && subject !== 'All') list = list.filter((n) => n.subject.toLowerCase() === String(subject).toLowerCase());
    if (chapter && chapter !== 'All') list = list.filter((n) => n.chapter.toLowerCase() === String(chapter).toLowerCase());
    if (q) {
      const s = String(q).toLowerCase();
      list = list.filter((n) => n._search.includes(s));
    }
    res.json({ notes: list.map(({ _search, ...n }) => n) });
  })
);

// ---------- Video & Live Classes ----------
router.get(
  '/classes',
  optionalAuth,
  ah(async (req, res) => {
    const rows = await cache.wrap('classes:published', async () => {
      return db('classes')
        .where({ is_published: true })
        .orderBy([{ column: 'sort_order' }, { column: 'id', order: 'desc' }]);
    });
    const bool = S.bool;
    const free = (r) => r.is_free === undefined || r.is_free === null || bool(r.is_free);
    // Filter the raw rows first, then build JSON only for the page being sent.
    let list = rows;
    const { type, status, subject, q, access, view } = req.query;
    if (access === 'free') list = list.filter(free);
    if (access === 'premium') list = list.filter((r) => !free(r));
    if (view === 'live') list = list.filter((r) => r.status === 'live' || r.status === 'upcoming' || r.type === 'live');
    if (view === 'recorded') list = list.filter((r) => r.status === 'recorded');
    if (type && type !== 'all') list = list.filter((r) => r.type === type);
    if (status && status !== 'all') list = list.filter((r) => r.status === status);
    if (subject && subject !== 'All') list = list.filter((r) => (r.subject || '').toLowerCase() === String(subject).toLowerCase());
    if (q) {
      const s = String(q).toLowerCase();
      list = list.filter((r) => [r.title, r.subject, r.chapter, r.instructor, r.description].join(' ').toLowerCase().includes(s));
    }
    // Paging is optional: without ?limit the full list is sent (old behaviour).
    const total = list.length;
    let page = 1;
    let limit = total;
    if (req.query.limit) {
      ({ page, limit } = paging(req, 24, 60));
      list = list.slice((page - 1) * limit, page * limit);
    }
    res.json({
      // Video links are sent only to students allowed to watch: free = logged in, premium = active plan.
      classes: list.map((r) => S.classItem(r, accessFor(r, req.user))),
      total,
      page,
      limit,
      hasMore: page * limit < total,
      subjects: [...new Set(rows.map((r) => r.subject).filter(Boolean))],
      hasPremium: rows.some((r) => !free(r)),
    });
  })
);

// ---------- Jobs ----------
router.get(
  '/jobs',
  ah(async (req, res) => {
    const { limit, offset, page } = paging(req, 20, 50);
    const status = req.query.status || 'all';
    const q = String(req.query.q || '').trim();
    const key = `jobs:list:${status}:${q}:${page}:${limit}`;
    const data = await cache.wrap(key, async () => {
      const today = new Date().toISOString().slice(0, 10);
      const base = db('jobs').where({ is_published: true });
      if (status === 'open') base.andWhere((w) => w.whereNull('last_date').orWhere('last_date', '>=', today));
      if (status === 'closed') base.andWhere('last_date', '<', today);
      if (q) {
        const like = `%${q.toLowerCase()}%`;
        base.andWhere((w) =>
          w
            .whereRaw('lower(title) like ?', [like])
            .orWhereRaw('lower(organization) like ?', [like])
            .orWhereRaw('lower(location) like ?', [like])
        );
      }
      const total = await base.clone().count({ c: '*' }).first();
      const rows = await base
        .clone()
        .orderBy([
          { column: 'is_important', order: 'desc' },
          { column: 'created_at', order: 'desc' },
          { column: 'id', order: 'desc' },
        ])
        .limit(limit)
        .offset(offset);
      return { jobs: rows.map(S.job), total: Number(total.c), page, limit };
    });
    res.json(data);
  })
);

router.get(
  '/jobs/:id',
  ah(async (req, res) => {
    const j = await db('jobs')
      .where({ id: Number(req.params.id), is_published: true })
      .first();
    if (!j) return res.status(404).json({ error: 'Job not found.' });
    res.json({ job: S.job(j) });
  })
);

// ---------- Notifications ----------
router.get(
  '/notifications',
  optionalAuth,
  ah(async (req, res) => {
    const list = await cache.wrap('notifications:latest', async () => {
      const rows = await db('notifications').orderBy('created_at', 'desc').orderBy('id', 'desc').limit(30);
      return rows.map(S.notification);
    });
    let unread = 0;
    if (req.user) {
      const u = await db('users').where({ id: req.user.id }).first('notif_seen_at');
      const q = db('notifications');
      if (u && u.notif_seen_at) q.where('created_at', '>', u.notif_seen_at);
      const r = await q.count({ c: '*' }).first();
      unread = Number(r.c);
    }
    res.json({ notifications: list, unread });
  })
);

router.post(
  '/notifications/seen',
  requireAuth,
  ah(async (req, res) => {
    await db('users').where({ id: req.user.id }).update({ notif_seen_at: db.fn.now() });
    res.json({ ok: true });
  })
);

module.exports = router;
