import test from "node:test";
import assert from "node:assert/strict";
import { handleAdminApi } from "../src/admin-api.js";
import { signToken } from "../src/auth.js";

const secret = "worker-admin-test-secret-at-least-32-characters";
function fakeDb(user) {
  return { collection(name) {
    if (name === "users") return { async findOne() { return user; } };
    throw new Error("Unexpected collection access: " + name);
  }};
}
test("admin APIs reject requests without a bearer token", async () => {
  const response = await handleAdminApi(new Request("https://worker.test/api/admin/stats"), fakeDb(null), { JWT_SECRET: secret });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, "Please log in to continue.");
});
test("admin APIs reject authenticated non-admin users", async () => {
  const user = { _id: 17, id: 17, role: "user", is_blocked: 0 };
  const token = await signToken(user, secret);
  const response = await handleAdminApi(new Request("https://worker.test/api/admin/stats", {
    headers: { Authorization: "Bearer " + token },
  }), fakeDb(user), { JWT_SECRET: secret });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, "Admin access only.");
});
test("admin handler leaves non-admin paths to other route handlers", async () => {
  const response = await handleAdminApi(new Request("https://worker.test/api/settings"), fakeDb(null), { JWT_SECRET: secret });
  assert.equal(response, null);
});
