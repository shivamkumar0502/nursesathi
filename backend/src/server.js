// Starts the API. With WEB_CONCURRENCY > 1 (or 0 = all CPU cores) it runs
// several worker processes so the server uses every CPU core.
const cluster = require('cluster');
const os = require('os');
const config = require('./config');
const { db, ensureSchema } = require('./db');
const { seedIfEmpty } = require('./seed/seed');

// Stops a production server from starting with settings that break at scale or are unsafe.
function checkProductionConfig() {
  if (config.nodeEnv !== 'production') return;
  const problems = [];
  if (!process.env.JWT_SECRET || config.jwtSecret.length < 32 || /change|please/i.test(config.jwtSecret))
    problems.push('JWT_SECRET must be a long random string (32+ characters).');
  if (!process.env.ADMIN_PASSWORD || config.adminPassword === 'Admin@12345') problems.push('ADMIN_PASSWORD must be changed.');
  if (problems.length) {
    console.error(`[api] cannot start in production:\n - ${problems.join('\n - ')}`);
    process.exit(1);
  }
  if (!config.databaseUrl) console.warn('[api] warning: using SQLite in production. Use PostgreSQL (DATABASE_URL) for many users.');
  if (!require('./storage').isS3Enabled())
    console.warn('[api] warning: uploads are saved on this server disk. Use S3 / Cloudflare R2 when you run more than one server.');
}

async function prepare() {
  checkProductionConfig();
  await ensureSchema();
  await seedIfEmpty();
}

process.on('unhandledRejection', (e) => console.error('[api] unhandled error:', e));

function startWorker() {
  const app = require('./app');
  const server = app.listen(config.port, () => {
    console.log(`[api] worker ${process.pid} listening on http://localhost:${config.port}`);
  });
  server.keepAliveTimeout = 65000;
  const stop = () => {
    require('./bus').stop();
    server.close(() => db.destroy().then(() => process.exit(0)));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.on('disconnect', () => process.exit(0)); // primary went away
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

const workers = config.workers === 0 ? os.cpus().length : config.workers;

if (workers > 1 && cluster.isPrimary) {
  prepare()
    .then(() => {
      console.log(`[api] primary ${process.pid} starting ${workers} workers`);
      require('./bus').relayInPrimary();
      for (let i = 0; i < workers; i++) cluster.fork();
      let stopping = false;
      cluster.on('exit', (w, code) => {
        if (stopping) return;
        console.log(`[api] worker ${w.process.pid} stopped (${code}); starting a new one`);
        cluster.fork();
      });
      const stopAll = () => {
        stopping = true;
        for (const w of Object.values(cluster.workers)) w.process.kill('SIGTERM');
        setTimeout(() => process.exit(0), 3000).unref();
        cluster.on('exit', () => Object.keys(cluster.workers).length === 0 && process.exit(0));
      };
      process.on('SIGTERM', stopAll);
      process.on('SIGINT', stopAll);
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
} else if (workers > 1) {
  startWorker();
} else {
  prepare()
    .then(startWorker)
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
