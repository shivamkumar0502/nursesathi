import { DurableObject } from "cloudflare:workers";
import { MongoClient } from "mongodb";
import { authenticateRequest, hashPassword, publicUser, signToken, verifyPassword } from "./auth.js";
import { handleTestApi } from "./test-api.js";
import { handleContentApi } from "./content-api.js";
import { handleAdminApi } from "./admin-api.js";
import { handleFileApi } from "./file-api.js";
import { handlePaymentApi } from "./payment-api.js";
import { createsNotification, handlePushApi, newestNotificationId, queuePush, sendBatch, vapidKeys } from "./push-api.js";

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };
function isValidEmail(email) {
  const at = email.indexOf("@");
  return at > 0 && at === email.lastIndexOf("@") && email.lastIndexOf(".") > at + 1 && !email.includes(" ");
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizeUser(user) {
  if (!user) return null;
  return {
    ...user,
    _id: user._id ?? user.id,
    passwordHash: user.passwordHash ?? user.password_hash,
    isBlocked: user.isBlocked ?? user.is_blocked,
    premiumUntil: user.premiumUntil ?? user.premium_until ?? 0,
    createdAt: user.createdAt ?? user.created_at,
  };
}

export class MongoDBConnection extends DurableObject {
  client;
  databasePromise;
  authAttempts = new Map();
  pushAttempts = new Map();
  pushKeysPromise;

  constructor(ctx, env) {
    super(ctx, env);
    this.client = new MongoClient(env.MONGODB_URI || "mongodb://127.0.0.1:27017", {
      maxPoolSize: 1,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 5_000,
      connectTimeoutMS: 5_000,
      maxIdleTimeMS: 20_000,
      retryReads: true,
      retryWrites: true,
    });
  }

  async database() {
    if (!this.env.MONGODB_URI) throw new Error("MONGODB_URI secret is not configured");
    if (!this.databasePromise) {
      this.databasePromise = this.client
        .connect()
        .then(async () => {
          const db = this.client.db(this.env.MONGODB_DATABASE || "nursesathi");
          await Promise.all([
            db.collection("users").createIndex({ email: 1 }, { unique: true, name: "users_email_unique" }),
            db.collection("questions").createIndex({ test_id: 1, q_num: 1, _id: 1 }, { name: "questions_test_order" }),
            db.collection("attempts").createIndex({ user_id: 1, created_at: -1, _id: -1 }, { name: "attempts_user_recent" }),
            db.collection("attempts").createIndex({ test_id: 1 }, { name: "attempts_test" }),
            db.collection("test_best").createIndex({ test_id: 1, user_id: 1 }, { unique: true, name: "test_best_student_unique" }),
            db.collection("test_best").createIndex({ test_id: 1, score: -1, time_spent: 1 }, { name: "test_best_leaderboard" }),
            db.collection("payments").createIndex({ order_id: 1 }, { unique: true, sparse: true, name: "payments_order_unique" }),
            db.collection("payments").createIndex({ status: 1, _id: -1 }, { name: "payments_status_recent" }),
            db.collection("payments").createIndex({ user_id: 1, order_id: 1 }, { name: "payments_owner_order" }),
          ]);
          return db;
        })
        .catch((error) => {
          this.databasePromise = undefined;
          throw error;
        });
    }
    return this.databasePromise;
  }

  // One shared promise, so two first requests can never create two different key pairs.
  pushKeys = () => {
    this.pushKeysPromise ??= vapidKeys(this.ctx.storage).catch((error) => {
      this.pushKeysPromise = undefined;
      throw error;
    });
    return this.pushKeysPromise;
  };

  // High limit: many students on mobile data share one IP address.
  isPushRateLimited = (request) => {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const now = Date.now();
    if (this.pushAttempts.size > 5_000) this.pushAttempts.clear();
    const current = this.pushAttempts.get(ip);
    if (!current || current.resetAt <= now) {
      this.pushAttempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
      return false;
    }
    current.count += 1;
    return current.count > 100;
  };

  // Sends the next batch of phone notifications.
  async alarm() {
    await sendBatch(this.ctx.storage, await this.database(), this.pushKeys);
  }

  // Saves through the admin API and, if that added a notification, sends it to phones too.
  async adminApi(request, db) {
    if (!createsNotification(request.method, new URL(request.url).pathname)) return handleAdminApi(request, db, this.env);
    const before = await newestNotificationId(db);
    const response = await handleAdminApi(request, db, this.env);
    if (response?.ok) {
      try {
        if ((await newestNotificationId(db)) !== before) await queuePush(this.ctx.storage);
      } catch (error) {
        // The admin's change is already saved: a push problem must not show as a failed save.
        console.error("Push could not be queued", { message: error?.message });
      }
    }
    return response;
  }

  isAuthRateLimited(request) {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const now = Date.now();
    const current = this.authAttempts.get(ip);
    if (!current || current.resetAt <= now) {
      this.authAttempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
      return false;
    }
    current.count += 1;
    if (this.authAttempts.size > 5_000) {
      for (const [key, value] of this.authAttempts) if (value.resetAt <= now) this.authAttempts.delete(key);
    }
    return current.count > 12;
  }

  async register(request, db) {
    if (this.isAuthRateLimited(request)) return json({ error: "Too many attempts. Try again later." }, 429);
    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid JSON body." }, 400); }

    const name = String(body.name || "").trim();
    const email = normalizeEmail(body.email);
    const password = String(body.password || "");
    const phone = String(body.phone || "").trim();
    const state = String(body.state || "").trim();

    if (name.length < 2 || name.length > 120) return json({ error: "Name must be between 2 and 120 characters." }, 400);
    if (!isValidEmail(email) || email.length > 190) return json({ error: "Enter a valid email address." }, 400);
    if (password.length < 6 || password.length > 100) return json({ error: "Password must be between 6 and 100 characters." }, 400);
    if (phone.length > 20 || state.length > 60) return json({ error: "Phone or state is too long." }, 400);

    const users = db.collection("users");
    const existing = await users.findOne({ email }, { projection: { _id: 1 } });
    if (existing) return json({ error: "This email is already registered. Please log in." }, 409);

    const user = {
      _id: crypto.randomUUID(),
      name,
      email,
      phone,
      state,
      passwordHash: await hashPassword(password),
      role: "user",
      isBlocked: false,
      premiumUntil: 0,
      activeSessionId: crypto.randomUUID(),
      activeSessionCreatedAt: new Date(),
      activeSessionUserAgent: String(request.headers.get("User-Agent") || "").slice(0, 300),
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    try {
      await users.insertOne(user);
    } catch (error) {
      if (error?.code === 11000) return json({ error: "This email is already registered. Please log in." }, 409);
      throw error;
    }

    const token = await signToken(user, this.env.JWT_SECRET, user.activeSessionId);
    return json({ token, user: publicUser(user) }, 201);
  }

  async login(request, db) {
    if (this.isAuthRateLimited(request)) return json({ error: "Too many attempts. Try again later." }, 429);
    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid JSON body." }, 400); }

    const email = normalizeEmail(body.email);
    const password = String(body.password || "");
    if (!isValidEmail(email) || email.length > 190 || !password || password.length > 100) {
      return json({ error: "Enter a valid email and password." }, 400);
    }

    const rawUser = await db.collection("users").findOne({ email });
    const user = normalizeUser(rawUser);
    const storedPassword = rawUser?.passwordHash ?? rawUser?.password_hash;
    if (!user || !(await verifyPassword(password, storedPassword))) {
      return json({ error: "Wrong email or password." }, 401);
    }
    if (user.isBlocked) return json({ error: "Your account is blocked. Contact the admin." }, 403);

    // Upgrade a successfully verified legacy scrypt hash to the Worker PBKDF2 format.
    // Keep the stable numeric _id and all migrated SQL fields untouched.
    if (rawUser.password_hash && !rawUser.passwordHash) {
      const passwordHash = await hashPassword(password);
      await db.collection("users").updateOne(
        { _id: rawUser._id },
        { $set: { passwordHash, updatedAt: new Date() }, $unset: { password_hash: "" } },
      );
      user.passwordHash = passwordHash;
    }

    // A new successful login replaces the only active session for this account.
    const sessionId = crypto.randomUUID();
    const sessionCreatedAt = new Date();
    await db.collection("users").updateOne(
      { _id: rawUser._id },
      { $set: {
        activeSessionId: sessionId,
        activeSessionCreatedAt: sessionCreatedAt,
        activeSessionUserAgent: String(request.headers.get("User-Agent") || "").slice(0, 300),
        updatedAt: sessionCreatedAt,
      } },
    );
    user.activeSessionId = sessionId;
    const token = await signToken(user, this.env.JWT_SECRET, sessionId);
    return json({ token, user: publicUser(user) });
  }

  async currentUser(request, db) {
    const auth = await authenticateRequest(request, db, this.env.JWT_SECRET);
    if (!auth) { const hasToken = (request.headers.get("Authorization") || "").startsWith("Bearer "); return json(hasToken ? { error: "Your session is no longer active. Please log in again.", code: "SESSION_REPLACED" } : { error: "Please log in to continue.", code: "UNAUTHENTICATED" }, 401); }
    const user = normalizeUser(auth.user);
    if (user.isBlocked) return json({ error: "Your account is blocked. Contact the admin." }, 403);
    return json({ user: publicUser(user) });
  }

  async logout(request, db) {
    const auth = await authenticateRequest(request, db, this.env.JWT_SECRET);
    if (auth) {
      await db.collection("users").updateOne(
        { _id: auth.user._id, activeSessionId: auth.claims.sid },
        { $unset: { activeSessionId: "", activeSessionCreatedAt: "", activeSessionUserAgent: "" }, $set: { updatedAt: new Date() } },
      );
    }
    return json({ ok: true });
  }

  async updateCurrentUser(request, db) {
    const auth = await authenticateRequest(request, db, this.env.JWT_SECRET);
    if (!auth) { const hasToken = (request.headers.get("Authorization") || "").startsWith("Bearer "); return json(hasToken ? { error: "Your session is no longer active. Please log in again.", code: "SESSION_REPLACED" } : { error: "Please log in to continue.", code: "UNAUTHENTICATED" }, 401); }
    const rawUser = auth.user;
    const user = normalizeUser(rawUser);
    if (user.isBlocked) return json({ error: "Your account is blocked. Contact the admin." }, 403);

    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid JSON body." }, 400); }
    const patch = {};
    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (name.length < 2 || name.length > 120) return json({ error: "Name must be between 2 and 120 characters." }, 400);
      patch.name = name;
    }
    if (body.phone !== undefined) {
      const phone = String(body.phone).trim();
      if (phone.length > 20) return json({ error: "Phone is too long." }, 400);
      patch.phone = phone;
    }
    if (body.state !== undefined) {
      const state = String(body.state).trim();
      if (state.length > 60) return json({ error: "State is too long." }, 400);
      patch.state = state;
    }
    if (body.newPassword) {
      const nextPassword = String(body.newPassword);
      if (nextPassword.length < 6 || nextPassword.length > 100) {
        return json({ error: "Password must be between 6 and 100 characters." }, 400);
      }
      const currentPassword = String(body.currentPassword || "");
      const storedPassword = rawUser.passwordHash ?? rawUser.password_hash;
      if (!(await verifyPassword(currentPassword, storedPassword))) {
        return json({ error: "Current password is wrong." }, 400);
      }
      patch.passwordHash = await hashPassword(nextPassword);
    }
    if (Object.keys(patch).length) {
      patch.updatedAt = new Date();
      const update = { $set: patch };
      if (patch.passwordHash && rawUser.password_hash) update.$unset = { password_hash: "" };
      await db.collection("users").updateOne({ _id: rawUser._id }, update);
    }
    const fresh = normalizeUser(await db.collection("users").findOne({ _id: rawUser._id }));
    return json({ user: publicUser(fresh) });
  }

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      const db = await this.database();

      if (request.method === "GET" && ["/health", "/api/health"].includes(path)) {
        await db.command({ ping: 1 });
        return json({ ok: true, service: "nursesathi-api", database: "connected", timestamp: new Date().toISOString() });
      }

      const testApiResponse = await handleTestApi(request, db, this.env);
      if (testApiResponse) return testApiResponse;

      const contentApiResponse = await handleContentApi(request, db, this.env);
      if (contentApiResponse) return contentApiResponse;

      const pushApiResponse = await handlePushApi(request, db, this.pushKeys, this.isPushRateLimited);
      if (pushApiResponse) return pushApiResponse;

      const fileApiResponse = await handleFileApi(request, db, this.env);
      if (fileApiResponse) return fileApiResponse;

      const paymentApiResponse = await handlePaymentApi(request, db, this.env, this.client);
      if (paymentApiResponse) return paymentApiResponse;


      const adminApiResponse = await this.adminApi(request, db);
      if (adminApiResponse) return adminApiResponse;

      if (request.method === "POST" && path === "/api/auth/register") {
        if (!this.env.JWT_SECRET || this.env.JWT_SECRET.length < 32) {
          return json({ error: "Authentication is not configured securely." }, 503);
        }
        return this.register(request, db);
      }

      if (request.method === "POST" && path === "/api/auth/login") {
        if (!this.env.JWT_SECRET || this.env.JWT_SECRET.length < 32) {
          return json({ error: "Authentication is not configured securely." }, 503);
        }
        return this.login(request, db);
      }

      if (request.method === "POST" && path === "/api/auth/logout") return this.logout(request, db);
      if (request.method === "GET" && path === "/api/auth/me") return this.currentUser(request, db);
      if (request.method === "PUT" && path === "/api/auth/me") return this.updateCurrentUser(request, db);

      return json({ error: "Route not found", code: "NOT_FOUND" }, 404);
    } catch (error) {
      console.error("MongoDB/API request failed", { name: error?.name, message: error?.message, path });
      if (request.method === "GET" && ["/health", "/api/health"].includes(path)) {
        return json({ ok: false, service: "nursesathi-api", database: "unavailable" }, 503);
      }
      return json({ error: "Internal server error", code: "INTERNAL_ERROR" }, 500);
    }
  }
}
