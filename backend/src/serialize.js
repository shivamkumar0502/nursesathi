// Converts database rows into the JSON shape the frontend uses.
const { db } = require('./db');
const { dateOnly } = require('./middleware/helpers');
const { accessFor, hasPremium } = require('./access');
const { signedUrl } = require('./storage');

// YouTube gives a free thumbnail for every video. Used when the admin did not upload one.
function youtubeThumb(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\.|^m\./, '');
    let id = '';
    if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
    else if (host === 'youtube.com') {
      const parts = u.pathname.split('/').filter(Boolean);
      id = ['embed', 'live', 'shorts'].includes(parts[0]) ? parts[1] : u.searchParams.get('v');
    }
    return /^[\w-]{6,20}$/.test(id || '') ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : '';
  } catch {
    return '';
  }
}

const bool = (v) => v === true || v === 1 || v === '1';

function user(u) {
  if (!u) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone || '',
    state: u.state || '',
    role: u.role,
    isBlocked: bool(u.is_blocked),
    premiumUntil: u.premium_until ? new Date(Number(u.premium_until)).toISOString() : null,
    isPremium: hasPremium({ role: u.role, premiumUntil: u.premium_until }),
    createdAt: u.created_at,
  };
}

function test(t, questionCount) {
  return {
    id: t.id,
    slug: t.slug,
    title: t.title,
    examType: t.exam_type,
    kind: t.kind,
    durationMinutes: t.duration_minutes,
    negativeMarking: Number(t.negative_marking),
    difficulty: t.difficulty || '',
    tags: db.fromJson(t.tags, []),
    description: t.description || '',
    isPublished: bool(t.is_published),
    isFeatured: bool(t.is_featured),
    isFree: t.is_free === undefined || t.is_free === null ? true : bool(t.is_free),
    sortOrder: t.sort_order,
    attemptsCount: Number(t.attempts_count || 0),
    totalQuestions: questionCount !== undefined ? Number(questionCount) : Number(t.question_count || 0),
    createdAt: t.created_at,
  };
}

// withAnswers=false hides the correct answer and the explanations.
function question(q, withAnswers = true) {
  const base = {
    id: q.id,
    testId: q.test_id,
    qNum: q.q_num,
    exam: q.exam_ref || '',
    subject: q.subject || '',
    topic: q.topic || '',
    level: q.level || 'Moderate',
    question: q.question,
    imageUrl: q.image_url || '',
    options: db.fromJson(q.options, []),
  };
  if (!withAnswers) return base;
  return {
    ...base,
    correctAnswer: q.correct_answer,
    explanation: db.fromJson(q.explanation, []),
    whyOtherOptionsWrong: db.fromJson(q.why_wrong, []),
    priorityNursingTip: q.nursing_tip || '',
    examTip: q.exam_tip || '',
    highYieldKeyPoints: db.fromJson(q.key_points, []),
  };
}

function questionToRow(body, testId) {
  return {
    test_id: testId,
    q_num: body.qNum,
    exam_ref: body.exam || '',
    subject: body.subject || '',
    topic: body.topic || '',
    level: body.level || 'Moderate',
    question: body.question,
    image_url: body.imageUrl || '',
    options: db.toJson(body.options),
    correct_answer: body.correctAnswer,
    explanation: db.toJson(body.explanation || []),
    why_wrong: db.toJson(body.whyOtherOptionsWrong || []),
    nursing_tip: body.priorityNursingTip || '',
    exam_tip: body.examTip || '',
    key_points: db.toJson(body.highYieldKeyPoints || []),
  };
}

// user: pass the viewer to hide paid content they cannot open. Leave out for admin lists.
function note(n, user, isAdminView = false) {
  const acc = isAdminView ? { canAccess: true, lockReason: null } : accessFor(n, user, { publicIfFree: true });
  const open = acc.canAccess;
  return {
    id: n.id,
    title: n.title,
    subject: n.subject || '',
    chapter: n.chapter || '',
    category: n.category,
    content: open ? n.content || '' : '',
    keyPoints: open ? db.fromJson(n.key_points, []) : [],
    pdfUrl: open ? signedUrl(n.pdf_url) : '',
    hasPdf: Boolean(n.pdf_url),
    pdfName: n.pdf_name || '',
    pdfSize: Number(n.pdf_size || 0),
    isFree: n.is_free === undefined ? true : bool(n.is_free),
    locked: !open,
    lockReason: acc.lockReason,
    isPublished: bool(n.is_published),
    sortOrder: n.sort_order,
    createdAt: n.created_at,
  };
}

// access: result of accessFor(), or true for admin lists (everything visible).
function classItem(c, access = true) {
  const acc = access === true ? { canAccess: true, lockReason: null } : access;
  const withLinks = acc.canAccess;
  const isFree = c.is_free === undefined ? true : bool(c.is_free);
  // Never derive a thumbnail from a paid video's link: it would reveal the video ID.
  const thumb = c.thumbnail_url || (isFree ? youtubeThumb(c.video_url) : '');
  return {
    id: c.id,
    title: c.title,
    subject: c.subject || '',
    chapter: c.chapter || '',
    instructor: c.instructor || '',
    type: c.type || 'recorded',
    status: c.status || 'recorded',
    videoUrl: withLinks ? c.video_url || '' : '',
    pdfUrl: withLinks ? signedUrl(c.pdf_url) : '',
    pdfName: c.pdf_name || '',
    hasPdf: Boolean(c.pdf_url),
    thumbnailUrl: thumb,
    customThumbnail: c.thumbnail_url || '',
    locked: !withLinks,
    lockReason: acc.lockReason,
    description: c.description || '',
    scheduledAt: c.scheduled_at || '',
    durationMinutes: Number(c.duration_minutes || 0),
    isFree,
    isPublished: bool(c.is_published),
    sortOrder: Number(c.sort_order || 0),
    createdAt: c.created_at,
  };
}

function job(j) {
  const today = new Date().toISOString().slice(0, 10);
  const last = dateOnly(j.last_date);
  return {
    id: j.id,
    title: j.title,
    organization: j.organization,
    description: j.description || '',
    location: j.location || '',
    vacancies: j.vacancies || '',
    qualification: j.qualification || '',
    salary: j.salary || '',
    startDate: dateOnly(j.start_date),
    lastDate: last,
    examDate: dateOnly(j.exam_date),
    links: db.fromJson(j.links, []),
    tags: db.fromJson(j.tags, []),
    isImportant: bool(j.is_important),
    isPublished: bool(j.is_published),
    isOpen: !last || last >= today,
    createdAt: j.created_at,
  };
}

function notification(n) {
  return {
    id: n.id,
    type: n.type,
    title: n.title,
    message: n.message || '',
    link: n.link || '',
    linkLabel: n.link_label || '',
    jobId: n.job_id,
    createdAt: n.created_at,
  };
}

module.exports = { youtubeThumb, user, test, question, questionToRow, note, classItem, job, notification, bool };
