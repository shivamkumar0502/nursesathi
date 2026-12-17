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
  const user = { _id: 17, id: 17, role: "user", is_blocked: 0, activeSessionId: "test-session" };
  const token = await signToken(user, secret, "test-session");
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


test("bootstrap promotes only the configured authenticated account and is one-time", async () => {
  const user = { _id: 2, id: 2, email: "admin@example.com", role: "user", is_blocked: false, activeSessionId: "test-session" };
  let lockCreated = false;
  const db = { collection(name) {
    if(name==="users") return {
      async findOne(){return user;},
      async countDocuments(){return user.role==="admin"?1:0;},
      async updateOne(filter,update){if(user.role==="admin")return {matchedCount:0};user.role=update.$set.role;return {matchedCount:1};},
    };
    if(name==="_admin_bootstrap") return {async insertOne(){if(lockCreated){const e=new Error("duplicate");e.code=11000;throw e;}lockCreated=true;}};
    throw new Error("Unexpected collection: "+name);
  }};
  const token=await signToken(user,secret,"test-session");
  const env={JWT_SECRET:secret,ADMIN_BOOTSTRAP_EMAIL:"admin@example.com",ADMIN_BOOTSTRAP_SECRET:"bootstrap-secret-at-least-32-characters"};
  const request=()=>new Request("https://worker.test/api/admin/bootstrap",{method:"POST",headers:{
    Authorization:"Bearer "+token,"X-Admin-Bootstrap-Secret":env.ADMIN_BOOTSTRAP_SECRET,
  }});
  const first=await handleAdminApi(request(),db,env);
  assert.equal(first.status,200);
  assert.equal(user.role,"admin");
  const second=await handleAdminApi(request(),db,env);
  assert.equal(second.status,409);
});

test("bootstrap rejects a mismatched email and invalid bootstrap secret", async () => {
  const user={_id:3,id:3,email:"student@example.com",role:"user",activeSessionId:"test-session"};
  const db={collection(name){if(name==="users")return{async findOne(){return user;},async countDocuments(){return 0;}};throw new Error("Unexpected collection: "+name);}};
  const token=await signToken(user,secret,"test-session");
  const env={JWT_SECRET:secret,ADMIN_BOOTSTRAP_EMAIL:"admin@example.com",ADMIN_BOOTSTRAP_SECRET:"bootstrap-secret-at-least-32-characters"};
  const response=await handleAdminApi(new Request("https://worker.test/api/admin/bootstrap",{method:"POST",headers:{
    Authorization:"Bearer "+token,"X-Admin-Bootstrap-Secret":"wrong",
  }}),db,env);
  assert.equal(response.status,403);
});


test("bootstrap resolves migrated numeric MongoDB user IDs", async () => {
  const user={_id:2,id:2,email:"admin@example.com",role:"user",is_blocked:false,activeSessionId:"test-session"};
  let promoted=false;
  const db={collection(name){
    if(name==="users")return{
      async findOne(filter){
        if(filter?._id===2)return user;
        const branches=filter?.$or||[];
        const matched=branches.some(x=>x._id===2||x.id===2||x._id==="2");
        return matched?user:null;
      },
      async countDocuments(){return promoted?1:0;},
      async updateOne(filter,update){
        assert.equal(filter._id, 2);
        promoted=true;user.role=update.$set.role;return{matchedCount:1};
      },
    };
    if(name==="_admin_bootstrap")return{async insertOne(){}};
    throw new Error("Unexpected collection: "+name);
  }};
  const token=await signToken(user,secret,"test-session");
  const env={JWT_SECRET:secret,ADMIN_BOOTSTRAP_EMAIL:"admin@example.com",ADMIN_BOOTSTRAP_SECRET:"bootstrap-secret-at-least-32-characters"};
  const response=await handleAdminApi(new Request("https://worker.test/api/admin/bootstrap",{method:"POST",headers:{
    Authorization:"Bearer "+token,"X-Admin-Bootstrap-Secret":env.ADMIN_BOOTSTRAP_SECRET,
  }}),db,env);
  assert.equal(response.status,200);
  assert.equal(user.role,"admin");
});


