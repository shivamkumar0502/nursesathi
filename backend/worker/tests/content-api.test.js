import test from "node:test";
import assert from "node:assert/strict";
import { handleContentApi } from "../src/content-api.js";

function collection(rows = []) {
  return {
    find(filter = {}) {
      let selected = rows.filter((row) => {
        for (const [key, condition] of Object.entries(filter)) {
          if (key === "$or") {
            if (!condition.some((part) => Object.entries(part).every(([k, v]) => row[k] === v))) return false;
          } else if (condition && typeof condition === "object" && "$in" in condition) {
            if (!condition.$in.includes(row[key])) return false;
          } else if (row[key] !== condition) return false;
        }
        return true;
      });
      const cursor = {
        sort(spec) { selected = [...selected].sort((a, b) => {
          for (const [key, direction] of Object.entries(spec)) {
            if (a[key] === b[key]) continue;
            return (a[key] > b[key] ? 1 : -1) * direction;
          }
          return 0;
        }); return cursor; },
        limit(n) { selected = selected.slice(0, n); return cursor; },
        async toArray() { return selected; },
      };
      return cursor;
    },
    async findOne(filter = {}) {
      return rows.find((row) => Object.entries(filter).every(([key, value]) => row[key] === value)) || null;
    },
    async countDocuments(filter = {}) {
      if (!Object.keys(filter).length) return rows.length;
      return rows.filter((row) => Object.entries(filter).every(([key, value]) => row[key] > value.$gt)).length;
    },
    async updateOne() { return { matchedCount: 1 }; },
  };
}
function fakeDb(data) {
  return { collection(name) { return data[name] || collection(); } };
}
async function body(response) { return response.json(); }

test("serves site settings with safe defaults when no settings row exists", async () => {
  const response = await handleContentApi(new Request("https://worker.test/api/settings"), fakeDb({}), {});
  const result = await body(response);
  assert.equal(response.status, 200);
  assert.equal(result.site.brandName, "NURSE");
  assert.ok(Array.isArray(result.site.premiumPlans));
  assert.equal(result.site.premiumWhatsapp, "9528934865");
});

test("serves published notes and hides premium note content from anonymous visitors", async () => {
  const db = fakeDb({ notes: collection([
    { _id: 1, title: "Free note", is_published: 1, is_free: 1, sort_order: 1, content: "visible", key_points: '["a"]' },
    { _id: 2, title: "Premium note", is_published: 1, is_free: 0, sort_order: 2, content: "secret", key_points: '["secret"]' },
    { _id: 3, title: "Draft", is_published: 0, is_free: 1, sort_order: 3, content: "draft" },
  ]) });
  const result = await body(await handleContentApi(new Request("https://worker.test/api/notes"), db, {}));
  assert.equal(result.notes.length, 2);
  assert.equal(result.notes[0].content, "visible");
  assert.equal(result.notes[1].content, "");
  assert.equal(result.notes[1].locked, true);
  assert.equal(result.notes[1].lockReason, "login");
});

test("does not expose class video links to anonymous visitors", async () => {
  const db = fakeDb({ classes: collection([
    { _id: 8, title: "Premium class", is_published: 1, is_free: 0, video_url: "https://video.example/private" },
  ]) });
  const result = await body(await handleContentApi(new Request("https://worker.test/api/classes"), db, {}));
  assert.equal(result.classes.length, 1);
  assert.equal(result.classes[0].videoUrl, "");
  assert.equal(result.classes[0].locked, true);
});

test("returns only published jobs with frontend-compatible fields", async () => {
  const db = fakeDb({ jobs: collection([
    { _id: 10, title: "Staff Nurse", organization: "Hospital", is_published: 1, links: "[]", tags: "[]" },
    { _id: 11, title: "Draft", organization: "Hospital", is_published: 0 },
  ]) });
  const result = await body(await handleContentApi(new Request("https://worker.test/api/jobs"), db, {}));
  assert.equal(result.jobs.length, 1);
  assert.equal(result.jobs[0].id, 10);
  assert.equal(result.jobs[0].title, "Staff Nurse");
});
