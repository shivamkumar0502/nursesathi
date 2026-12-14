// Stores uploaded PDFs and images (video thumbnails) locally (dev/single-server) or on S3 / Cloudflare R2 (production).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('./config');

const MAX_PDF_BYTES = 25 * 1024 * 1024;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

// The real file type is read from the first bytes, not trusted from the browser.
function detectImage(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg', type: 'image/jpeg' };
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', type: 'image/png' };
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP')
    return { ext: 'webp', type: 'image/webp' };
  return null;
}

const CONTENT_TYPES = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
function contentTypeFor(filename) {
  return CONTENT_TYPES[String(filename).split('.').pop().toLowerCase()] || 'application/octet-stream';
}
const LOCAL_PREFIX = '/api/uploads/';

function isS3Enabled() {
  return Boolean(config.s3Endpoint && config.s3Bucket && config.s3AccessKeyId && config.s3SecretAccessKey && config.s3PublicUrl);
}

function localDir() {
  const dir = path.resolve(config.uploadDir);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function sanitizeName(name) {
  const base = path.basename(String(name || 'document.pdf')).replace(/\.pdf$/i, '');
  const clean = base
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${clean || 'notes'}.pdf`;
}

function assertPdfBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 5) throw new Error('Empty or invalid PDF file.');
  if (buf.length > MAX_PDF_BYTES) throw new Error('PDF file must be 25 MB or smaller.');
  if (buf.subarray(0, 5).toString('ascii') !== '%PDF-') throw new Error('File must be a valid PDF.');
}

// AWS Signature V4 for S3-compatible storage (Cloudflare R2, AWS S3, Supabase Storage S3).
function hmac(key, data) {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

async function s3Request(method, key, body = Buffer.alloc(0), contentType) {
  const endpoint = new URL(config.s3Endpoint);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(body);
  const objectPath = `/${encodeURIComponent(config.s3Bucket)}/${key.split('/').map(encodeURIComponent).join('/')}`;
  const fullPath = `${endpoint.pathname.replace(/\/$/, '')}${objectPath}`;

  const headers = {
    host: endpoint.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (contentType) headers['content-type'] = contentType;

  const sortedKeys = Object.keys(headers).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headers[k]}\n`).join('');
  const signedHeaders = sortedKeys.join(';');
  const canonicalRequest = [method, fullPath, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');

  const scope = `${dateStamp}/${config.s3Region}/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  const kDate = hmac(`AWS4${config.s3SecretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, config.s3Region);
  const kService = hmac(kRegion, 's3');
  const kSigning = hmac(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  headers.Authorization = `AWS4-HMAC-SHA256 Credential=${config.s3AccessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(`${endpoint.origin}${fullPath}`, {
    method,
    headers,
    body: method === 'PUT' ? body : undefined,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Storage error (${res.status}): ${text.slice(0, 120)}`);
  }
}

async function savePdf(buffer, originalName) {
  assertPdfBuffer(buffer);
  const cleanName = sanitizeName(originalName);
  const key = `${Date.now().toString(36)}-${crypto.randomBytes(5).toString('hex')}-${cleanName}`;

  if (isS3Enabled()) {
    const objectKey = `pdfs/${key}`;
    await s3Request('PUT', objectKey, buffer, 'application/pdf');
    return {
      url: `${config.s3PublicUrl}/${objectKey}`,
      name: cleanName,
      size: buffer.length,
    };
  }

  fs.writeFileSync(path.join(localDir(), key), buffer);
  return {
    url: signedUrl(`${LOCAL_PREFIX}${key}`),
    name: cleanName,
    size: buffer.length,
  };
}

async function saveImage(buffer, originalName) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) throw new Error('Empty image file.');
  if (buffer.length > MAX_IMAGE_BYTES) throw new Error('Image must be 2 MB or smaller.');
  const kind = detectImage(buffer);
  if (!kind) throw new Error('Image must be a JPG, PNG or WebP file.');
  const base = path
    .basename(String(originalName || 'thumbnail'))
    .replace(/\.[a-z0-9]+$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
  const key = `${Date.now().toString(36)}-${crypto.randomBytes(5).toString('hex')}-${base || 'thumbnail'}.${kind.ext}`;

  if (isS3Enabled()) {
    const objectKey = `images/${key}`;
    await s3Request('PUT', objectKey, buffer, kind.type);
    return { url: `${config.s3PublicUrl}/${objectKey}`, size: buffer.length };
  }
  fs.writeFileSync(path.join(localDir(), key), buffer);
  return { url: `${LOCAL_PREFIX}${key}`, size: buffer.length };
}

// ---------- Signed (expiring) links for uploaded PDFs ----------
// The link ends with ?exp=<unix seconds>&sig=<hmac>. The expiry is rounded up to the
// next hour so the same link is reused for a while (browsers can cache it).
const needsSignature = (filename) => /\.pdf$/i.test(String(filename || ''));

function sigFor(filename, exp) {
  return crypto.createHmac('sha256', config.fileSigningSecret).update(`${filename}:${exp}`).digest('hex').slice(0, 32);
}

function checkSignature(filename, exp, sig) {
  const e = Number(exp);
  if (!Number.isFinite(e) || e * 1000 < Date.now() || typeof sig !== 'string') return false;
  const want = Buffer.from(sigFor(filename, e));
  const got = Buffer.from(sig);
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

// Removes ?exp=..&sig=.. from our own upload links (what is stored in the database).
function stripSignature(url) {
  if (typeof url !== 'string' || !url.startsWith(LOCAL_PREFIX)) return url;
  return url.split('?')[0];
}

// Turns a stored link into one that works for the next few hours. Other links are unchanged.
function signedUrl(url) {
  if (!url || typeof url !== 'string' || !url.startsWith(LOCAL_PREFIX)) return url || '';
  const file = stripSignature(url).slice(LOCAL_PREFIX.length);
  if (!needsSignature(file)) return url;
  const hour = 3600;
  const exp = Math.ceil((Date.now() / 1000 + config.fileLinkHours * hour) / hour) * hour;
  return `${LOCAL_PREFIX}${file}?exp=${exp}&sig=${sigFor(file, exp)}`;
}

function resolveLocalFile(filename) {
  if (!/^[a-zA-Z0-9._-]+$/.test(String(filename || ''))) return null;
  const target = path.join(localDir(), filename);
  return fs.existsSync(target) ? target : null;
}

// Deletes a file this server stored (local or S3). Links to other sites are left alone.
async function deleteManagedFile(url) {
  if (!url || typeof url !== 'string') return;
  url = stripSignature(url);
  if (url.startsWith(LOCAL_PREFIX)) {
    const file = resolveLocalFile(url.slice(LOCAL_PREFIX.length));
    if (file) fs.unlink(file, () => {});
    return;
  }
  if (isS3Enabled() && url.startsWith(`${config.s3PublicUrl}/`)) {
    const key = url.slice(config.s3PublicUrl.length + 1);
    await s3Request('DELETE', key).catch(() => {});
  }
}

module.exports = {
  MAX_PDF_BYTES,
  MAX_IMAGE_BYTES,
  saveImage,
  needsSignature,
  checkSignature,
  signedUrl,
  stripSignature,
  contentTypeFor,
  deleteManagedFile,
  deleteManagedPdf: deleteManagedFile,
  LOCAL_PREFIX,
  isS3Enabled,
  savePdf,
  resolveLocalFile,
};
