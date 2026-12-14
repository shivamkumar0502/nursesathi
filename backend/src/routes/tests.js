const router = require('express').Router();
const { z } = require('zod');
const { db } = require('../db');
const S = require('../serialize');
const cache = require('../cache');
const { ah, validate } = require('../middleware/helpers');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const { accessFor } = require('../access');

const PREMIUM_ERROR = { error: 'This is a Premium test. Get Premium to attempt it.', code: 'PREMIUM_REQUIRED' };

// Loads all published tests with their question count (cached).
async function publishedTests() {
  return cache.wrap('tests:published', async () => {
    const counts = db('questions').select('test_id').count({ c: '*' }).groupBy('test_id').as('qc');
    const attempts = db('attempts').select('test_id').count({ a: '*' }).groupBy('test_id').as('ac');
    const rows = await db('tests')
      .leftJoin(counts, 'qc.test_id', 'tests.id')
      .leftJoin(attempts, 'ac.test_id', 'tests.id')
      .select('tests.*', 'qc.c as question_count', 'ac.a as attempts_count')
      .where('tests.is_published', true)
      .orderBy([{ column: 'tests.sort_order' }, { column: 'tests.id', order: 'desc' }]);
    return rows.map((r) => S.test(r));
  });
}

// Cached for a few seconds: every question load and submit needs it.
// Admin changes clear all "tests:" keys at once.
async function findTest(idOrSlug) {
  return cache.wrap(
    `tests:one:${idOrSlug}`,
    async () => {
      const q = db('tests');
      if (/^\d+$/.test(String(idOrSlug))) q.where({ id: Number(idOrSlug) });
      else q.where({ slug: String(idOrSlug) });
      return (await q.first()) || null;
    },
    10
  );
}

async function questionCount(testId) {
  const r = await db('questions').where({ test_id: testId }).count({ c: '*' }).first();
  return Number(r.c);
}

// Rank = 1 + number of other students with a better best score
// (higher score, or same score in less time).
async function rankFor(testId, userId, score, timeSpent) {
  const better = await db('test_best')
    .where({ test_id: testId })
    .whereNot({ user_id: userId })
    .andWhere((w) => w.where('score', '>', score).orWhere((w2) => w2.where('score', score).andWhere('time_spent', '<', timeSpent)))
    .count({ c: '*' })
    .first();
  // The participant count changes slowly, so it is cached for a few seconds.
  const total = await cache.wrap(`participants:${testId}`, () => db('test_best').where({ test_id: testId }).count({ c: '*' }).first(), 5);
  const totalParticipants = Math.max(1, Number(total.c), Number(better.c) + 1);
  const rank = Number(better.c) + 1;
  const percentile = totalParticipants <= 1 ? 100 : Math.round(((totalParticipants - rank) / (totalParticipants - 1)) * 1000) / 10;
  return { rank, totalParticipants, percentile };
}

router.get(
  '/',
  ah(async (req, res) => {
    let list = await publishedTests();
    const { kind, examType, featured } = req.query;
    if (kind) list = list.filter((t) => t.kind === kind);
    if (examType && examType !== 'All') list = list.filter((t) => t.examType.toLowerCase() === String(examType).toLowerCase());
    if (featured === '1') list = list.filter((t) => t.isFeatured);
    res.json({ tests: list });
  })
);

router.get(
  '/:id',
  ah(async (req, res) => {
    const t = await findTest(req.params.id);
    if (!t || !S.bool(t.is_published)) return res.status(404).json({ error: 'Test not found.' });
    res.json({ test: S.test(t, await questionCount(t.id)) });
  })
);

// Questions WITHOUT answers, only for logged-in students.
router.get(
  '/:id/questions',
  requireAuth,
  ah(async (req, res) => {
    const t = await findTest(req.params.id);
    if (!t || !S.bool(t.is_published)) return res.status(404).json({ error: 'Test not found.' });
    if (!accessFor(t, req.user).canAccess) return res.status(403).json(PREMIUM_ERROR);
    const rows = await cache.wrap(`questions:${t.id}`, () =>
      db('questions')
        .where({ test_id: t.id })
        .orderBy([{ column: 'q_num' }, { column: 'id' }])
    );
    res.json({ test: S.test(t, rows.length), questions: rows.map((q) => S.question(q, false)) });
  })
);

const submitSchema = z.object({
  answers: z.record(z.string(), z.string().max(4)).default({}),
  marked: z
    .array(z.union([z.number(), z.string()]))
    .max(1000)
    .default([]),
  timeSpentSeconds: z
    .number()
    .int()
    .min(0)
    .max(24 * 3600)
    .default(0),
});

