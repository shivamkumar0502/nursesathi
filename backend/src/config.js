require('dotenv').config();

const env = process.env;

module.exports = {
  port: Number(env.PORT || 5000),
  nodeEnv: env.NODE_ENV || 'development',
  // Leave DATABASE_URL empty to use a local SQLite file (good for development).
  // Set it to a PostgreSQL URL for production (recommended for 10k+ users).
  databaseUrl: env.DATABASE_URL || '',
  sqliteFile: env.SQLITE_FILE || './data/nursesathi.db',
  dbPoolMax: Number(env.DB_POOL_MAX || 20),
  jwtSecret: env.JWT_SECRET || 'change-this-secret-in-production',
  jwtExpiresIn: env.JWT_EXPIRES_IN || '7d',
  corsOrigin: (env.CORS_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim()),
  adminEmail: env.ADMIN_EMAIL || 'admin@nursesathi.in',
  adminPassword: env.ADMIN_PASSWORD || 'Admin@12345',
  adminName: env.ADMIN_NAME || 'Site Admin',
  // Number of worker processes. 0 = one per CPU core.
  workers: env.WEB_CONCURRENCY === undefined ? 1 : Number(env.WEB_CONCURRENCY),
  cacheTtlSeconds: Number(env.CACHE_TTL_SECONDS || 30),
  // Optional. Share caches and request limits between servers, e.g. redis://localhost:6379
  redisUrl: env.REDIS_URL || '',
  // Signs uploaded PDF links so they stop working after a few hours. Defaults to JWT_SECRET.
  fileSigningSecret: env.FILE_SIGNING_SECRET || env.JWT_SECRET || 'change-this-secret-in-production',
  fileLinkHours: Number(env.FILE_LINK_HOURS || 6),
  // Razorpay online payments for Premium (leave empty to turn off)
  razorpayKeyId: env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: env.RAZORPAY_KEY_SECRET || '',
  razorpayWebhookSecret: env.RAZORPAY_WEBHOOK_SECRET || '',
  razorpayApiBase: (env.RAZORPAY_API_BASE || 'https://api.razorpay.com/v1').replace(/\/$/, ''),
  uploadDir: env.UPLOAD_DIR || './data/uploads',
  s3Endpoint: (env.S3_ENDPOINT || '').replace(/\/$/, ''),
  s3Bucket: env.S3_BUCKET || '',
  s3Region: env.S3_REGION || 'auto',
  s3AccessKeyId: env.S3_ACCESS_KEY_ID || '',
  s3SecretAccessKey: env.S3_SECRET_ACCESS_KEY || '',
  s3PublicUrl: (env.S3_PUBLIC_URL || '').replace(/\/$/, ''),
};
