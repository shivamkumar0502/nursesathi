// Load test: fills a fresh database with 10,000 students and 10,000 results,
// then sends many requests at once, like a busy exam evening.
//   npm run load-test
// Options (env): LOAD_CONNECTIONS (default 200), LOAD_SECONDS (default 15),
//                WEB_CONCURRENCY for the server (default 0 = all CPU cores)
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const autocannon = require('autocannon');
const jwt = require('jsonwebtoken');

const PORT = 5098;
const BASE = `http://localhost:${PORT}`;
const USERS = Number(process.env.LOAD_USERS || 10000);
const CONN = Number(process.env.LOAD_CONNECTIONS || 200);
const SECS = Number(process.env.LOAD_SECONDS || 15);
const SECRET = 'load-test-secret';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ns-load-'));
const dbFile = path.join(tmp, 'load.db');

const env = {
  ...process.env,
  PORT: String(PORT),
  DATABASE_URL: process.env.TEST_DATABASE_URL || '',
  SQLITE_FILE: dbFile,
  JWT_SECRET: SECRET,
  LOG_REQUESTS: '0',
  NODE_ENV: 'production',
  API_RATE_LIMIT: '100000000', // all test traffic comes from one IP
  AUTH_RATE_LIMIT: '100000000',
  WEB_CONCURRENCY: process.env.WEB_CONCURRENCY ?? '0',
};

