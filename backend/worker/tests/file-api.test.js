import test from "node:test";
import assert from "node:assert/strict";
import { handleFileApi } from "../src/file-api.js";
import { signToken } from "../src/auth.js";

const secret="worker-file-test-secret-at-least-32-characters";
const adminUser={_id:1,id:1,email:"admin@example.com",role:"admin",is_blocked:false};
function setup() {
  const stored=new Map();
  const bucket={
    async put(key,value,options){stored.set(key,{bytes:new Uint8Array(value),options});},
    async get(key){const item=stored.get(key);if(!item)return null;return {body:new Blob([item.bytes]).stream(),httpEtag:'"etag"',writeHttpMetadata(headers){headers.set("content-type",item.options.httpMetadata.contentType);}};},
  };
  const db={collection(name){if(name==="users")return{async findOne(){return adminUser;}};throw new Error("Unexpected collection "+name);}};
  return {bucket,db,stored};
}
test("admin PDF upload validates signature and stores privately in R2",async()=>{
  const {bucket,db,stored}=setup(),token=await signToken(adminUser,secret);
  const bytes=new TextEncoder().encode("%PDF-1.7\ncontent");
  const response=await handleFileApi(new Request("https://worker.test/api/admin/uploads/pdf?filename=lesson.pdf",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/pdf"},body:bytes}),db,{JWT_SECRET:secret,ASSETS:bucket});
  const result=await response.json();
  assert.equal(response.status,201);
  assert.match(result.file.url,/^r2:\/\/pdfs\//);
  assert.equal(result.file.size,bytes.length);
  assert.equal(stored.size,1);
});
test("PDF upload rejects invalid file content",async()=>{
  const {bucket,db}=setup(),token=await signToken(adminUser,secret);
  const response=await handleFileApi(new Request("https://worker.test/api/admin/uploads/pdf",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/pdf"},body:"not a pdf"}),db,{JWT_SECRET:secret,ASSETS:bucket});
  assert.equal(response.status,400);
});
test("image upload detects actual JPG, PNG or WebP bytes",async()=>{
  const {bucket,db,stored}=setup(),token=await signToken(adminUser,secret);
  const bytes=new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0]);
  const response=await handleFileApi(new Request("https://worker.test/api/admin/uploads/image?filename=thumb.png",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"image/png"},body:bytes}),db,{JWT_SECRET:secret,ASSETS:bucket});
  const result=await response.json();
  assert.equal(response.status,201);
  assert.match(result.file.url,/^\/api\/files\/images\//);
  assert.equal(stored.size,1);
});
test("file delivery rejects invalid or expired PDF signatures",async()=>{
  const {bucket,db}=setup();
  const response=await handleFileApi(new Request("https://worker.test/api/files/pdfs/private.pdf?exp=1&sig=invalid"),db,{JWT_SECRET:secret,ASSETS:bucket,FILE_SIGNING_SECRET:secret});
  assert.equal(response.status,403);
});
test("file delivery returns 404 for missing public image",async()=>{
  const {bucket,db}=setup();
  const response=await handleFileApi(new Request("https://worker.test/api/files/images/missing.png"),db,{JWT_SECRET:secret,ASSETS:bucket});
  assert.equal(response.status,404);
});
