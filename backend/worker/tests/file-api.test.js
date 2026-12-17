import test from "node:test";
import assert from "node:assert/strict";
import { handleFileApi, signedR2Url } from "../src/file-api.js";
import { signToken } from "../src/auth.js";

const secret="worker-file-test-secret-at-least-32-characters";
const adminUser={_id:1,id:1,email:"admin@example.com",role:"admin",is_blocked:false,activeSessionId:"admin-session"};
function setup(seed={}) {
  const stored=new Map();
  const bucket={
    async put(key,value,options){stored.set(key,{bytes:new Uint8Array(value),options});},
    async get(key){const item=stored.get(key);if(!item)return null;return {body:new Blob([item.bytes]).stream(),httpEtag:'"etag"',writeHttpMetadata(headers){headers.set("content-type",item.options.httpMetadata.contentType);}};},
  };
  const collections={users:seed.users||[adminUser],notes:seed.notes||[],classes:seed.classes||[]};
  const matches=(row,filter)=>Object.entries(filter||{}).every(([key,value])=>key==="$or"?value.some(part=>matches(row,part)):row[key]===value);
  const db={collection(name){return{async findOne(filter={}){return (collections[name]||[]).find(row=>matches(row,filter))||null;}};}};

  return {bucket,db,stored};
}
test("admin PDF upload validates signature and stores privately in R2",async()=>{
  const {bucket,db,stored}=setup(),token=await signToken(adminUser,secret,"admin-session");
  const bytes=new TextEncoder().encode("%PDF-1.7\ncontent");
  const response=await handleFileApi(new Request("https://worker.test/api/admin/uploads/pdf?filename=lesson.pdf",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/pdf"},body:bytes}),db,{JWT_SECRET:secret,ASSETS:bucket});
  const result=await response.json();
  assert.equal(response.status,201);
  assert.match(result.file.url,/^r2:\/\/pdfs\//);
  assert.match(result.file.previewUrl,/^\/api\/files\/pdfs\//);
  assert.match(result.file.previewUrl,/uid=1/);
  assert.equal(result.file.size,bytes.length);
  assert.equal(stored.size,1);
});
test("PDF upload rejects invalid file content",async()=>{
  const {bucket,db}=setup(),token=await signToken(adminUser,secret,"admin-session");
  const response=await handleFileApi(new Request("https://worker.test/api/admin/uploads/pdf",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/pdf"},body:"not a pdf"}),db,{JWT_SECRET:secret,ASSETS:bucket});
  assert.equal(response.status,400);
});
test("image upload detects actual JPG, PNG or WebP bytes",async()=>{
  const {bucket,db,stored}=setup(),token=await signToken(adminUser,secret,"admin-session");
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


test("private PDF links are bound to the issuing account",async()=>{
  const student={_id:2,id:2,email:"premium@example.com",role:"user",premium_until:Date.now()+86400000,is_blocked:false,activeSessionId:"student-session"};
  const other={_id:3,id:3,email:"other@example.com",role:"user",premium_until:Date.now()+86400000,is_blocked:false,activeSessionId:"other-session"};
  const key="pdfs/premium-notes.pdf",note={_id:8,pdf_url:"r2://"+key,is_free:false};
  const {bucket,db}=setup({users:[adminUser,student,other],notes:[note]});
  await bucket.put(key,new TextEncoder().encode("%PDF-1.7\\nprivate"),{httpMetadata:{contentType:"application/pdf"}});
  const env={JWT_SECRET:secret,FILE_SIGNING_SECRET:secret,ASSETS:bucket};
  const url=await signedR2Url(key,env,String(student.id));
  const otherToken=await signToken(other,secret,"other-session");
  const denied=await handleFileApi(new Request("https://worker.test"+url,{headers:{Authorization:"Bearer "+otherToken}}),db,env);
  assert.equal(denied.status,403);
  const studentToken=await signToken(student,secret,"student-session");
  const allowed=await handleFileApi(new Request("https://worker.test"+url,{headers:{Authorization:"Bearer "+studentToken}}),db,env);
  assert.equal(allowed.status,200);
});

test("private PDF delivery rechecks Premium entitlement at download time",async()=>{
  const student={_id:2,id:2,email:"premium@example.com",role:"user",premium_until:Date.now()+86400000,is_blocked:false,activeSessionId:"student-session"};
  const key="pdfs/premium-expiry.pdf",note={_id:9,pdf_url:"r2://"+key,is_free:false};
  const {bucket,db}=setup({users:[student],notes:[note]});
  await bucket.put(key,new TextEncoder().encode("%PDF-1.7\\nprivate"),{httpMetadata:{contentType:"application/pdf"}});
  const env={JWT_SECRET:secret,FILE_SIGNING_SECRET:secret,ASSETS:bucket};
  const url=await signedR2Url(key,env,String(student.id));
  student.premium_until=0;
  const token=await signToken(student,secret,"student-session");
  const response=await handleFileApi(new Request("https://worker.test"+url,{headers:{Authorization:"Bearer "+token}}),db,env);
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,"Premium access required.");
});
