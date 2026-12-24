import test from "node:test";
import assert from "node:assert/strict";
import { handleTestApi } from "../src/test-api.js";
import { signToken } from "../src/auth.js";

const secret = "worker-test-api-secret-at-least-32-characters";
test("students get the question image but never the answer", async () => {
  const user = { _id: 2, id: 2, role: "user", is_blocked: false, activeSessionId: "s" };
  const rows = [
    { _id: 1, test_id: 5, q_num: 1, question: "Identify:", image_url: "/api/files/images/a-question.jpg", options: "[]", correct_answer: "B" },
    { _id: 2, test_id: 5, q_num: 2, question: "Saved before images existed", options: "[]", correct_answer: "A" },
  ];
  const db = { collection: (name) => ({
    async findOne() { return name === "users" ? user : { _id: 5, id: 5, title: "NORCET", is_published: true, is_free: true }; },
    find: () => ({ sort: () => ({ toArray: async () => rows }) }),
  }) };
  const token = await signToken(user, secret, "s");
  const response = await handleTestApi(new Request("https://worker.test/api/tests/5/questions", { headers: { Authorization: "Bearer " + token } }), db, { JWT_SECRET: secret });
  assert.equal(response.status, 200);
  const { questions } = await response.json();
  assert.deepEqual(questions.map((q) => q.imageUrl), ["/api/files/images/a-question.jpg", ""]);
  assert.ok(questions.every((q) => !("correctAnswer" in q)));
});
