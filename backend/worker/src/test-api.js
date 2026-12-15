import { verifyToken } from "./auth.js";

const headers = { "content-type": "application/json; charset=utf-8" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
const bool = (v) => v === true || v === 1 || v === "1";
const parsed = (v, fallback) => {
  if (v === undefined || v === null || v === "") return fallback;
  if (typeof v !== "string") return v;
  try { return JSON.parse(v); } catch { return fallback; }
};
const idFilter = (value) => {
  const n = /^\d+$/.test(String(value)) ? Number(value) : null;
  return n === null ? { _id: value } : { $or: [{ _id: n }, { id: n }, { _id: String(value) }] };
};
const idOf = (doc) => doc?._id ?? doc?.id;
const testDto = (t, questionCount, attemptsCount = 0) => ({
  id: idOf(t), slug: t.slug, title: t.title, examType: t.exam_type, kind: t.kind,
  durationMinutes: Number(t.duration_minutes || 0), negativeMarking: Number(t.negative_marking || 0),
  difficulty: t.difficulty || "", tags: parsed(t.tags, []), description: t.description || "",
  isPublished: bool(t.is_published), isFeatured: bool(t.is_featured),
  isFree: t.is_free === undefined || t.is_free === null ? true : bool(t.is_free),
  sortOrder: Number(t.sort_order || 0), attemptsCount: Number(attemptsCount),
  totalQuestions: Number(questionCount ?? t.question_count ?? 0), createdAt: t.created_at,
});
const questionDto = (q, withAnswers = false) => {
  const out = { id: idOf(q), testId: q.test_id, qNum: q.q_num, exam: q.exam_ref || "",
    subject: q.subject || "", topic: q.topic || "", level: q.level || "Moderate",
    question: q.question, options: parsed(q.options, []) };
  if (withAnswers) Object.assign(out, { correctAnswer: q.correct_answer,
    explanation: parsed(q.explanation, []), whyOtherOptionsWrong: parsed(q.why_wrong, []),
    priorityNursingTip: q.nursing_tip || "", examTip: q.exam_tip || "",
    highYieldKeyPoints: parsed(q.key_points, []) });
  return out;
};
const premium = (user) => user?.role === "admin" || Number(user?.premiumUntil ?? user?.premium_until ?? 0) > Date.now();
const canAccess = (test, user) => {
  const free = test.is_free === undefined || test.is_free === null ? true : bool(test.is_free);
  return free || premium(user);
};
const byId = (a, b) => Number(a.q_num || 0) - Number(b.q_num || 0) || Number(idOf(a)) - Number(idOf(b));
async function nextNumericId(db, name, collection) {
  const latest = await db.collection(collection).find({}, { projection: { _id: 1, id: 1 } }).sort({ _id: -1 }).limit(1).next();
  const seed = Math.max(Number(latest?._id) || 0, Number(latest?.id) || 0);
  const counters = db.collection("_counters");
  await counters.updateOne({ _id: name }, { $setOnInsert: { value: seed } }, { upsert: true });
  const result = await counters.findOneAndUpdate(
    { _id: name }, { $inc: { value: 1 } }, { returnDocument: "after" },
  );
  return result?.value ?? seed + 1;
}
async function findTest(db, value) {
  const filter = /^\d+$/.test(String(value))
    ? { $or: [{ _id: Number(value) }, { id: Number(value) }] }
    : { slug: String(value) };
  return db.collection("tests").findOne(filter);
}
async function authUser(request, db, secret, optional = false) {
  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const claims = await verifyToken(token, secret);
  if (!claims) return optional ? null : false;
  const raw = String(claims.sub);
  const n = /^\d+$/.test(raw) ? Number(raw) : null;
  const user = await db.collection("users").findOne(n === null ? { _id: raw } : { $or: [{ _id: n }, { id: n }, { _id: raw }] });
  if (!user || bool(user.is_blocked ?? user.isBlocked)) return optional ? null : false;
  return { ...user, id: idOf(user), premiumUntil: user.premiumUntil ?? user.premium_until ?? 0 };
}
async function rankStats(db, testId, userId, score, timeSpent) {
  const best = db.collection("test_best");
  const better = await best.countDocuments({ test_id: testId, user_id: { $ne: userId },
    $or: [{ score: { $gt: score } }, { score, time_spent: { $lt: timeSpent } }] });
  const total = await best.countDocuments({ test_id: testId });
  const participants = Math.max(1, total, better + 1), rank = better + 1;
  return { rank, totalParticipants: participants,
    percentile: participants <= 1 ? 100 : Math.round(((participants - rank) / (participants - 1)) * 1000) / 10 };
}

export async function handleTestApi(request, db, env) {
  const url = new URL(request.url), path = url.pathname;
  const method = request.method;

  if (path === "/api/me/attempts" && method === "GET") {
    const user = await authUser(request, db, env.JWT_SECRET);
    if (!user) return json({ error: "Please log in to continue." }, 401);
    const limit = Math.min(50, Math.max(1, Number.parseInt(url.searchParams.get("limit") || "20", 10) || 20));
    const page = Math.max(1, Number.parseInt(url.searchParams.get("page") || "1", 10) || 1);
    const filter = { user_id: user.id };
    const attempts = db.collection("attempts");
    const [rows, total, summary] = await Promise.all([
      attempts.find(filter).sort({ created_at: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
      attempts.countDocuments(filter),
      attempts.aggregate([{ $match: filter }, { $group: { _id: null, avgAccuracy: { $avg: "$accuracy" },
        totalCorrect: { $sum: "$correct" }, totalIncorrect: { $sum: "$incorrect" } } }]).next(),
    ]);
    const tests = await db.collection("tests").find({ _id: { $in: rows.map((a) => a.test_id) } },
      { projection: { _id: 1, id: 1, title: 1, exam_type: 1 } }).toArray();
    const testMap = new Map(tests.map((t) => [String(idOf(t)), t]));
    return json({ page, attempts: rows.map((a) => {
      const t = testMap.get(String(a.test_id)) || {};
      return { id: idOf(a), testId: a.test_id, testTitle: t.title || "", examType: t.exam_type || "",
        score: Number(a.score), accuracy: a.accuracy, correct: a.correct, incorrect: a.incorrect,
        unattempted: a.unattempted, total: a.total, timeSpent: a.time_spent, createdAt: a.created_at };
    }), summary: { totalAttempts: total, avgAccuracy: Math.round(Number(summary?.avgAccuracy || 0)),
      totalCorrect: Number(summary?.totalCorrect || 0), totalIncorrect: Number(summary?.totalIncorrect || 0) } });
  }

  const attemptMatch = path.match(/^\/api\/attempts\/([^/]+)$/);
  if (attemptMatch && method === "GET") {
    const user = await authUser(request, db, env.JWT_SECRET);
    if (!user) return json({ error: "Please log in to continue." }, 401);
    const attemptId = decodeURIComponent(attemptMatch[1]);
    const attempt = await db.collection("attempts").findOne(idFilter(attemptId));
    if (!attempt || (String(attempt.user_id) !== String(user.id) && user.role !== "admin")) {
      return json({ error: "Result not found." }, 404);
    }
    const test = await findTest(db, attempt.test_id);
    if (!test) return json({ error: "Result not found." }, 404);
    const questions = await db.collection("questions").find({ test_id: attempt.test_id })
      .sort({ q_num: 1, _id: 1 }).toArray();
    const [rank, attemptsCount] = await Promise.all([
      rankStats(db, attempt.test_id, attempt.user_id, Number(attempt.score), Number(attempt.time_spent || 0)),
      db.collection("attempts").countDocuments({ test_id: attempt.test_id }),
    ]);
    return json({ result: { attemptId: idOf(attempt), test: testDto(test, questions.length, attemptsCount),
      answers: parsed(attempt.answers, {}), marked: parsed(attempt.marked, []),
      correctCount: attempt.correct, incorrectCount: attempt.incorrect, unattemptedCount: attempt.unattempted,
      totalMarks: attempt.total, score: Number(attempt.score), accuracy: attempt.accuracy,
      rankStats: rank, timeSpentSeconds: attempt.time_spent, completedAt: attempt.created_at },
      questions: questions.map((q) => questionDto(q, true)) });
  }
  if (path === "/api/tests" && method === "GET") {
    const docs = await db.collection("tests").find({ is_published: { $in: [true, 1, "1"] } })
      .sort({ sort_order: 1, _id: -1 }).toArray();
    const result = await Promise.all(docs.map(async (t) => {
      const id = idOf(t);
      const [questionCount, attemptsCount] = await Promise.all([
        db.collection("questions").countDocuments({ test_id: id }),
        db.collection("attempts").countDocuments({ test_id: id }),
      ]);
      return testDto(t, questionCount, attemptsCount);
    }));
    const kind = url.searchParams.get("kind"), examType = url.searchParams.get("examType"), featured = url.searchParams.get("featured");
    return json({ tests: result.filter((t) => (!kind || t.kind === kind)
      && (!examType || examType === "All" || String(t.examType || "").toLowerCase() === examType.toLowerCase())
      && (featured !== "1" || t.isFeatured)) });
  }

  const match = path.match(/^\/api\/tests\/([^/]+)(?:\/(questions|submit|leaderboard))?$/);
  if (!match) return null;
  const [, rawId, action] = match;
  const test = await findTest(db, decodeURIComponent(rawId));
  if (!test || (action !== "leaderboard" && !bool(test.is_published))) return json({ error: "Test not found." }, 404);
  const testId = idOf(test);
  const questionsCollection = db.collection("questions");

  if (!action && method === "GET") {
    const [questionCount, attemptsCount] = await Promise.all([
      questionsCollection.countDocuments({ test_id: testId }),
      db.collection("attempts").countDocuments({ test_id: testId }),
    ]);
    return json({ test: testDto(test, questionCount, attemptsCount) });
  }
  if (action === "questions" && method === "GET") {
    const user = await authUser(request, db, env.JWT_SECRET);
    if (!user) return json({ error: "Please log in to continue." }, 401);
    if (!canAccess(test, user)) return json({ error: "This is a Premium test. Get Premium to attempt it.", code: "PREMIUM_REQUIRED" }, 403);
    const rows = await questionsCollection.find({ test_id: testId }).sort({ q_num: 1, _id: 1 }).toArray();
    return json({ test: testDto(test, rows.length), questions: rows.map((q) => questionDto(q, false)) });
  }
  if (action === "submit" && method === "POST") {
    const user = await authUser(request, db, env.JWT_SECRET);
    if (!user) return json({ error: "Please log in to continue." }, 401);
    if (!canAccess(test, user)) return json({ error: "This is a Premium test. Get Premium to attempt it.", code: "PREMIUM_REQUIRED" }, 403);
    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid JSON body." }, 400); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Invalid submission data." }, 400);
    const answers = body.answers && typeof body.answers === "object" && !Array.isArray(body.answers) ? body.answers : {};
    const marked = Array.isArray(body.marked) ? body.marked : [];
    const timeInput = body.timeSpentSeconds ?? 0;
    if (!Number.isInteger(timeInput) || timeInput < 0 || timeInput > 86400 || marked.length > 1000
      || marked.some((value) => typeof value !== "number" && typeof value !== "string")
      || Object.values(answers).some((a) => typeof a !== "string" || a.length > 4)) {
      return json({ error: "Invalid submission data." }, 400);
    }
    const rows = await questionsCollection.find({ test_id: testId }).sort({ q_num: 1, _id: 1 }).toArray();
    if (!rows.length) return json({ error: "This test has no questions yet." }, 400);
    const timeSpent = Math.min(timeInput, Number(test.duration_minutes || 0) * 60 + 30);
    let correct = 0, incorrect = 0, unattempted = 0;
    const cleanAnswers = {};
    for (const q of rows) {
      const answer = answers[String(idOf(q))];
      if (!answer) { unattempted++; continue; }
      cleanAnswers[idOf(q)] = answer;
      if (answer === q.correct_answer) correct++; else incorrect++;
    }
    const negative = Number(test.negative_marking || 0);
    const score = Math.max(0, Math.round((correct - incorrect * negative) * 100) / 100);
    const attempted = correct + incorrect, accuracy = attempted ? Math.round(correct / attempted * 100) : 0;
    const attemptId = await nextNumericId(db, "attempts", "attempts");
    const completedAt = new Date();
    await db.collection("attempts").insertOne({ _id: attemptId, id: attemptId, user_id: user.id, test_id: testId,
      answers: JSON.stringify(cleanAnswers), marked: JSON.stringify(marked), correct, incorrect, unattempted,
      total: rows.length, score, accuracy, time_spent: timeSpent, created_at: completedAt });
    const best = db.collection("test_best");
    const current = await best.findOne({ test_id: testId, user_id: user.id });
    if (!current) {
      try {
        await best.insertOne({ test_id: testId, user_id: user.id, score, accuracy, time_spent: timeSpent, updated_at: completedAt });
      } catch (error) {
        // A concurrent first submission may have inserted the unique student/test row.
        if (error?.code !== 11000) throw error;
        await best.updateOne({ test_id: testId, user_id: user.id,
          $or: [{ score: { $lt: score } }, { score, time_spent: { $gt: timeSpent } }] },
        { $set: { score, accuracy, time_spent: timeSpent, updated_at: completedAt } });
      }
    } else if (score > Number(current.score) || (score === Number(current.score) && timeSpent < Number(current.time_spent ?? Infinity))) {
      await best.updateOne({ test_id: testId, user_id: user.id,
        $or: [{ score: { $lt: score } }, { score, time_spent: { $gt: timeSpent } }] },
      { $set: { score, accuracy, time_spent: timeSpent, updated_at: completedAt } });
    }
    const [rank, attemptsCount] = await Promise.all([
      rankStats(db, testId, user.id, score, timeSpent),
      db.collection("attempts").countDocuments({ test_id: testId }),
    ]);
    return json({ result: { attemptId, test: testDto(test, rows.length, attemptsCount), answers: cleanAnswers, marked,
      correctCount: correct, incorrectCount: incorrect, unattemptedCount: unattempted,
      totalMarks: rows.length, score, accuracy, rankStats: rank, timeSpentSeconds: timeSpent,
      completedAt: completedAt.toISOString() } }, 201);
  }
  if (action === "leaderboard" && method === "GET") {
    const user = await authUser(request, db, env.JWT_SECRET, true);
    const limit = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get("limit") || "50", 10) || 50));
    const rows = await db.collection("test_best").aggregate([
      { $match: { test_id: testId } },
      { $sort: { score: -1, time_spent: 1, updated_at: 1 } },
      { $limit: limit },
      { $lookup: { from: "users", let: { uid: "$user_id" }, pipeline: [
        { $match: { $expr: { $or: [{ $eq: ["$id", "$$uid"] }, { $eq: ["$_id", "$$uid"] }] } } },
        { $project: { name: 1, state: 1 } },
      ], as: "profile" } },
      { $unwind: { path: "$profile", preserveNullAndEmptyArrays: true } },
    ]).toArray();
    const top = rows.map((r, i) => ({ rank: i + 1, userId: r.user_id, name: r.profile?.name || "Student",
      state: r.profile?.state || "", score: Number(r.score), accuracy: r.accuracy, timeSpent: r.time_spent }));
    let me = null;
    if (user) {
      const mine = await db.collection("test_best").findOne({ test_id: testId, user_id: user.id });
      if (mine) me = { ...(await rankStats(db, testId, user.id, Number(mine.score), Number(mine.time_spent || 0))),
        score: Number(mine.score), accuracy: mine.accuracy, timeSpent: mine.time_spent };
    }
    const [totalParticipants, questionCount, attemptsCount] = await Promise.all([
      db.collection("test_best").countDocuments({ test_id: testId }),
      questionsCollection.countDocuments({ test_id: testId }),
      db.collection("attempts").countDocuments({ test_id: testId }),
    ]);
    return json({ test: testDto(test, questionCount, attemptsCount), top, me, totalParticipants });
  }
  return json({ error: "Method not allowed." }, 405);
}