router.post(
  '/:id/submit',
  requireAuth,
  validate(submitSchema),
  ah(async (req, res) => {
    const t = await findTest(req.params.id);
    if (!t || !S.bool(t.is_published)) return res.status(404).json({ error: 'Test not found.' });
    if (!accessFor(t, req.user).canAccess) return res.status(403).json(PREMIUM_ERROR);
    const questions = await cache.wrap(`questions:${t.id}`, () =>
      db('questions')
        .where({ test_id: t.id })
        .orderBy([{ column: 'q_num' }, { column: 'id' }])
    );
    if (!questions.length) return res.status(400).json({ error: 'This test has no questions yet.' });

    const { answers, marked } = req.body;
    const timeSpent = Math.min(req.body.timeSpentSeconds, t.duration_minutes * 60 + 30);
    let correct = 0;
    let incorrect = 0;
    let unattempted = 0;
    const cleanAnswers = {};
    for (const q of questions) {
      const a = answers[String(q.id)];
      if (!a) {
        unattempted++;
        continue;
      }
      cleanAnswers[q.id] = a;
      if (a === q.correct_answer) correct++;
      else incorrect++;
    }
    const neg = Number(t.negative_marking);
    const score = Math.max(0, Math.round((correct - incorrect * neg) * 100) / 100);
    const attempted = correct + incorrect;
    const accuracy = attempted ? Math.round((correct / attempted) * 100) : 0;

    // Two statements in one transaction: save the attempt, and keep the
    // student's best score (one upsert). No shared row is updated, so many
    // students can submit at the same moment without waiting on each other.
    const attemptId = await db.transaction(async (trx) => {
      const [row] = await trx('attempts')
        .insert({
          user_id: req.user.id,
          test_id: t.id,
          answers: db.toJson(cleanAnswers),
          marked: db.toJson(marked),
          correct,
          incorrect,
          unattempted,
          total: questions.length,
          score,
          accuracy,
          time_spent: timeSpent,
        })
        .returning('id');
      await trx.raw(
        `insert into test_best (test_id, user_id, score, accuracy, time_spent) values (?, ?, ?, ?, ?)
         on conflict (test_id, user_id) do update set
           score = excluded.score, accuracy = excluded.accuracy, time_spent = excluded.time_spent, updated_at = CURRENT_TIMESTAMP
         where excluded.score > test_best.score
            or (excluded.score = test_best.score and excluded.time_spent < test_best.time_spent)`,
        [t.id, req.user.id, score, accuracy, timeSpent]
      );
      return typeof row === 'object' ? row.id : row;
    });

    // The leaderboard cache is NOT cleared here: during an exam rush thousands of
    // submits would rebuild it again and again. It refreshes every 10 seconds.
    cache.clear(`participants:${t.id}`);
    const rankStats = await rankFor(t.id, req.user.id, score, timeSpent);
    res.status(201).json({
      result: {
        attemptId,
        test: S.test(t, questions.length),
        answers: cleanAnswers,
        marked,
        correctCount: correct,
        incorrectCount: incorrect,
        unattemptedCount: unattempted,
        totalMarks: questions.length,
        score,
        accuracy,
        rankStats,
        timeSpentSeconds: timeSpent,
        completedAt: new Date().toISOString(),
      },
    });
  })
);

router.get(
  '/:id/leaderboard',
  optionalAuth,
  ah(async (req, res) => {
    const t = await findTest(req.params.id);
    if (!t) return res.status(404).json({ error: 'Test not found.' });
    const limit = Math.min(100, parseInt(req.query.limit, 10) || 50);
    const top = await cache.wrap(
      `leaderboard:${t.id}:${limit}`,
      async () => {
        const rows = await db('test_best')
          .join('users', 'users.id', 'test_best.user_id')
          .select('test_best.*', 'users.name', 'users.state')
          .where('test_best.test_id', t.id)
          .orderBy([{ column: 'test_best.score', order: 'desc' }, { column: 'test_best.time_spent' }, { column: 'test_best.updated_at' }])
          .limit(limit);
        return rows.map((r, i) => ({
          rank: i + 1,
          userId: r.user_id,
          name: r.name,
          state: r.state || '',
          score: Number(r.score),
          accuracy: r.accuracy,
          timeSpent: r.time_spent,
        }));
      },
      10
    );
    let me = null;
    if (req.user) {
      const mine = await db('test_best').where({ test_id: t.id, user_id: req.user.id }).first();
      if (mine)
        me = {
          ...(await rankFor(t.id, req.user.id, mine.score, mine.time_spent)),
          score: Number(mine.score),
          accuracy: mine.accuracy,
          timeSpent: mine.time_spent,
        };
    }
    const total = await cache.wrap(`participants:${t.id}`, () => db('test_best').where({ test_id: t.id }).count({ c: '*' }).first(), 5);
    res.json({ test: S.test(t), top, me, totalParticipants: Number(total.c) });
  })
);

module.exports = { router, rankFor, publishedTests };
