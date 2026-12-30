// Phone notifications (Web Push). A push carries no text: it only wakes the app's service worker,
// which then reads the newest items from the public GET /api/notifications.
// Keys and the sending queue live in Durable Object storage, so there is no secret to set up.

const H = { "content-type": "application/json; charset=utf-8" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: H });

const KEYS = "push:vapid";
const JOB = "push:job";
// Cloudflare's free plan allows 50 outgoing requests per run, so students are notified in batches.
export const BATCH_SIZE = 40;
const NEXT_BATCH_MS = 1_000;
const SUBJECT = "https://nursesathi.in";

// Only real browser push services: the server must never be made to call any other address.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^([\w-]+\.)*push\.services\.mozilla\.com$/, /^([\w-]+\.)*push\.apple\.com$/, /^([\w-]+\.)*notify\.windows\.com$/];

export function validEndpoint(value) {
  if (typeof value !== "string" || value.length > 1000) return false;
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.port && !u.username && !u.password && PUSH_HOSTS.some((re) => re.test(u.hostname));
  } catch { return false; }
}

const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const textB64 = (value) => b64url(new TextEncoder().encode(JSON.stringify(value)));

// Made once, then kept: changing the keys would silently cut off every subscribed phone.
export async function vapidKeys(storage) {
  const saved = await storage.get(KEYS);
  if (saved) return saved;
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const keys = {
    publicKey: b64url(await crypto.subtle.exportKey("raw", pair.publicKey)),
    privateJwk: await crypto.subtle.exportKey("jwk", pair.privateKey),
  };
  await storage.put(KEYS, keys);
  return keys;
}

export async function vapidHeader(origin, keys, now = Date.now()) {
  const key = await crypto.subtle.importKey("jwk", keys.privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const unsigned = `${textB64({ typ: "JWT", alg: "ES256" })}.${textB64({ aud: origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: SUBJECT })}`;
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(unsigned));
  return `vapid t=${unsigned}.${b64url(signature)}, k=${keys.publicKey}`;
}

export async function handlePushApi(request, db, getKeys, isRateLimited = () => false) {
  const path = new URL(request.url).pathname, method = request.method;
  if (path === "/api/push/key" && method === "GET") return json({ publicKey: (await getKeys()).publicKey });
  if (!["/api/push/subscribe", "/api/push/unsubscribe"].includes(path) || method !== "POST") return null;

  if (isRateLimited(request)) return json({ error: "Too many attempts. Try again later." }, 429);
  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid JSON body." }, 400); }
  const endpoint = body?.endpoint;
  if (!validEndpoint(endpoint)) return json({ error: "This browser's notification address is not supported." }, 400);

  const subscriptions = db.collection("push_subscriptions");
  if (path.endsWith("/unsubscribe")) await subscriptions.deleteOne({ _id: endpoint });
  else await subscriptions.updateOne({ _id: endpoint }, { $set: { updated_at: new Date() }, $setOnInsert: { created_at: new Date() } }, { upsert: true });
  return json({ ok: true });
}

export const createsNotification = (method, path) =>
  (method === "POST" || method === "PUT") && /^\/api\/admin\/(notifications|jobs|classes)(\/\d+)?$/.test(path);

export async function newestNotificationId(db) {
  const [row] = await db.collection("notifications").find({}).sort({ _id: -1 }).limit(1).toArray();
  return row?._id ?? null;
}

// Starts from the first student again: each phone shows whatever it has not shown yet.
export async function queuePush(storage) {
  await storage.put(JOB, { id: crypto.randomUUID(), after: "" });
  await storage.setAlarm(Date.now() + NEXT_BATCH_MS);
}

export async function sendBatch(storage, db, getKeys, send = fetch) {
  const job = await storage.get(JOB);
  if (!job) return;
  const subscriptions = db.collection("push_subscriptions");
  const rows = await subscriptions.find({ _id: { $gt: job.after } }).sort({ _id: 1 }).limit(BATCH_SIZE).toArray();
  const keys = await getKeys();
  const headers = {};
  for (const { _id } of rows) {
    const { origin } = new URL(_id);
    headers[origin] ??= await vapidHeader(origin, keys);
  }
  const gone = [];
  await Promise.allSettled(rows.map(async ({ _id }) => {
    const response = await send(_id, {
      method: "POST",
      headers: { Authorization: headers[new URL(_id).origin], TTL: "86400", Urgency: "normal", "Content-Length": "0" },
      signal: AbortSignal.timeout(10_000),
    });
    await response.body?.cancel();
    if (response.status === 404 || response.status === 410) gone.push(_id); // app removed or alerts turned off
    else if (!response.ok) console.warn("Push not accepted", { status: response.status, host: new URL(_id).host });
  }));
  if (gone.length) await subscriptions.deleteMany({ _id: { $in: gone } });

  // A newer notification may have restarted the queue while this batch was being sent.
  if ((await storage.get(JOB))?.id !== job.id) return;
  if (rows.length < BATCH_SIZE) return void (await storage.delete(JOB));
  await storage.put(JOB, { ...job, after: rows.at(-1)._id });
  await storage.setAlarm(Date.now() + NEXT_BATCH_MS);
}
