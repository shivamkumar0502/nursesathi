const encoder = new TextEncoder();
const ITERATIONS = 310_000;
const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

function base64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replaceAll("+", "-").replaceAll("/", "_");
}

function decodeBase64url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - (normalized.length % 4)) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function derivePassword(password, salt) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" },
    material,
    256,
  ));
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivePassword(password, salt);
  return `pbkdf2-sha256:${ITERATIONS}:${base64url(salt)}:${base64url(hash)}`;
}

export async function verifyPassword(password, stored) {
  try {
    const [algorithm, rounds, saltText, hashText] = String(stored || "").split(":");
    if (algorithm !== "pbkdf2-sha256" || Number(rounds) !== ITERATIONS || !saltText || !hashText) return false;
    const expected = decodeBase64url(hashText);
    const actual = await derivePassword(password, decodeBase64url(saltText));
    if (actual.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
    return diff === 0;
  } catch {
    return false;
  }
}

async function sign(payload, secret) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(payload)));
}

export async function signToken(user, secret) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payload = base64url(encoder.encode(JSON.stringify({
    sub: user._id,
    role: user.role,
    iat: now,
    exp: now + TOKEN_TTL_SECONDS,
  })));
  const input = `${header}.${payload}`;
  return `${input}.${base64url(await sign(input, secret))}`;
}

export async function verifyToken(token, secret) {
  try {
    if (!secret || typeof token !== "string") return null;
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, payload, signature] = parts;
    const decodedHeader = JSON.parse(new TextDecoder().decode(decodeBase64url(header)));
    const claims = JSON.parse(new TextDecoder().decode(decodeBase64url(payload)));
    if (decodedHeader.alg !== "HS256" || !claims.sub || !Number.isFinite(claims.exp) || claims.exp <= Date.now() / 1000) return null;
    const expected = await sign(`${header}.${payload}`, secret);
    const actual = decodeBase64url(signature);
    if (actual.length !== expected.length) return null;
    let diff = 0;
    for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
    return diff === 0 ? claims : null;
  } catch {
    return null;
  }
}

export function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone || "",
    state: user.state || "",
    role: user.role || "user",
    isBlocked: Boolean(user.isBlocked),
    premiumUntil: Number(user.premiumUntil || 0),
    createdAt: user.createdAt,
  };
}