async function fillDatabase() {
  Object.assign(process.env, { SQLITE_FILE: dbFile, DATABASE_URL: env.DATABASE_URL });
  const { db, ensureSchema } = require('../src/db');
  const { seedIfEmpty } = require('../src/seed/seed');
  const { hashPassword } = require('../src/middleware/auth');
  await ensureSchema();
  await seedIfEmpty();
  const hash = await hashPassword('student123');
  const tests = await db('tests').select('id');
  const states = ['Bihar', 'Delhi', 'Rajasthan', 'Kerala', 'Punjab', 'Uttar Pradesh'];
  const t0 = Date.now();
  for (let i = 0; i < USERS; i += 500) {
    const rows = [];
    for (let j = i; j < Math.min(USERS, i + 500); j++) {
      rows.push({
        name: `Student ${j}`,
        email: `student${j}@load.test`,
        password_hash: hash,
        role: 'user',
        state: states[j % states.length],
      });
    }
    await db('users').insert(rows);
  }
  const ids = (await db('users').where('email', 'like', '%@load.test').select('id')).map((r) => r.id);
  for (let i = 0; i < ids.length; i += 500) {
    const att = [];
    const best = [];
    for (const uid of ids.slice(i, i + 500)) {
      const t = tests[uid % tests.length].id;
      const correct = uid % 6;
      const score = Math.max(0, Math.round((correct - (5 - correct) * 0.33) * 100) / 100);
      const row = {
        user_id: uid,
        test_id: t,
        answers: '{}',
        marked: '[]',
        correct,
        incorrect: 5 - correct,
        unattempted: 0,
        total: 5,
        score,
        accuracy: correct * 20,
        time_spent: 100 + (uid % 500),
      };
      att.push(row);
      best.push({ test_id: t, user_id: uid, score, accuracy: row.accuracy, time_spent: row.time_spent });
    }
    await db('attempts').insert(att);
    await db('test_best').insert(best);
  }
  console.log(`Filled database: ${ids.length} students and ${ids.length} results in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const firstTest = tests[0].id;
  const questions = await db('questions').where({ test_id: firstTest }).select('id', 'correct_answer');
  await db.destroy();
  return { ids, firstTest, questions };
}

async function waitUp() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${BASE}/api/health`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('server did not start');
}

function run(title, opts) {
  return new Promise((resolve, reject) => {
    autocannon({ url: BASE, connections: CONN, duration: SECS, ...opts }, (err, r) => {
      if (err) return reject(err);
      const non2xx = r.non2xx + r.errors + r.timeouts;
      if (non2xx) console.log('  status codes:', JSON.stringify(r.statusCodeStats), 'errors:', r.errors, 'timeouts:', r.timeouts);
      console.log(
        `\n${title}\n  requests/sec: ${Math.round(r.requests.average).toLocaleString()}   total: ${r.requests.total.toLocaleString()}` +
          `\n  latency ms   avg ${r.latency.average}   p50 ${r.latency.p50}   p97.5 ${r.latency.p97_5}   p99 ${r.latency.p99}` +
          `\n  failed: ${non2xx}`
      );
      resolve({
        title,
        rps: Math.round(r.requests.average),
        p99: r.latency.p99,
        avg: r.latency.average,
        failed: non2xx,
        total: r.requests.total,
      });
    });
  });
}

async function main() {
  const { ids, firstTest, questions } = await fillDatabase();
  const server = spawn(process.execPath, ['src/server.js'], {
    cwd: path.join(__dirname, '..'),
    env,
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  try {
    await waitUp();
    await new Promise((r) => setTimeout(r, 1500)); // let all workers start
    const token = (id) => jwt.sign({ id, role: 'user' }, SECRET, { expiresIn: '1h' });
    const tokens = ids.slice(0, 2000).map(token);
    let k = 0;
    const auth = () => ({ authorization: `Bearer ${tokens[k++ % tokens.length]}` });
    const answers = Object.fromEntries(questions.map((q, i) => [q.id, i % 2 ? q.correct_answer : 'A']));

    console.log(
      `\nServer: ${env.WEB_CONCURRENCY === '0' ? os.cpus().length : env.WEB_CONCURRENCY} worker(s), ${CONN} connections at once, ${SECS} s per scenario, ${env.DATABASE_URL ? 'PostgreSQL' : 'SQLite'}`
    );
    const results = [];

    results.push(
      await run('1) Students opening the home page (settings + tests + jobs + notifications)', {
        requests: [
          { method: 'GET', path: '/api/settings' },
          { method: 'GET', path: '/api/tests?featured=1' },
          { method: 'GET', path: '/api/jobs?status=open&limit=3' },
          { method: 'GET', path: '/api/notifications' },
        ],
      })
    );

    results.push(
      await run('2) Logged-in students: history, bell count, leaderboard with own rank', {
        requests: [
          { method: 'GET', path: '/api/me/attempts?limit=10', setupRequest: (r) => ({ ...r, headers: { ...r.headers, ...auth() } }) },
          { method: 'GET', path: '/api/notifications', setupRequest: (r) => ({ ...r, headers: { ...r.headers, ...auth() } }) },
          {
            method: 'GET',
            path: `/api/tests/${firstTest}/leaderboard?limit=50`,
            setupRequest: (r) => ({ ...r, headers: { ...r.headers, ...auth() } }),
          },
        ],
      })
    );

    results.push(
      await run('3) Exam rush: everyone loads questions and SUBMITS at the same time (writes)', {
        requests: [
          {
            method: 'GET',
            path: `/api/tests/${firstTest}/questions`,
            setupRequest: (r) => ({ ...r, headers: { ...r.headers, ...auth() } }),
          },
          {
            method: 'POST',
            path: `/api/tests/${firstTest}/submit`,
            setupRequest: (r) => ({
              ...r,
              headers: { ...r.headers, ...auth(), 'content-type': 'application/json' },
              body: JSON.stringify({ answers, marked: [], timeSpentSeconds: 400 }),
            }),
          },
        ],
      })
    );

    console.log('\nSummary');
    for (const r of results)
      console.log(
        `  ${r.failed === 0 ? 'PASS' : 'FAIL'}  ${r.rps.toLocaleString().padStart(6)} req/s  p99 ${String(r.p99).padStart(5)} ms  ${r.title}`
      );
    // What 10,000 users need: even if every one of them clicks once every
    // 10 seconds at the same time, that is about 1,000 requests/second.
    const minRps = Math.min(...results.map((r) => r.rps));
    console.log(
      `\n10,000 active students each making a request every 10 s ≈ 1,000 req/s needed. Slowest scenario handled ${minRps.toLocaleString()} req/s.`
    );
    if (results.some((r) => r.failed > 0)) process.exitCode = 1;
  } finally {
    server.kill();
    setTimeout(() => fs.rmSync(tmp, { recursive: true, force: true }), 500);
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
