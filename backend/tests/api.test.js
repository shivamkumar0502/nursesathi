// End-to-end API test. Starts the server on a fresh temporary database,
// then checks every feature: auth, roles, tests, scoring, ranks, notes,
// jobs, notifications, settings and admin actions.
//   npm test
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');

const crypto = require('crypto');
const http = require('http');

const PORT = 5099;
const FAKE_RZP_PORT = 5097;
const RZP = { keyId: 'rzp_test_key', secret: 'rzp_test_secret', webhook: 'whsec_test' };
const hmac = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');

// A tiny stand-in for the Razorpay Orders API, so payments can be tested offline.
const fakeOrders = [];
const fakeRazorpay = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const auth = Buffer.from(`${RZP.keyId}:${RZP.secret}`).toString('base64');
    if (req.headers.authorization !== `Basic ${auth}`) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: { description: 'bad key' } }));
    }
    const order = { id: `order_T${fakeOrders.length + 1}`, ...JSON.parse(body || '{}') };
    fakeOrders.push(order);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(order));
  });
});
const BASE = `http://localhost:${PORT}/api`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ns-test-'));
let server;
let passed = 0;

async function call(method, p, body, token) {
  const res = await fetch(BASE + p, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {}
  return { status: res.status, data };
}
const ok = (name) => {
  passed++;
  console.log(`  ✓ ${name}`);
};

async function waitUp() {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`${BASE}/health`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('server did not start');
}

async function main() {
  await new Promise((r) => fakeRazorpay.listen(FAKE_RZP_PORT, r));
  server = spawn(process.execPath, ['src/server.js'], {
    cwd: path.join(__dirname, '..'),
    env: {
      ...process.env,
      PORT: String(PORT),
      DATABASE_URL: process.env.TEST_DATABASE_URL || '',
      SQLITE_FILE: path.join(tmp, 'test.db'),
      UPLOAD_DIR: path.join(tmp, 'uploads'),
      ADMIN_EMAIL: 'admin@test.in',
      ADMIN_PASSWORD: 'Admin@123',
      LOG_REQUESTS: '0',
      AUTH_RATE_LIMIT: '1000',
      API_RATE_LIMIT: '100000',
      WEB_CONCURRENCY: '1',
      REDIS_URL: '',
      RAZORPAY_KEY_ID: RZP.keyId,
      RAZORPAY_KEY_SECRET: RZP.secret,
      RAZORPAY_WEBHOOK_SECRET: RZP.webhook,
      RAZORPAY_API_BASE: `http://localhost:${FAKE_RZP_PORT}`,
    },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  await waitUp();

  console.log('Public');
  let r = await call('GET', '/settings');
  assert.equal(r.status, 200);
  assert.equal(r.data.site.brandHighlight, 'SATHI');
  assert.equal(r.data.site.modules.length, 6);
  ok('site settings load with 6 home tiles');

  r = await call('GET', '/tests');
  assert.equal(r.data.tests.length, 3);
  assert(r.data.tests.every((t) => t.totalQuestions === 5));
  const testId = r.data.tests[0].id;
  ok('3 seeded tests with 5 questions each');

  r = await call('GET', '/tests?kind=pyq');
  assert.equal(r.data.tests.length, 1);
  ok('PYQ filter works');

  r = await call('GET', `/tests/${testId}/questions`);
  assert.equal(r.status, 401);
  ok('questions need login');

  console.log('Auth');
  r = await call('POST', '/auth/register', { name: 'A', email: 'bad', password: '1' });
  assert.equal(r.status, 400);
  ok('bad sign-up is rejected');

  r = await call('POST', '/auth/register', { name: 'Priya Singh', email: 'Priya@Test.in', password: 'secret1', state: 'Bihar' });
  assert.equal(r.status, 201);
  const userToken = r.data.token;
  const userId = r.data.user.id;
  assert.equal(r.data.user.email, 'priya@test.in');
  assert.equal(r.data.user.role, 'user');
  ok('student can sign up (email saved in lower case)');

  r = await call('POST', '/auth/register', { name: 'Priya', email: 'priya@test.in', password: 'secret1' });
  assert.equal(r.status, 409);
  ok('duplicate email is blocked');

  r = await call('POST', '/auth/login', { email: 'priya@test.in', password: 'wrong' });
  assert.equal(r.status, 401);
  r = await call('POST', '/auth/login', { email: 'priya@test.in', password: 'secret1' });
  assert.equal(r.status, 200);
  ok('login checks password');

  r = await call('PUT', '/auth/me', { name: 'Priya S', newPassword: 'newpass1', currentPassword: 'wrong' }, userToken);
  assert.equal(r.status, 400);
  r = await call('PUT', '/auth/me', { name: 'Priya S', newPassword: 'newpass1', currentPassword: 'secret1' }, userToken);
  assert.equal(r.data.user.name, 'Priya S');
  r = await call('POST', '/auth/login', { email: 'priya@test.in', password: 'newpass1' });
  assert.equal(r.status, 200);
  ok('profile update and password change');

  r = await call('GET', '/admin/stats', undefined, userToken);
  assert.equal(r.status, 403);
  ok('students cannot open admin routes');

  r = await call('POST', '/auth/login', { email: 'admin@test.in', password: 'Admin@123' });
  const adminToken = r.data.token;
  assert.equal(r.data.user.role, 'admin');
  ok('admin account is created on first start');

  console.log('Taking a test');
  r = await call('GET', `/tests/${testId}/questions`, undefined, userToken);
  assert.equal(r.data.questions.length, 5);
  assert(r.data.questions.every((q) => q.correctAnswer === undefined && q.explanation === undefined));
  ok('questions are sent WITHOUT answers');

  // get answers through admin to build a known answer sheet
  const full = (await call('GET', `/admin/tests/${testId}/questions`, undefined, adminToken)).data.questions;
  const answers = {};
  full.forEach((q, i) => {
    if (i < 3)
      answers[q.id] = q.correctAnswer; // 3 right
    else if (i === 3) answers[q.id] = q.options.find((o) => o.id !== q.correctAnswer).id; // 1 wrong
  }); // 1 skipped
  r = await call('POST', `/tests/${testId}/submit`, { answers, marked: [full[0].id], timeSpentSeconds: 200 }, userToken);
  assert.equal(r.status, 201);
  const res1 = r.data.result;
  assert.equal(res1.correctCount, 3);
  assert.equal(res1.incorrectCount, 1);
  assert.equal(res1.unattemptedCount, 1);
  assert.equal(res1.score, 2.67);
  assert.equal(res1.accuracy, 75);
  assert.equal(res1.rankStats.rank, 1);
  ok('score is worked out on the server: 3 right, 1 wrong (-0.33) = 2.67');

  r = await call('POST', `/tests/${testId}/submit`, { answers, timeSpentSeconds: 5000 }, userToken);
  assert(r.data.result.timeSpentSeconds <= 15 * 60 + 30);
  ok('fake time is capped to the test duration');

  // a second student who scores better
  r = await call('POST', '/auth/register', { name: 'Rahul', email: 'rahul@test.in', password: 'secret1' });
  const user2 = r.data.token;
  const allRight = Object.fromEntries(full.map((q) => [q.id, q.correctAnswer]));
  r = await call('POST', `/tests/${testId}/submit`, { answers: allRight, timeSpentSeconds: 300 }, user2);
  assert.equal(r.data.result.score, 5);
  assert.equal(r.data.result.rankStats.rank, 1);
  assert.equal(r.data.result.rankStats.totalParticipants, 2);
  ok('better student takes rank 1');

  r = await call('GET', `/tests/${testId}/leaderboard`, undefined, userToken);
  assert.equal(r.data.top.length, 2);
  assert.equal(r.data.top[0].name, 'Rahul');
  assert.equal(r.data.me.rank, 2);
  assert.equal(r.data.totalParticipants, 2);
  ok('leaderboard shows best attempt per student and my rank');

  r = await call('GET', '/me/attempts', undefined, userToken);
  assert.equal(r.data.attempts.length, 2);
  assert.equal(r.data.summary.totalAttempts, 2);
  const attemptId = r.data.attempts[1].id;
  ok('my test history');

  r = await call('GET', `/attempts/${attemptId}`, undefined, userToken);
  assert.equal(r.data.questions.length, 5);
  assert(r.data.questions[0].correctAnswer);
  assert(r.data.questions[0].explanation.length > 0);
  ok('solutions with explanations after submit');

  r = await call('GET', `/attempts/${attemptId}`, undefined, user2);
  assert.equal(r.status, 404);
  ok("students cannot see other students' results");

  r = await call('GET', '/admin/tests', undefined, adminToken);
  assert.equal(r.data.tests.find((t) => t.id === testId).attemptsCount, 3);
  ok('attempt counter updates (public list refreshes within 30 s)');

  console.log('Notes');
  r = await call('GET', '/notes');
  assert.equal(r.data.notes.length, 10);
  r = await call('GET', '/notes?category=exam');
  assert.equal(r.data.notes.length, 5);
  r = await call('GET', '/notes?q=thiopental');
  assert(r.data.notes.length >= 1);
  ok('notes list, tabs and search');

  console.log('Jobs and notifications');
  r = await call('GET', '/notifications', undefined, userToken);
  const startUnread = r.data.unread;
  assert(startUnread >= 3);
  await call('POST', '/notifications/seen', {}, userToken);
  r = await call('GET', '/notifications', undefined, userToken);
  assert.equal(r.data.unread, 0);
  ok('unread count and mark as seen');

  await new Promise((res) => setTimeout(res, 1100)); // new second for timestamps
  const job = {
    title: 'NORCET 9 Nursing Officer',
    organization: 'AIIMS New Delhi',
    description: 'Apply online.',
    vacancies: '3055',
    startDate: '2026-12-01',
    lastDate: '2099-01-31',
    examDate: '2099-02-20',
    links: [
      { label: 'Official notice', url: 'https://www.aiimsexams.ac.in/' },
      { label: 'Apply online', url: 'https://www.aiimsexams.ac.in/apply' },
    ],
    tags: ['AIIMS'],
    isImportant: true,
    notifyUsers: true,
  };
  r = await call('POST', '/admin/jobs', { ...job, links: [{ label: 'x', url: 'javascript:alert(1)' }] }, adminToken);
  assert.equal(r.status, 400);
  ok('unsafe links are rejected');

  r = await call('POST', '/admin/jobs', job, adminToken);
  assert.equal(r.status, 201);
  const jobId = r.data.job.id;
  assert.equal(r.data.job.links.length, 2);
  assert.equal(r.data.job.lastDate, '2099-01-31');
  ok('admin adds a job with dates and links');

  r = await call('GET', '/notifications', undefined, userToken);
  assert.equal(r.data.unread, 1);
  assert.equal(r.data.notifications[0].link, `/jobs/${jobId}`);
  assert(r.data.notifications[0].message.includes('2099-01-31'));
  ok('students get a notification for the new job');

  r = await call('GET', '/jobs?status=open');
  assert.equal(r.data.jobs[0].id, jobId);
  ok('important job is pinned at the top');

  await call(
    'POST',
    '/admin/jobs',
    { ...job, title: 'Old closed job', lastDate: '2020-01-01', isImportant: false, notifyUsers: false },
    adminToken
  );
  r = await call('GET', '/jobs?status=closed');
  assert.equal(r.data.jobs.length, 1);
  assert.equal(r.data.jobs[0].isOpen, false);
  r = await call('GET', '/jobs?q=norcet');
  assert.equal(r.data.jobs.length, 1);
  ok('open / closed filter and search');

  r = await call('PUT', `/admin/jobs/${jobId}`, { ...job, isPublished: false, notifyUsers: false }, adminToken);
  r = await call('GET', `/jobs/${jobId}`);
  assert.equal(r.status, 404);
  ok('hidden jobs are not shown to students');

  r = await call(
    'POST',
    '/admin/notifications',
    { title: 'Admit card out', message: 'Download now', link: 'https://example.com', linkLabel: 'Download' },
    adminToken
  );
  assert.equal(r.status, 201);
  r = await call('POST', '/admin/notifications', { title: 'Bad', link: 'javascript:x' }, adminToken);
  assert.equal(r.status, 400);
  r = await call('GET', '/notifications');
  assert.equal(r.data.notifications[0].title, 'Admit card out');
  ok('admin sends a general notification');

  console.log('Admin content management');
  r = await call(
    'POST',
    '/admin/tests',
    { title: 'New Grand Mock', examType: 'AIIMS NORCET', durationMinutes: 10, negativeMarking: 0.25, tags: ['New'] },
    adminToken
  );
  const newTest = r.data.test.id;
  r = await call(
    'POST',
    `/admin/tests/${newTest}/questions`,
    {
      question: 'Q?',
      options: [
        { id: 'A', text: 'x' },
        { id: 'B', text: 'y' },
      ],
      correctAnswer: 'C',
    },
    adminToken
  );
  assert.equal(r.status, 400);
  ok('question with an answer that is not an option is rejected');
  r = await call(
    'POST',
    `/admin/tests/${newTest}/questions`,
    {
      question: 'Normal adult heart rate?',
      options: [
        { id: 'A', text: '60-100' },
        { id: 'B', text: '20-40' },
      ],
      correctAnswer: 'A',
      explanation: ['Normal range'],
    },
    adminToken
  );
  assert.equal(r.status, 201);
  const qid = r.data.question.id;
  r = await call(
    'POST',
    `/admin/tests/${newTest}/questions/import`,
    full.slice(0, 2).map(({ id: _id, testId: _t, ...q }) => q),
    adminToken
  );
  assert.equal(r.data.imported, 2);
  r = await call(
    'PUT',
    `/admin/questions/${qid}`,
    {
      question: 'Normal adult pulse rate?',
      options: [
        { id: 'A', text: '60-100' },
        { id: 'B', text: '20-40' },
      ],
      correctAnswer: 'A',
    },
    adminToken
  );
  assert.equal(r.data.question.question, 'Normal adult pulse rate?');
  r = await call('GET', '/tests');
  assert.equal(r.data.tests.find((t) => t.id === newTest).totalQuestions, 3);
  ok('admin creates a test, adds, imports and edits questions (students see it at once)');

  await call(
    'PUT',
    `/admin/tests/${newTest}`,
    { title: 'New Grand Mock', examType: 'AIIMS NORCET', durationMinutes: 10, negativeMarking: 0.25, isPublished: false },
    adminToken
  );
  r = await call('GET', '/tests');
  assert(!r.data.tests.some((t) => t.id === newTest));
  ok('hiding a test removes it from the student list');
  await call('DELETE', `/admin/questions/${qid}`, undefined, adminToken);
  await call('DELETE', `/admin/tests/${newTest}`, undefined, adminToken);

  const badPdf = await fetch(`${BASE}/admin/uploads/pdf?filename=bad.pdf`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/pdf' },
    body: Buffer.from('not a pdf'),
  });
  assert.equal(badPdf.status, 400);

  const upPdf = await fetch(`${BASE}/admin/uploads/pdf?filename=Cardiac%20Notes.pdf`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/pdf' },
    body: Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF'),
  });
  assert.equal(upPdf.status, 201);
  const pdfFile = (await upPdf.json()).file;
  assert(pdfFile.url.startsWith('/api/uploads/'));

  const fetchedPdf = await fetch(`http://localhost:${PORT}${pdfFile.url}`);
  assert.equal(fetchedPdf.status, 200);
  assert.equal(fetchedPdf.headers.get('content-type'), 'application/pdf');

  r = await call(
    'POST',
    '/admin/notes',
    {
      title: 'Shock',
      subject: 'MSN',
      chapter: 'Emergency Care',
      content: 'Signs of shock',
      keyPoints: ['Low BP'],
      pdfUrl: pdfFile.url,
      pdfName: pdfFile.name,
      pdfSize: pdfFile.size,
      category: 'exam',
    },
    adminToken
  );
  assert.equal(r.status, 201);
  const noteId = r.data.note.id;
  assert.equal(r.data.note.chapter, 'Emergency Care');
  r = await call('GET', '/notes?q=emergency');
  const mine = r.data.notes.filter((n) => n.chapter === 'Emergency Care');
  assert.equal(mine.length, 1);
  assert.equal(mine[0].pdfUrl.split('?')[0], pdfFile.url.split('?')[0]);
  assert.match(mine[0].pdfUrl, /\?exp=\d+&sig=[0-9a-f]{32}$/);
  const pdfPath = pdfFile.url.split('?')[0];
  assert.equal((await fetch(`http://localhost:${PORT}${pdfPath}`)).status, 403);
  assert.equal((await fetch(`http://localhost:${PORT}${mine[0].pdfUrl}`)).status, 200);
  assert.equal((await fetch(`http://localhost:${PORT}${mine[0].pdfUrl.replace(/sig=./, 'sig=0')}`)).status, 403);
  r = await call('GET', '/admin/notes', undefined, adminToken);
  const stored = r.data.notes.find((n) => n.id === noteId);
  r = await call('PUT', `/admin/notes/${noteId}`, { ...stored, title: 'Shock (edited)' }, adminToken);
  assert.equal(r.status, 200);
  assert.equal((await fetch(`http://localhost:${PORT}${r.data.note.pdfUrl}`)).status, 200);
  ok('PDF links are signed and expire; plain or changed links are refused');
  await call('DELETE', `/admin/notes/${noteId}`, undefined, adminToken);
  const deletedPdf = await fetch(`http://localhost:${PORT}${pdfFile.url}`);
  assert.equal(deletedPdf.status, 404);
  ok('admin uploads PDF, adds chapter notes, and deletes note + PDF');

  r = await call(
    'POST',
    '/admin/classes',
    {
      title: 'Cardiac Emergencies Live',
      subject: 'MSN',
      chapter: 'Cardiology',
      instructor: 'Faculty',
      type: 'live',
      status: 'live',
      videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      notifyUsers: true,
    },
    adminToken
  );
  assert.equal(r.status, 201);
  const classId = r.data.classItem.id;
  r = await call('GET', '/classes');
  const guestCls = r.data.classes.find((c) => c.id === classId);
  assert.equal(guestCls.locked, true);
  assert.equal(guestCls.videoUrl, '');
  r = await call('GET', '/classes', undefined, userToken);
  const userCls = r.data.classes.find((c) => c.id === classId);
  assert.equal(userCls.locked, false);
  assert.equal(userCls.videoUrl, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  r = await call(
    'PUT',
    `/admin/classes/${classId}`,
    {
      title: 'Cardiac Emergencies Recorded',
      subject: 'MSN',
      chapter: 'Cardiology',
      type: 'recorded',
      status: 'recorded',
      videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    },
    adminToken
  );
  assert.equal(r.status, 200);
  assert.equal(r.data.classItem.status, 'recorded');
  await call('DELETE', `/admin/classes/${classId}`, undefined, adminToken);
  ok('admin creates, edits, deletes classes; guests see locked state');

  r = await call(
    'PUT',
    '/admin/settings',
    {
      heroRibbon: 'New Ribbon',
      modules: [{ label: 'Jobs', sub: 'Alerts', icon: 'Briefcase', color: 'amber', link: '/jobs' }],
      hacker: 'x',
    },
    adminToken
  );
  r = await call('GET', '/settings');
  assert.equal(r.data.site.heroRibbon, 'New Ribbon');
  assert.equal(r.data.site.modules.length, 1);
  assert.equal(r.data.site.hacker, undefined);
  await call('POST', '/admin/settings/reset', {}, adminToken);
  r = await call('GET', '/settings');
  assert.equal(r.data.site.modules.length, 6);
  ok('admin edits site texts and tiles; unknown keys ignored; reset works');

  console.log('Admin user management');
  r = await call('GET', '/admin/users?q=priya', undefined, adminToken);
  assert.equal(r.data.users.length, 1);
  r = await call('PATCH', `/admin/users/${userId}`, { isBlocked: true }, adminToken);
  r = await call('GET', '/me/attempts', undefined, userToken);
  assert.equal(r.status, 403);
  r = await call('POST', '/auth/login', { email: 'priya@test.in', password: 'newpass1' });
  assert.equal(r.status, 403);
  await call('PATCH', `/admin/users/${userId}`, { isBlocked: false }, adminToken);
  ok('block / unblock a student');

  r = await call('PATCH', `/admin/users/${userId}`, { role: 'admin' }, adminToken);
  r = await call('GET', '/admin/stats', undefined, userToken);
  assert.equal(r.status, 200);
  await call('PATCH', `/admin/users/${userId}`, { role: 'user' }, adminToken);
  ok('make admin / remove admin');

  const me = (await call('GET', '/auth/me', undefined, adminToken)).data.user;
  r = await call('PATCH', `/admin/users/${me.id}`, { role: 'user' }, adminToken);
  assert.equal(r.status, 400);
  ok('admin cannot remove own admin access by mistake');

  r = await call('GET', '/admin/stats', undefined, adminToken);
  assert.equal(r.data.users, 3);
  assert.equal(r.data.attempts, 3);
  r = await call('GET', '/admin/attempts', undefined, adminToken);
  assert.equal(r.data.total, 3);
  ok('dashboard numbers and results list');

  console.log('Premium content');
  const upload = (type, buf) =>
    fetch(`${BASE}/admin/uploads/image?filename=thumb.png`, {
      method: 'POST',
      headers: { 'Content-Type': type, Authorization: `Bearer ${adminToken}` },
      body: buf,
    });
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
  let up = await upload('image/png', png);
  assert.equal(up.status, 201);
  const thumb = (await up.json()).file;
  up = await upload('image/png', Buffer.from('this is not really an image at all'));
  assert.equal(up.status, 400);
  const served = await fetch(`http://localhost:${PORT}${thumb.url}`);
  assert.equal(served.headers.get('content-type'), 'image/png');
  assert.match(served.headers.get('cache-control'), /immutable/);
  ok('admin uploads a thumbnail image; fake images are rejected');

  r = await call(
    'POST',
    '/admin/classes',
    {
      title: 'Premium Cardiology Lecture',
      subject: 'MSN',
      videoUrl: 'https://www.youtube.com/watch?v=PAIDvideo01',
      thumbnailUrl: thumb.url,
      isFree: false,
    },
    adminToken
  );
  assert.equal(r.status, 201);
  const paidClassId = r.data.classItem.id;
  r = await call('GET', '/classes', undefined, userToken);
  let paid = r.data.classes.find((c) => c.id === paidClassId);
  assert.equal(paid.locked, true);
  assert.equal(paid.lockReason, 'premium');
  assert.equal(paid.videoUrl, '');
  assert.equal(paid.thumbnailUrl, thumb.url);
  r = await call('GET', '/classes');
  assert.equal(r.data.classes.find((c) => c.id === paidClassId).lockReason, 'login');
  r = await call('GET', '/classes?access=premium', undefined, userToken);
  assert(r.data.classes.every((c) => !c.isFree));
  r = await call('GET', '/classes?limit=1&page=1', undefined, userToken);
  assert.equal(r.data.classes.length, 1);
  assert.equal(r.data.hasMore, true);
  assert(r.data.total >= 2 && r.data.hasPremium === true && r.data.subjects.includes('MSN'));
  r = await call('GET', `/classes?limit=1&page=${r.data.total}`, undefined, userToken);
  assert.equal(r.data.hasMore, false);
  ok('Premium video is locked for free students (no video link sent)');

  r = await call(
    'POST',
    '/admin/tests',
    { title: 'RRB Premium Grand Mock', examType: 'RRB', durationMinutes: 10, negativeMarking: 0.25, isFree: false },
    adminToken
  );
  const paidTestId = r.data.test.id;
  await call(
    'POST',
    `/admin/tests/${paidTestId}/questions`,
    {
      question: 'Normal adult pulse?',
      options: [
        { id: 'A', text: '60-100' },
        { id: 'B', text: '20-40' },
      ],
      correctAnswer: 'A',
    },
    adminToken
  );
  r = await call('GET', `/tests/${paidTestId}/questions`, undefined, userToken);
  assert.equal(r.status, 403);
  assert.equal(r.data.code, 'PREMIUM_REQUIRED');
  r = await call('POST', `/tests/${paidTestId}/submit`, { answers: {} }, userToken);
  assert.equal(r.status, 403);
  r = await call('GET', '/tests?examType=RRB');
  assert.equal(r.data.tests.length, 1);
  assert.equal(r.data.tests[0].isFree, false);
  ok('Premium test is blocked for free students; RRB category filter works');

  r = await call(
    'POST',
    '/admin/notes',
    { title: 'Premium ECG Notes', subject: 'MSN', content: 'Secret ECG content', isFree: false },
    adminToken
  );
  const paidNoteId = r.data.note.id;
  r = await call('GET', '/notes?q=ecg', undefined, userToken);
  let pn = r.data.notes.find((n) => n.id === paidNoteId);
  assert.equal(pn.locked, true);
  assert.equal(pn.content, '');
  r = await call('GET', '/notes?q=secret', undefined, userToken);
  assert(!r.data.notes.some((n) => n.id === paidNoteId && n.content));
  ok('Premium notes are hidden from free students');

  r = await call('PATCH', `/admin/users/${userId}`, { premiumDays: 30 }, adminToken);
  assert.equal(r.status, 200);
  assert.equal(r.data.user.isPremium, true);
  r = await call('GET', '/auth/me', undefined, userToken);
  assert.equal(r.data.user.isPremium, true);
  r = await call('GET', '/classes', undefined, userToken);
  paid = r.data.classes.find((c) => c.id === paidClassId);
  assert.equal(paid.locked, false);
  assert.equal(paid.videoUrl, 'https://www.youtube.com/watch?v=PAIDvideo01');
  r = await call('GET', `/tests/${paidTestId}/questions`, undefined, userToken);
  assert.equal(r.status, 200);
  r = await call('GET', '/notes?q=ecg', undefined, userToken);
  assert.equal(r.data.notes.find((n) => n.id === paidNoteId).content, 'Secret ECG content');
  r = await call('GET', '/admin/users?plan=premium', undefined, adminToken);
  assert.equal(r.data.users.length, 1);
  ok('admin gives 30 days Premium: videos, tests and notes unlock');

  r = await call('PATCH', `/admin/users/${userId}`, { premiumDays: 0 }, adminToken);
  assert.equal(r.data.user.isPremium, false);
  r = await call('GET', `/tests/${paidTestId}/questions`, undefined, userToken);
  assert.equal(r.status, 403);
  await call('DELETE', `/admin/classes/${paidClassId}`, undefined, adminToken);
  assert.equal((await fetch(`http://localhost:${PORT}${thumb.url}`)).status, 404);
  await call('DELETE', `/admin/tests/${paidTestId}`, undefined, adminToken);
  await call('DELETE', `/admin/notes/${paidNoteId}`, undefined, adminToken);
  ok('removing Premium locks content again; deleting a class deletes its thumbnail');

  console.log('Online payments (Razorpay)');
  r = await call('GET', '/payments/plans');
  assert.equal(r.data.enabled, true);
  assert.equal(r.data.keyId, RZP.keyId);
  assert(r.data.plans.some((p) => p.id === '6m'));
  r = await call('POST', '/payments/order', { planId: '6m' });
  assert.equal(r.status, 401);
  r = await call('POST', '/payments/order', { planId: 'nope' }, userToken);
  assert.equal(r.status, 400);
  r = await call('POST', '/payments/order', { planId: '6m' }, userToken);
  assert.equal(r.status, 201);
  const order1 = r.data.orderId;
  assert.equal(r.data.amount, 49900);
  assert.equal(fakeOrders.at(-1).amount, 49900);
  ok('student creates an order for a plan (amount from the server, not the browser)');

  r = await call(
    'POST',
    '/payments/verify',
    { razorpay_order_id: order1, razorpay_payment_id: 'pay_1', razorpay_signature: 'f'.repeat(64) },
    userToken
  );
  assert.equal(r.status, 400);
  const goodSig = hmac(RZP.secret, `${order1}|pay_1`);
  r = await call(
    'POST',
    '/payments/verify',
    { razorpay_order_id: order1, razorpay_payment_id: 'pay_1', razorpay_signature: goodSig },
    adminToken
  );
  assert.equal(r.status, 404);
  r = await call(
    'POST',
    '/payments/verify',
    { razorpay_order_id: order1, razorpay_payment_id: 'pay_1', razorpay_signature: goodSig },
    userToken
  );
  assert.equal(r.status, 200);
  assert.equal(r.data.user.isPremium, true);
  const until1 = r.data.user.premiumUntil;
  const days = (new Date(until1) - Date.now()) / 864e5;
  assert(days > 179.9 && days <= 180);
  r = await call(
    'POST',
    '/payments/verify',
    { razorpay_order_id: order1, razorpay_payment_id: 'pay_1', razorpay_signature: goodSig },
    userToken
  );
  assert.equal(r.data.user.premiumUntil, until1);
  ok('wrong signature is refused; correct one gives 180 days once (repeat does not add more)');

  r = await call('POST', '/payments/order', { planId: '3m' }, userToken);
  const order2 = r.data.orderId;
  const event = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_2', order_id: order2 } } } });
  const hook = (body, sig) =>
    fetch(`${BASE}/payments/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Razorpay-Signature': sig },
      body,
    });
  assert.equal((await hook(event, hmac('wrong', event))).status, 400);
  assert.equal((await hook(event, hmac(RZP.webhook, event))).status, 200);
  assert.equal((await hook(event, hmac(RZP.webhook, event))).status, 200);
  r = await call('GET', '/auth/me', undefined, userToken);
  const added = (new Date(r.data.user.premiumUntil) - new Date(until1)) / 864e5;
  assert(Math.abs(added - 90) < 0.01);
  ok('webhook adds 90 more days once, even if Razorpay sends it twice');

  r = await call('GET', '/admin/payments', undefined, adminToken);
  assert.equal(r.data.total, 2);
  assert.equal(r.data.paidTotalRupees, 499 + 299);
  assert(r.data.payments.every((p) => p.status === 'paid'));
  r = await call(
    'PUT',
    '/admin/settings',
    {
      premiumPlans: [
        { id: 'x', name: 'Bad', days: 0, price: 10 },
        { id: '1m', name: '1 Month', days: 30, price: 99 },
      ],
    },
    adminToken
  );
  assert.deepEqual(
    r.data.site.premiumPlans.map((p) => p.id),
    ['1m']
  );
  await call('POST', '/admin/settings/reset', {}, adminToken);
  await call('PATCH', `/admin/users/${userId}`, { premiumDays: 0 }, adminToken);
  ok('admin sees payments and total; bad plans are dropped');

  console.log('Safety');
  r = await call('GET', '/me/attempts', undefined, 'not-a-token');
  assert.equal(r.status, 401);
  r = await fetch(`${BASE}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad json' });
  assert.equal(r.status, 400);
  r = await call('GET', '/nope');
  assert.equal(r.status, 404);
  ok('bad token, bad JSON and unknown routes are handled');

  console.log(`\nAll ${passed} checks passed.`);
}

main()
  .catch((e) => {
    console.error('\nTEST FAILED:', e.message);
    console.error(e.stack);
    process.exitCode = 1;
  })
  .finally(async () => {
    fakeRazorpay.close();
    if (server && server.exitCode === null) {
      server.kill();
      await new Promise((r) => server.once('exit', r));
    }
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
    } catch {}
  });
