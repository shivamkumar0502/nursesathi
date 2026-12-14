// Sends small messages (like "clear this cache") to every server process.
//   - With REDIS_URL: Redis publish/subscribe reaches every server and worker.
//   - Without Redis, in cluster mode (WEB_CONCURRENCY > 1): the primary process
//     passes the message to all its workers.
//   - Single process: the message is only handled here.
const cluster = require('cluster');
const crypto = require('crypto');
const config = require('./config');

const CHANNEL = 'ns:bus';
const me = crypto.randomBytes(6).toString('hex');
const handlers = new Map();
let sub = null;

function handle(msg) {
  if (!msg || msg.from === me) return;
  const fn = handlers.get(msg.type);
  if (fn) fn(msg.payload);
}

function on(type, fn) {
  handlers.set(type, fn);
  start();
}

let started = false;
function start() {
  if (started) return;
  started = true;
  if (config.redisUrl) {
    const Redis = require('ioredis');
    sub = new Redis(config.redisUrl, { maxRetriesPerRequest: null });
    sub.on('error', (e) => console.warn('[bus]', e.message));
    sub.subscribe(CHANNEL).catch((e) => console.warn('[bus] subscribe failed:', e.message));
    sub.on('message', (_ch, raw) => {
      try {
        handle(JSON.parse(raw));
      } catch {
        /* ignore bad message */
      }
    });
  } else if (cluster.isWorker) {
    process.on('message', (m) => m && m.nsBus && handle(m.nsBus));
  }
}

function broadcast(type, payload) {
  const msg = { type, payload, from: me };
  if (config.redisUrl) {
    require('./redis')
      .getRedis()
      .publish(CHANNEL, JSON.stringify(msg))
      .catch((e) => console.warn('[bus] publish failed:', e.message));
  } else if (cluster.isWorker && process.send) {
    process.send({ nsBus: msg });
  }
}

// Called in the cluster primary: pass worker messages on to all workers.
function relayInPrimary() {
  cluster.on('message', (_worker, m) => {
    if (!m || !m.nsBus) return;
    for (const w of Object.values(cluster.workers)) if (w && w.isConnected()) w.send(m);
  });
}

function stop() {
  if (sub) sub.disconnect();
}

module.exports = { on, broadcast, relayInPrimary, stop };