test("admin user search and pagination are executed by MongoDB", async () => {
  const admin = { _id: 1, id: 1, role: "admin", is_blocked: false, activeSessionId: "admin-session" };
  let countFilter, findFilter, skipValue, limitValue;
  const cursor = {
    sort(spec) { assert.deepEqual(spec, { _id: -1 }); return this; },
    skip(value) { skipValue = value; return this; },
    limit(value) { limitValue = value; return this; },
    async toArray() { return [{ _id: 9, id: 9, name: "Nurse One", email: "nurse@example.com", role: "user" }]; },
  };
  const db = { collection(name) {
    if (name !== "users") throw new Error("Unexpected collection: " + name);
    return {
      async findOne() { return admin; },
      async countDocuments(filter) { countFilter = filter; return 21; },
      find(filter) { findFilter = filter; return cursor; },
    };
  }};
  const token = await signToken(admin, secret, "admin-session");
  const response = await handleAdminApi(new Request("https://worker.test/api/admin/users?q=nurse&role=user&page=3&limit=5", {
    headers: { Authorization: "Bearer " + token },
  }), db, { JWT_SECRET: secret });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.total, 21);
  assert.equal(body.page, 3);
  assert.equal(body.limit, 5);
  assert.equal(body.users.length, 1);
  assert.equal(skipValue, 10);
  assert.equal(limitValue, 5);
  assert.deepEqual(findFilter, countFilter);
  assert.equal(findFilter.role, "user");
  assert.deepEqual(findFilter.$and[0].$or.map((entry) => Object.keys(entry)[0]), ["name", "email", "phone"]);
  assert.equal(findFilter.$and[0].$or[0].name.$regex, "nurse");
});
test("admin stats aggregate weekly counts without loading full user or attempt collections", async () => {
  const user = { _id: 1, id: 1, email: "admin@example.com", role: "admin", is_blocked: false, activeSessionId: "test-session" };
  const seenPipelines = [];
  const cursor = (rows = []) => ({
    sort() { return this; },
    limit() { return this; },
    async toArray() { return rows; },
  });
  const db = {
    collection(name) {
      if (name === "users") return {
        async findOne() { return user; },
        async countDocuments() { return 1; },
        aggregate(pipeline) {
          seenPipelines.push(pipeline);
          return { async next() { return { count: 4 }; } };
        },
        find() { return cursor(); },
      };
      if (name === "attempts") return {
        async countDocuments() { return 0; },
        aggregate(pipeline) {
          seenPipelines.push(pipeline);
          return { async next() { return { count: 7 }; } };
        },
        find() { return cursor(); },
      };
      if (name === "tests") return { async countDocuments() { return 0; } };
      return { async countDocuments() { return 0; } };
    },
  };
  const token = await signToken(user, secret, "test-session");
  const response = await handleAdminApi(new Request("https://worker.test/api/admin/stats", {
    headers: { Authorization: "Bearer " + token },
  }), db, { JWT_SECRET: secret });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.newUsersThisWeek, 4);
  assert.equal(body.attemptsThisWeek, 7);
  assert.equal(seenPipelines.length, 2);
  for (const pipeline of seenPipelines) {
    assert.ok(pipeline[0].$addFields._createdAtDate.$convert);
    assert.ok(pipeline[1].$match._createdAtDate.$gte instanceof Date);
    assert.equal(pipeline[2].$count, "count");
  }
});

test("admin can reset a UUID user's active device and the action is audited", async () => {
  const admin = { _id: 1, id: 1, role: "admin", is_blocked: false, activeSessionId: "admin-session" };
  const student = { _id: "student-uuid", id: "student-uuid", role: "user", activeSessionId: "student-session" };
  const audit = [];
  const db = { collection(name) {
    if (name === "users") return {
      async findOne(filter) {
        if (filter?.$or) return admin;
        if (filter?._id === student._id) return student;
        return null;
      },
      async updateOne(filter, update) {
        assert.equal(filter._id, student._id);
        for (const key of Object.keys(update.$unset || {})) delete student[key];
        Object.assign(student, update.$set || {});
        return { matchedCount: 1 };
      },
    };
    if (name === "audit_logs") return { async insertOne(row) { audit.push(row); } };
    throw new Error("Unexpected collection: " + name);
  }};
  const token = await signToken(admin, secret, "admin-session");
  const response = await handleAdminApi(new Request("https://worker.test/api/admin/users/student-uuid/reset-device", {
    method: "POST", headers: { Authorization: "Bearer " + token },
  }), db, { JWT_SECRET: secret });
  assert.equal(response.status, 200);
  assert.equal(student.activeSessionId, undefined);
  assert.equal(audit.length, 1);
  assert.equal(audit[0].action, "admin_device_reset");
  assert.equal(audit[0].target_user_id, "student-uuid");
});
