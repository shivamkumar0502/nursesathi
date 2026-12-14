// Checks that several server processes stay in step:
//   1. Two separate servers sharing Redis (REDIS_URL): an admin change on one
//      server shows at once on the other, blocking a user works everywhere, and
//      the login limit is shared.
//   2. One server with 2 workers and no Redis: workers pass cache clears to each other.
//   npm run test:multi        (needs redis-server installed for part 1)
const { spawn, spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ns-multi-'));
const procs = [];
let passed = 0;
const ok = (name) => {
  passed++;
  console.log(`  ✓ ${name}`);
};
// A GET on a brand-new connection, so the cluster can hand it to any worker.
function freshGet(port, p) {
  return new Promise((resolve, reject) => {
    require('http')
      .get({ host: 'localhost', port, path: `/api${p}`, agent: false, headers: { Connection: 'close' } }, (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => resolve(JSON.parse(body)));
      })
      .on('error', reject);
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(port, method, p, body, token) {
  const res = await fetch(`http://localhost:${port}/api${p}`, {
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

async function waitUp(port) {
  for (let i = 0; i < 75; i++) {
    try {
      if ((await fetch(`http://localhost:${port}/api/health`)).ok) return;
    } catch {}
    await sleep(200);
  }
  throw new Error(`server on ${port} did not start`);
}

function startApi(port, env) {
  const p = spawn(process.execPath, ['src/server.js'], {
    cwd: path.join(__dirname, '..'),
    env: {
      ...process.env,
      PORT: String(port),
      DATABASE_URL: '',
      SQLITE_FILE: path.join(tmp, env.DB || 'shared.db'),
      UPLOAD_DIR: path.join(tmp, 'uploads'),
      ADMIN_EMAIL: 'admin@test.in',
      ADMIN_PASSWORD: 'Admin@123',
      LOG_REQUESTS: '0',
      API_RATE_LIMIT: '100000',
      CACHE_TTL_SECONDS: '300', // long, so only the broadcast can explain fresh data
      ...env,
    },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  procs.push(p);
  return p;
}

const login = async (port) => (await call(port, 'POST', '/auth/login', { email: 'admin@test.in', password: 'Admin@123' })).data.token;
const newClass = (title) => ({ title, videoUrl: 'https://www.youtube.com/watch?v=abcdefghijk' });

async function withRedis() {
  if (spawnSync('which', ['redis-server']).status !== 0) {
    console.log('  - redis-server not installed: skipping the Redis part');
    return;
  }
  const redisPort = 6391;
  procs.push(spawn('redis-server', ['--port', String(redisPort), '--save', '', '--appendonly', 'no'], { stdio: 'ignore' }));
  await sleep(500);
  const env = { REDIS_URL: `redis://127.0.0.1:${redisPort}`, WEB_CONCURRENCY: '1', AUTH_RATE_LIMIT: '4' };
  startApi(5201, env);
  await waitUp(5201); // first server creates the database
  startApi(5202, env);
  await waitUp(5202);
  assert.equal((await call(5201, 'GET', '/health')).data.redis, true);

  const admin = await login(5201);
  // fill the cache on server B
  const before = (await call(5202, 'GET', '/classes')).data.classes.length;
  const created = await call(5201, 'POST', '/admin/classes', newClass('Made on server A'), admin);
  assert.equal(created.status, 201);
  await sleep(150);
  const after = (await call(5202, 'GET', '/classes')).data.classes;
  assert.equal(after.length, before + 1);
  ok('class added on server A shows at once on server B (cache cleared through Redis)');

  const reg = await call(5202, 'POST', '/auth/register', { name: 'Multi User', email: 'multi@test.in', password: 'secret1' });
  const userToken = reg.data.token;
  assert.equal((await call(5202, 'GET', '/me/attempts', undefined, userToken)).status, 200); // status cached on B
  await call(5201, 'PATCH', `/admin/users/${reg.data.user.id}`, { isBlocked: true }, admin);
  await sleep(150);
  assert.equal((await call(5202, 'GET', '/me/attempts', undefined, userToken)).status, 403);
  ok('blocking a student on server A stops them on server B at once');

  // AUTH_RATE_LIMIT=4 per IP, shared. 2 logins already used above + register = 3 hits on auth routes.
  const codes = [];
  for (const port of [5201, 5202, 5201, 5202]) {
    codes.push((await call(port, 'POST', '/auth/login', { email: 'x@test.in', password: 'wrong' })).status);
  }
  assert(codes.includes(429), `expected a 429, got ${codes}`);
  ok('login limit is shared between servers');
}

async function clusterWithoutRedis() {
  startApi(5203, { DB: 'cluster.db', WEB_CONCURRENCY: '2', REDIS_URL: '', AUTH_RATE_LIMIT: '1000' });
  await waitUp(5203);
  await sleep(1500); // let both workers start
  const admin = await login(5203);
  const pids = new Set();
  for (let i = 0; i < 6; i++) pids.add((await freshGet(5203, '/health')).pid);
  for (let i = 0; i < 6; i++) await freshGet(5203, '/classes'); // fills each worker's cache
  assert(pids.size >= 2, 'requests did not reach both workers');
  await call(5203, 'POST', '/admin/classes', newClass('Cluster class'), admin);
  await sleep(150);
  for (let i = 0; i < 12; i++) {
    const r = await freshGet(5203, '/classes');
    assert(
      r.classes.some((c) => c.title === 'Cluster class'),
      'a worker still served old cached data'
    );
  }
  ok('2 workers share cache clears without Redis');
}

async function main() {
  console.log('Several servers with Redis');
  await withRedis();
  console.log('One server, two workers, no Redis');
  await clusterWithoutRedis();
  console.log(`\nAll ${passed} checks passed.`);
}

main()
  .catch((e) => {
    console.error('\nTEST FAILED:', e.message);
    process.exitCode = 1;
  })
  .finally(() => {
    for (const p of procs) p.kill('SIGTERM');
    setTimeout(() => fs.rmSync(tmp, { recursive: true, force: true }), 1500);
  });
