// Optional Redis connection. Set REDIS_URL when you run more than one server
// (or many workers): caches are cleared on every server at once and request
// limits are shared. Without REDIS_URL everything works on a single server.
const config = require('./config');

let client = null;
function getRedis() {
  if (!config.redisUrl) return null;
  if (!client) {
    const Redis = require('ioredis');
    client = new Redis(config.redisUrl, { maxRetriesPerRequest: 2, enableOfflineQueue: true });
    client.on('error', (e) => console.warn('[redis]', e.message));
  }
  return client;
}

// A rate-limit store shared by all servers (null = keep counts in this process).
function rateLimitStore(prefix) {
  const redis = getRedis();
  if (!redis) return undefined;
  const { RedisStore } = require('rate-limit-redis');
  return new RedisStore({ prefix: `ns:rl:${prefix}:`, sendCommand: (command, ...args) => redis.call(command, ...args) });
}

module.exports = { getRedis, rateLimitStore };
