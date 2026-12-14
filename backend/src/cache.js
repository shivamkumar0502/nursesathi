// Small in-memory cache with time limit. It keeps hot public data (settings,
// test list, jobs, leaderboards) in memory so the database is not hit on
// every request. Admin changes clear the related keys at once.
// With many server processes each one has its own cache, so the short TTL
// makes sure every process picks up changes within a few seconds.
const config = require('./config');
const bus = require('./bus');

const store = new Map();
const MAX_KEYS = 5000;

function get(key) {
  const hit = store.get(key);
  if (!hit) return undefined;
  if (hit.expires < Date.now()) {
    store.delete(key);
    return undefined;
  }
  return hit.value;
}

function set(key, value, ttlSeconds = config.cacheTtlSeconds) {
  if (store.size >= MAX_KEYS) {
    // drop the oldest entry
    store.delete(store.keys().next().value);
  }
  store.set(key, { value, expires: Date.now() + ttlSeconds * 1000 });
}

function clearLocal(prefix) {
  if (!prefix) return store.clear();
  for (const k of store.keys()) if (k.startsWith(prefix)) store.delete(k);
}

// Clears here and tells every other server process to clear too.
function clear(prefix) {
  clearLocal(prefix);
  bus.broadcast('cache-clear', prefix || '');
}
bus.on('cache-clear', (prefix) => clearLocal(prefix));

async function wrap(key, fn, ttlSeconds) {
  const hit = get(key);
  if (hit !== undefined) return hit;
  const value = await fn();
  set(key, value, ttlSeconds);
  return value;
}

module.exports = { get, set, clear, wrap };
