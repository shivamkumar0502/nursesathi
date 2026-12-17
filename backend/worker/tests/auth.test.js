import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { authenticateRequest, hashPassword, publicUser, signToken, verifyPassword, verifyToken } from "../src/auth.js";

const LEGACY_HASH = "00112233445566778899aabbccddeeff:2cfee740a65f101f93158c74c75b9b86225c667b98a0d69ef97c8d73ec361cd0332b410e186b31fb7ef40a250b07990bbdd09f8de9efaa238d04cb0905a36c50";
const SECRET = "test-secret-that-is-at-least-32-characters-long";

test("verifies legacy Express scrypt hashes", async () => {
  assert.equal(await verifyPassword("legacy-pass", LEGACY_HASH), true);
  assert.equal(await verifyPassword("wrong-pass", LEGACY_HASH), false);
});

test("verifies and rejects Worker PBKDF2 hashes", async () => {
  const stored = await hashPassword("a-secure-password");
  assert.equal(await verifyPassword("a-secure-password", stored), true);
  assert.equal(await verifyPassword("not-the-password", stored), false);
});

test("accepts legacy Express JWT payloads using id instead of sub", async () => {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const header = encode({ alg: "HS256", typ: "JWT" });
  const payload = encode({ id: 42, role: "user", iat: now, exp: now + 300 });
  const input = `${header}.${payload}`;
  const signature = createHmac("sha256", SECRET).update(input).digest("base64url");
  const claims = await verifyToken(`${input}.${signature}`, SECRET);
  assert.equal(claims.sub, 42);
  assert.equal(claims.role, "user");
});

test("issues Worker tokens with the existing numeric MongoDB user id", async () => {
  const token = await signToken({ _id: 42, role: "user" }, SECRET);
  const claims = await verifyToken(token, SECRET);
  assert.equal(claims.sub, 42);
});

test("serializes migrated snake_case user documents", () => {
  const user = publicUser({
    _id: 42,
    name: "Legacy User",
    email: "legacy@example.com",
    is_blocked: 0,
    premium_until: 123456,
    created_at: "2026-01-01",
  });
  assert.equal(user.id, 42);
  assert.equal(user.isBlocked, false);
  assert.equal(user.premiumUntil, 123456);
  assert.equal(user.createdAt, "2026-01-01");
});

test("only the currently active session is accepted", async () => {
  const user = { _id: "student-1", activeSessionId: "session-new", isBlocked: false };
  const db = { collection: () => ({ findOne: async () => user }) };
  const makeRequest = async (sid) => {
    const token = await signToken({ _id: user._id, role: "user" }, SECRET, sid);
    return new Request("https://api.example.test/api/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    });
  };

  const stale = await authenticateRequest(await makeRequest("session-old"), db, SECRET);
  assert.equal(stale, null);

  const active = await authenticateRequest(await makeRequest("session-new"), db, SECRET);
  assert.equal(active.user._id, "student-1");
  assert.equal(active.claims.sid, "session-new");

  const legacyToken = await signToken({ _id: user._id, role: "user" }, SECRET);
  const legacyRequest = new Request("https://api.example.test/api/auth/me", {
    headers: { Authorization: `Bearer ${legacyToken}` },
  });
  assert.equal(await authenticateRequest(legacyRequest, db, SECRET), null);
});
