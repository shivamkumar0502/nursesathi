import test from "node:test";
import assert from "node:assert/strict";
import { BATCH_SIZE, createsNotification, handlePushApi, queuePush, sendBatch, validEndpoint, vapidHeader, vapidKeys } from "../src/push-api.js";

function fakeStorage() {
  const data = new Map();
  return { data, alarm: null, async get(k) { return data.get(k); }, async put(k, v) { data.set(k, v); },
    async delete(k) { data.delete(k); }, async setAlarm(t) { this.alarm = t; } };
}
function fakeDb(ids = []) {
  const set = new Set(ids);
  return { set, collection: () => ({
    find: ({ _id }) => ({ sort() { return this; }, limit(n) { this.n = n; return this; },
      async toArray() { return [...set].sort().filter((x) => x > _id.$gt).slice(0, this.n).map((x) => ({ _id: x })); } }),
    async updateOne({ _id }) { set.add(_id); },
    async deleteOne({ _id }) { set.delete(_id); },
    async deleteMany({ _id }) { _id.$in.forEach((x) => set.delete(x)); },
  }) };
}
const endpoint = (i) => `https://fcm.googleapis.com/fcm/send/${String(i).padStart(4, "0")}`;
const post = (path, body) => new Request(`https://worker.test${path}`, { method: "POST", body: JSON.stringify(body) });

test("accepts only real browser push services", () => {
  for (const ok of [endpoint(1), "https://updates.push.services.mozilla.com/wpush/v2/a", "https://web.push.apple.com/a", "https://wns2-pn1p.notify.windows.com/w/?token=a"])
    assert.equal(validEndpoint(ok), true, ok);
  for (const bad of ["http://fcm.googleapis.com/a", "https://evil.test/a", "https://fcm.googleapis.com.evil.test/a", "https://evilpush.apple.com/a", "https://fcm.googleapis.com:8443/a", "https://a@fcm.googleapis.com/a", null, {}])
    assert.equal(validEndpoint(bad), false, String(bad));
});

test("keeps one key pair and signs a valid VAPID token", async () => {
  const storage = fakeStorage(), keys = await vapidKeys(storage);
  assert.deepEqual(await vapidKeys(storage), keys);
  const [, token, k] = (await vapidHeader("https://fcm.googleapis.com", keys)).match(/^vapid t=(.+), k=(.+)$/);
  const [h, p, s] = token.split(".");
  const raw = Buffer.from(k, "base64url");
  assert.equal(raw.length, 65);
  const key = await crypto.subtle.importKey("raw", raw, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  assert.ok(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, Buffer.from(s, "base64url"), Buffer.from(`${h}.${p}`)));
  const claims = JSON.parse(Buffer.from(p, "base64url"));
  assert.equal(claims.aud, "https://fcm.googleapis.com");
  assert.ok(claims.exp - Date.now() / 1000 < 24 * 3600);
});

test("subscribes, unsubscribes and never returns the private key", async () => {
  const db = fakeDb(), storage = fakeStorage(), keys = () => vapidKeys(storage);
  const key = await (await handlePushApi(new Request("https://worker.test/api/push/key"), db, keys)).json();
  assert.deepEqual(Object.keys(key), ["publicKey"]);
  assert.equal((await handlePushApi(post("/api/push/subscribe", { endpoint: endpoint(1) }), db, keys)).status, 200);
  assert.equal(db.set.size, 1);
  assert.equal((await handlePushApi(post("/api/push/subscribe", { endpoint: { $gt: "" } }), db, keys)).status, 400);
  assert.equal((await handlePushApi(post("/api/push/subscribe", { endpoint: endpoint(2) }), db, keys, () => true)).status, 429);
  await handlePushApi(post("/api/push/unsubscribe", { endpoint: endpoint(1) }), db, keys);
  assert.equal(db.set.size, 0);
  assert.equal(await handlePushApi(new Request("https://worker.test/api/jobs"), db, keys), null);
});

test("sends to every phone once, in batches, and forgets removed apps", async () => {
  const total = BATCH_SIZE * 2 + 5, storage = fakeStorage();
  const db = fakeDb(Array.from({ length: total }, (_, i) => endpoint(i)));
  const sent = [];
  const send = async (url) => {
    sent.push(url);
    if (url === endpoint(4)) throw new Error("timeout");
    return new Response(null, { status: url === endpoint(3) ? 410 : 201 });
  };
  await queuePush(storage);
  let runs = 0;
  while (storage.data.has("push:job")) { await sendBatch(storage, db, () => vapidKeys(storage), send); assert.ok(++runs < 10); }
  assert.equal(runs, 3);
  assert.equal(sent.length, total);
  assert.equal(new Set(sent).size, total);
  assert.equal(db.set.size, total - 1);
  assert.equal(db.set.has(endpoint(3)), false);
});

test("a newer notification restarts the queue instead of being lost", async () => {
  const storage = fakeStorage(), db = fakeDb([endpoint(1)]);
  await queuePush(storage);
  await sendBatch(storage, db, () => vapidKeys(storage), async () => { await queuePush(storage); return new Response(null, { status: 201 }); });
  assert.equal(storage.data.get("push:job").after, "");
});

test("only admin saves that can add a notification are watched", () => {
  assert.ok(createsNotification("POST", "/api/admin/jobs") && createsNotification("PUT", "/api/admin/classes/4") && createsNotification("POST", "/api/admin/notifications"));
  assert.ok(!createsNotification("DELETE", "/api/admin/jobs/4") && !createsNotification("GET", "/api/admin/jobs") && !createsNotification("POST", "/api/admin/tests"));
});
