import scryptModule from "scrypt-js";
import { pbkdf2 as nodePbkdf2 } from "node:crypto";

const scrypt = scryptModule.scrypt;

const encoder = new TextEncoder();
// Cloudflare Workers WebCrypto currently rejects PBKDF2 iteration counts above 100,000.
// Keep this value within the Workers runtime limit so registration and legacy-password upgrades work.
const ITERATIONS = 100_000;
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

function constantTimeEqual(actual, expected) {
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
  return diff === 0;
}

// Legacy Express format: "<hex salt>:<64-byte hex scrypt key>".
// Node's crypto.scrypt defaults to N=16384, r=8, p=1 and UTF-8 string inputs.
async function verifyLegacyScrypt(password, stored) {
  const [saltHex, hashHex, extra] = String(stored || "").split(":");
  if (extra !== undefined || !/^[a-f0-9]{32}$/i.test(saltHex || "") || !/^[a-f0-9]{128}$/i.test(hashHex || "")) return false;
  const expected = new Uint8Array(hashHex.match(/.{2}/g).map((byte) => Number.parseInt(byte, 16)));
  const actual = await scrypt(encoder.encode(password), encoder.encode(saltHex), 16_384, 8, 1, expected.length);
  return constantTimeEqual(actual, expected);
}

export async function verifyPassword(password, stored) {
  try {
    const value = String(stored || "");
    if (value.includes(":") && !value.startsWith("pbkdf2-sha256:")) {
      return verifyLegacyScrypt(password, value);
    }
    const [algorithm, roundsText, saltText, hashText, extra] = value.split(":");
    const rounds = Number(roundsText);
    if (
      algorithm !== "pbkdf2-sha256" ||
      extra !== undefined ||
      !Number.isSafeInteger(rounds) ||
      rounds < 1 ||
      rounds > 1_000_000 ||
      !saltText ||
      !hashText
    ) return false;

    const salt = decodeBase64url(saltText);
    const expected = decodeBase64url(hashText);
    if (salt.length < 16 || expected.length !== 32) return false;

    // Keep new hashes on the Workers-safe WebCrypto path. Older Express hashes
    // may use 310,000 rounds, which exceeds the Workers WebCrypto limit; use
    // the supported Node.js crypto PBKDF2 implementation for those hashes.
    let actual;
    if (rounds <= ITERATIONS) {
      const material = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
      actual = new Uint8Array(await crypto.subtle.deriveBits(
        { name: "PBKDF2", salt, iterations: rounds, hash: "SHA-256" },
        material,
        expected.length * 8,
      ));
    } else {
      actual = await new Promise((resolve, reject) => {
        nodePbkdf2(password, salt, rounds, expected.length, "sha256", (error, derived) => {
          if (error) reject(error);
          else resolve(new Uint8Array(derived));
        });
      });
    }
    return constantTimeEqual(actual, expected);
  } catch {
    return false;
  }
}

async function sign(payload, secret) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(payload)));
}

export async function signToken(user, secret, sessionId) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payload = base64url(encoder.encode(JSON.stringify({
    sub: user._id ?? user.id,
    role: user.role,
    ...(sessionId ? { sid: sessionId } : {}),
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
    if (decodedHeader.alg !== "HS256" || !(claims.sub ?? claims.id) || !Number.isFinite(claims.exp) || claims.exp <= Date.now() / 1000) return null;
    const expected = await sign(`${header}.${payload}`, secret);
    const actual = decodeBase64url(signature);
    if (actual.length !== expected.length) return null;
    let diff = 0;
    for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
    return diff === 0 ? { ...claims, sub: claims.sub ?? claims.id } : null;
  } catch {
    return null;
  }
}

// Every authenticated request must carry the session id that is currently active on the user.
// A successful login on another browser atomically replaces this id and invalidates old JWTs.
export async function authenticateRequest(request, db, secret) {
  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const claims = await verifyToken(token, secret);
  if (!claims?.sid) return null;

  const raw = String(claims.sub);
  const numeric = /^\d+$/.test(raw) ? Number(raw) : null;
  const filter = numeric === null
    ? { _id: raw }
    : { $or: [{ _id: numeric }, { _id: raw }, { id: numeric }] };
  const user = await db.collection("users").findOne(filter);
  if (!user || user.activeSessionId !== claims.sid) return null;
  return { claims, user };
}

export function publicUser(user) {
  const premiumUntil = Number(user.premiumUntil ?? user.premium_until ?? 0);
  return {
    id: user._id ?? user.id,
    name: user.name,
    email: user.email,
    phone: user.phone || "",
    state: user.state || "",
    role: user.role || "user",
    isBlocked: Boolean(user.isBlocked ?? user.is_blocked),
    premiumUntil,
    // Keep the frontend premium badge/status in sync with the same expiry
    // timestamp that the API uses to authorize premium course content.
    isPremium: Number.isFinite(premiumUntil) && premiumUntil > Date.now(),
    createdAt: user.createdAt ?? user.created_at,
  };
}
