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


test("bootstrap promotes only the configured authenticated account and is one-time", async () => {
  const user = { _id: 2, id: 2, email: "admin@example.com", role: "user", is_blocked: false };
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
  const token=await signToken(user,secret);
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
  const user={_id:3,id:3,email:"student@example.com",role:"user"};
  const db={collection(name){if(name==="users")return{async findOne(){return user;},async countDocuments(){return 0;}};throw new Error("Unexpected collection: "+name);}};
  const token=await signToken(user,secret);
  const env={JWT_SECRET:secret,ADMIN_BOOTSTRAP_EMAIL:"admin@example.com",ADMIN_BOOTSTRAP_SECRET:"bootstrap-secret-at-least-32-characters"};
  const response=await handleAdminApi(new Request("https://worker.test/api/admin/bootstrap",{method:"POST",headers:{
    Authorization:"Bearer "+token,"X-Admin-Bootstrap-Secret":"wrong",
  }}),db,env);
  assert.equal(response.status,403);
});


test("bootstrap resolves migrated numeric MongoDB user IDs", async () => {
  const user={_id:2,id:2,email:"admin@example.com",role:"user",is_blocked:false};
  let promoted=false;
  const db={collection(name){
    if(name==="users")return{
      async findOne(filter){
        const branches=filter?.$or||[];
        const matched=branches.some(x=>x._id===2||x.id===2||x._id==="2");
        return matched?user:null;
      },
      async countDocuments(){return promoted?1:0;},
      async updateOne(filter,update){
        assert.ok(filter.$or.some(x=>x._id===2));
        promoted=true;user.role=update.$set.role;return{matchedCount:1};
      },
    };
    if(name==="_admin_bootstrap")return{async insertOne(){}};
    throw new Error("Unexpected collection: "+name);
  }};
  const token=await signToken(user,secret);
  const env={JWT_SECRET:secret,ADMIN_BOOTSTRAP_EMAIL:"admin@example.com",ADMIN_BOOTSTRAP_SECRET:"bootstrap-secret-at-least-32-characters"};
  const response=await handleAdminApi(new Request("https://worker.test/api/admin/bootstrap",{method:"POST",headers:{
    Authorization:"Bearer "+token,"X-Admin-Bootstrap-Secret":env.ADMIN_BOOTSTRAP_SECRET,
  }}),db,env);
  assert.equal(response.status,200);
  assert.equal(user.role,"admin");
});
