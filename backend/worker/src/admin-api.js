import { authenticateRequest, hashPassword } from "./auth.js";
import { DEFAULT_SITE } from "./content-api.js";
import { signedR2Url } from "./file-api.js";

const H = { "content-type": "application/json; charset=utf-8" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: H });
const bool = (v) => v === true || v === 1 || v === "1";
const parsed = (v, fallback) => {
  if (v === undefined || v === null || v === "") return fallback;
  if (typeof v !== "string") return v;
  try { return JSON.parse(v); } catch { return fallback; }
};
const idOf = (d) => d?._id ?? d?.id;
const idFilter = (v) => {
  const n = /^\d+$/.test(String(v)) ? Number(v) : null;
  return n === null ? { _id: v } : { $or: [{ _id: n }, { id: n }] };
};
const userDto = (u) => ({
  id: idOf(u), name: u.name, email: u.email, phone: u.phone || "", state: u.state || "",
  role: u.role || "user", isBlocked: bool(u.is_blocked ?? u.isBlocked),
  premiumUntil: (u.premium_until ?? u.premiumUntil) ? new Date(Number(u.premium_until ?? u.premiumUntil)).toISOString() : null,
  isPremium: Number(u.premium_until ?? u.premiumUntil ?? 0) > Date.now() || u.role === "admin",
  createdAt: u.created_at ?? u.createdAt,
  hasActiveDevice: Boolean(u.activeSessionId),
  activeDeviceSince: u.activeSessionCreatedAt ?? null,
  activeDeviceLabel: String(u.activeSessionUserAgent || "").slice(0, 120),
});
const testDto = (t, questionCount = 0, attemptsCount = 0) => ({
  id: idOf(t), slug: t.slug, title: t.title, examType: t.exam_type, kind: t.kind,
  durationMinutes: Number(t.duration_minutes || 0), negativeMarking: Number(t.negative_marking || 0),
  difficulty: t.difficulty || "", tags: parsed(t.tags, []), description: t.description || "",
  isPublished: bool(t.is_published), isFeatured: bool(t.is_featured),
  isFree: t.is_free === undefined || t.is_free === null ? true : bool(t.is_free),
  sortOrder: Number(t.sort_order || 0), attemptsCount, totalQuestions: questionCount, createdAt: t.created_at,
});
const questionDto = (q) => ({
  id: idOf(q), testId: q.test_id, qNum: q.q_num, exam: q.exam_ref || "", subject: q.subject || "",
  topic: q.topic || "", level: q.level || "Moderate", question: q.question, imageUrl: q.image_url || "",
  options: parsed(q.options, []), correctAnswer: q.correct_answer,
  explanation: parsed(q.explanation, []), whyOtherOptionsWrong: parsed(q.why_wrong, []),
  priorityNursingTip: q.nursing_tip || "", examTip: q.exam_tip || "",
  highYieldKeyPoints: parsed(q.key_points, []),
});
function validObject(body) { return body && typeof body === "object" && !Array.isArray(body); }
function text(v, max, min = 0) { return typeof v === "string" && v.trim().length >= min && v.length <= max; }
function validateTest(b) {
  return validObject(b) && text(b.title,255,3) && text(b.examType,80,2)
    && ["mock","pyq"].includes(b.kind || "mock") && Number.isInteger(b.durationMinutes) && b.durationMinutes >= 1 && b.durationMinutes <= 600
    && Number.isFinite(b.negativeMarking) && b.negativeMarking >= 0 && b.negativeMarking <= 5
    && (b.tags === undefined || (Array.isArray(b.tags) && b.tags.length <= 12))
    && ["isPublished","isFeatured","isFree"].every(k => b[k] === undefined || typeof b[k] === "boolean")
    && (b.sortOrder === undefined || Number.isInteger(b.sortOrder));
}
function testRow(b) {
  return { title:b.title.trim(), exam_type:b.examType.trim(), kind:b.kind || "mock",
    duration_minutes:b.durationMinutes, negative_marking:b.negativeMarking, difficulty:b.difficulty || "",
    tags:JSON.stringify(b.tags || []), description:b.description || "", is_published:b.isPublished ?? true,
    is_featured:b.isFeatured ?? true, is_free:b.isFree ?? true, sort_order:b.sortOrder ?? 0 };
}
// A question image is either an uploaded file (/api/files/images/...) or an https link.
// http:// is refused because browsers block it on the https site.
const IMAGE_URL=/^(?:\/api\/files\/images\/[a-z0-9_-]+\.(?:jpg|png|webp)|https:\/\/[^\s"'<>]+)$/i;
function validImageUrl(v) {
  return v === undefined || v === null || v === "" || (typeof v === "string" && v.length <= 1000 && IMAGE_URL.test(v.trim()));
}
const IMAGE_ERROR="imageUrl must be an uploaded image or a link starting with https://";
function questionError(q) {
  if (!validateQuestion(q)) return "invalid question data.";
  return validImageUrl(q.imageUrl) ? "" : IMAGE_ERROR;
}
function validateQuestion(q) {
  return validObject(q) && text(q.question,5000,3) && Array.isArray(q.options) && q.options.length >= 2 && q.options.length <= 8
    && q.options.every(o => validObject(o) && text(o.id,4,1) && text(o.text,1000,1))
    && text(q.correctAnswer,4,1) && q.options.some(o => o.id === q.correctAnswer)
    && ["Easy","Moderate","Hard"].includes(q.level || "Moderate")
    && ["explanation","highYieldKeyPoints","whyOtherOptionsWrong"].every(k => q[k] === undefined || Array.isArray(q[k]));
}
function questionRow(q,testId,qNum) {
  return { test_id:testId, q_num:q.qNum || qNum, exam_ref:q.exam || "", subject:q.subject || "", topic:q.topic || "",
    level:q.level || "Moderate", question:q.question.trim(), image_url:(q.imageUrl || "").trim(), options:JSON.stringify(q.options),
    correct_answer:q.correctAnswer, explanation:JSON.stringify(q.explanation || []),
    why_wrong:JSON.stringify(q.whyOtherOptionsWrong || []), nursing_tip:q.priorityNursingTip || "",
    exam_tip:q.examTip || "", key_points:JSON.stringify(q.highYieldKeyPoints || []) };
}
// Reserves `count` ids in one step and returns the first one.
async function reserveIds(db, collectionName, count) {
  const latest = await db.collection(collectionName).find({}, {projection:{_id:1,id:1}}).sort({_id:-1}).limit(1).next();
  const seed = Math.max(Number(latest?._id)||0, Number(latest?.id)||0);
  const counters = db.collection("_counters");
  await counters.updateOne({_id:collectionName}, {$max:{value:seed}}, {upsert:true});
  await counters.updateOne({_id:collectionName}, {$inc:{value:count}}, {upsert:true});
  const counter = await counters.findOne({_id:collectionName});
  return counter.value-count+1;
}
const nextId = (db, collectionName) => reserveIds(db, collectionName, 1);
async function requireAdmin(request,db,secret) {
  const auth = await authenticateRequest(request, db, secret);
  if (!auth) {
    const hasToken = (request.headers.get("Authorization") || "").startsWith("Bearer ");
    return { response: json(
      hasToken ? { error: "Your session is no longer active. Please log in again.", code: "SESSION_REPLACED" }
        : { error: "Please log in to continue.", code: "UNAUTHENTICATED" },
      401,
    ) };
  }
  const user = auth.user;
  if (bool(user.is_blocked ?? user.isBlocked)) return { response: json({ error: "Your account is blocked. Contact the admin." }, 403) };
  if (user.role !== "admin") return { response: json({ error: "Admin access only." }, 403) };
  return { user: { ...user, id: idOf(user) } };
}
async function findTest(db,id) {
  const n=Number(id);
  return db.collection("tests").findOne(Number.isSafeInteger(n)&&String(n)===String(id)?{$or:[{_id:n},{id:n}]}:{slug:String(id)});
}
async function readBody(request) { try { return await request.json(); } catch { return null; } }

async function bootstrapAdmin(request,db,env) {
  const secret=env.ADMIN_BOOTSTRAP_SECRET;
  const expectedEmail=String(env.ADMIN_BOOTSTRAP_EMAIL||"").trim().toLowerCase();
  if(!secret||secret.length<32||!expectedEmail.includes("@"))
    return json({error:"Admin bootstrap is not configured."},503);
  const supplied=request.headers.get("X-Admin-Bootstrap-Secret")||"";
  const a=new TextEncoder().encode(supplied),b=new TextEncoder().encode(secret);
  let diff=a.length^b.length;
  for(let i=0;i<Math.max(a.length,b.length);i++)diff|=(a[i]||0)^(b[i]||0);
  if(diff!==0)return json({error:"Invalid bootstrap credentials."},403);

  const auth=await authenticateRequest(request,db,env.JWT_SECRET);
  if(!auth) {
    const hasToken=(request.headers.get("Authorization")||"").startsWith("Bearer ");
    return json(hasToken?{error:"Your session is no longer active. Please log in again.",code:"SESSION_REPLACED"}:{error:"Please log in to continue.",code:"UNAUTHENTICATED"},401);
  }
  const account=auth.user;
  const filter={_id:account._id};
  const users=db.collection("users");
  if(bool(account.is_blocked??account.isBlocked))return json({error:"Your account is blocked. Contact the admin."},403);
  if(String(account.email||"").trim().toLowerCase()!==expectedEmail)
    return json({error:"This account is not authorized for admin bootstrap."},403);
  if(await users.countDocuments({role:"admin"}))return json({error:"An admin account already exists; bootstrap is permanently closed."},409);

  const locks=db.collection("_admin_bootstrap");
  try {
    await locks.insertOne({_id:"initial-admin",email:expectedEmail,created_at:new Date()});
  } catch(error) {
    if(error?.code===11000)return json({error:"Admin bootstrap has already been used."},409);
    throw error;
  }
  if(await users.countDocuments({role:"admin"}))return json({error:"An admin account already exists; bootstrap is permanently closed."},409);
  const result=await users.updateOne({...filter,role:{$ne:"admin"}},{$set:{role:"admin",updated_at:new Date()}});
  if(!result.matchedCount)return json({error:"Account could not be promoted. Contact support."},409);
  const updated=await users.findOne(filter);
  return json({ok:true,message:"Initial admin account created. Remove ADMIN_BOOTSTRAP_SECRET and ADMIN_BOOTSTRAP_EMAIL from Worker secrets now.",user:{id:idOf(updated),email:updated.email,role:updated.role}});
}

export async function handleAdminApi(request,db,env) {
  const url=new URL(request.url), path=url.pathname, method=request.method;
  if (!path.startsWith("/api/admin/")) return null;
  if(path==="/api/admin/bootstrap"&&method==="POST")return bootstrapAdmin(request,db,env);
  const auth=await requireAdmin(request,db,env.JWT_SECRET);
  if (auth.response) return auth.response;
  const user=auth.user;
  const page=Math.max(1,Number.parseInt(url.searchParams.get("page")||"1",10)||1);
  const limit=Math.min(100,Math.max(1,Number.parseInt(url.searchParams.get("limit")||"20",10)||20));
  const skip=(page-1)*limit;

  if(path==="/api/admin/stats" && method==="GET") {
    const names=["users","tests","questions","attempts","notes","classes","jobs","notifications"];
    const counts=await Promise.all(names.map(async n=>[n,await db.collection(n).countDocuments({})]));
    const week=new Date(Date.now()-7*864e5);
    const recentCountPipeline=[
      {$addFields:{_createdAtDate:{$convert:{input:{$ifNull:["$created_at","$createdAt"]},to:"date",onError:null,onNull:null}}}},
      {$match:{_createdAtDate:{$gte:week}}},
      {$count:"count"},
    ];
    const [newUsersCount,newAttemptsCount,recentUsers,recentAttempts]=await Promise.all([
      db.collection("users").aggregate(recentCountPipeline).next(),
      db.collection("attempts").aggregate(recentCountPipeline).next(),
      db.collection("users").find({}).sort({_id:-1}).limit(5).toArray(),
      db.collection("attempts").find({}).sort({_id:-1}).limit(8).toArray(),
    ]);
    const newUsersThisWeek=Number(newUsersCount?.count||0);
    const attemptsThisWeek=Number(newAttemptsCount?.count||0);
    const recent=[];
    for(const a of recentAttempts){
      const [u,t]=await Promise.all([db.collection("users").findOne(idFilter(a.user_id)),db.collection("tests").findOne(idFilter(a.test_id))]);
      recent.push({id:idOf(a),name:u?.name||"",testTitle:t?.title||"",score:Number(a.score),total:a.total,accuracy:a.accuracy,createdAt:a.created_at});
    }
    return json({ ...Object.fromEntries(counts), admins:await db.collection("users").countDocuments({role:"admin"}),
      newUsersThisWeek,attemptsThisWeek,recentUsers:recentUsers.map(userDto),recentAttempts:recent });
  }

  if(path==="/api/admin/users" && method==="GET") {
    const q=(url.searchParams.get("q")||"").trim(), role=url.searchParams.get("role"), plan=url.searchParams.get("plan");
    const filter={};
    if(role) filter.role=role;
    if(plan==="premium") filter.$or=[{premium_until:{$gt:Date.now()}},{premiumUntil:{$gt:new Date()}}];
    if(plan==="free") filter.$and=[
      {$or:[{premium_until:null},{premium_until:{$lte:Date.now()}},{premium_until:{$exists:false}}]},
      {$or:[{premiumUntil:null},{premiumUntil:{$lte:new Date()}},{premiumUntil:{$exists:false}}]},
    ];
    if(q) {
      const escaped=q.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
      const search={$regex:escaped,$options:"i"};
      filter.$and=[...(filter.$and||[]),{$or:[{name:search},{email:search},{phone:search}]}];
    }
    const users=db.collection("users");
    const [total,rows]=await Promise.all([
      users.countDocuments(filter),
      users.find(filter).sort({_id:-1}).skip(skip).limit(limit).toArray(),
    ]);
    return json({users:rows.map(userDto),total,page,limit});
  }
  if(path==="/api/admin/users" && method==="POST") {
    const b=await readBody(request);
    if(!validObject(b)||!text(b.name,120,2)||!text(b.email,190,3)||!b.email.includes("@")||!text(b.password,100,6)||!["user","admin"].includes(b.role||"user"))
      return json({error:"Invalid user data."},400);
    const email=b.email.trim().toLowerCase();
    if(await db.collection("users").findOne({email})) return json({error:"Email already exists."},409);
    const id=await nextId(db,"users");
    const doc={_id:id,id,name:b.name.trim(),email,phone:b.phone||"",state:b.state||"",role:b.role||"user",
      password_hash:await hashPassword(b.password),is_blocked:false,premium_until:null,created_at:new Date(),updated_at:new Date()};
    await db.collection("users").insertOne(doc);
    return json({user:userDto(doc)},201);
  }
  const resetDeviceMatch=path.match(/^\/api\/admin\/users\/([^/]+)\/reset-device$/);
  if(resetDeviceMatch && method==="POST") {
    const rawTargetId=decodeURIComponent(resetDeviceMatch[1]);
    const targetId=/^\d+$/.test(rawTargetId)?Number(rawTargetId):rawTargetId;
    const target=await db.collection("users").findOne(idFilter(targetId));
    if(!target)return json({error:"User not found."},404);
    await db.collection("users").updateOne(idFilter(targetId),{
      $unset:{activeSessionId:"",activeSessionCreatedAt:"",activeSessionUserAgent:""},
      $set:{updated_at:new Date(),device_reset_at:new Date(),device_reset_by:idOf(user)},
    });
    await db.collection("audit_logs").insertOne({
      _id:crypto.randomUUID(),action:"admin_device_reset",actor_user_id:idOf(user),
      target_user_id:idOf(target),created_at:new Date(),
    });
    return json({ok:true,message:"Device access reset. The student must log in again."});
  }

  const userMatch=path.match(/^\/api\/admin\/users\/([^/]+)$/);
  if(userMatch && method==="PATCH") {
    const rawId=decodeURIComponent(userMatch[1]), id=/^\d+$/.test(rawId)?Number(rawId):rawId, b=await readBody(request);
    if(!validObject(b)) return json({error:"Invalid user data."},400);
    if(String(id)===String(user.id)&&(b.role==="user"||b.isBlocked===true)) return json({error:"You cannot remove your own admin access or block yourself."},400);
    const patch={};
    if(b.role!==undefined){if(!["user","admin"].includes(b.role))return json({error:"Invalid role."},400);patch.role=b.role;}
    if(b.isBlocked!==undefined){if(typeof b.isBlocked!=="boolean")return json({error:"isBlocked must be boolean."},400);patch.is_blocked=b.isBlocked;}
    if(b.name!==undefined){if(!text(b.name,120,2))return json({error:"Invalid name."},400);patch.name=b.name.trim();}
    if(b.newPassword!==undefined){if(!text(b.newPassword,100,6))return json({error:"Invalid password."},400);patch.passwordHash=await hashPassword(b.newPassword);}
    if(b.premiumDays!==undefined){
      if(!Number.isInteger(b.premiumDays)||b.premiumDays<0||b.premiumDays>3650)return json({error:"Invalid premiumDays."},400);
      const current=await db.collection("users").findOne(idFilter(id));
      if(!current)return json({error:"User not found."},404);
      patch.premium_until=b.premiumDays===0?null:Math.max(Date.now(),Number(current.premium_until||0))+b.premiumDays*864e5;
    }
    if(!Object.keys(patch).length)return json({error:"Nothing to change."},400);
    patch.updated_at=new Date();
    const updateDoc={$set:patch};
    // Blocking, password changes and role changes revoke every previously issued session.
    if(b.isBlocked===true||b.newPassword!==undefined||b.role!==undefined) {
      updateDoc.$unset={activeSessionId:"",activeSessionCreatedAt:"",activeSessionUserAgent:""};
      if(b.newPassword!==undefined) updateDoc.$unset.password_hash="";
    }
    const result=await db.collection("users").updateOne(idFilter(id),updateDoc);
    if(!result.matchedCount)return json({error:"User not found."},404);
    return json({user:userDto(await db.collection("users").findOne(idFilter(id)))});
  }
  if(userMatch && method==="DELETE") {
    const rawId=decodeURIComponent(userMatch[1]), id=/^\d+$/.test(rawId)?Number(rawId):rawId;
    if(String(id)===String(user.id))return json({error:"You cannot delete your own account."},400);
    const target=await db.collection("users").findOne(idFilter(id));
    if(!target)return json({ok:true});
    const [attempts,payments]=await Promise.all([
      db.collection("attempts").countDocuments({user_id:id}),db.collection("payments").countDocuments({user_id:id})]);
    if(attempts||payments)return json({error:"User has historical attempts or payments; block the account instead of deleting it."},409);
    await db.collection("users").deleteOne(idFilter(id));
    return json({ok:true});
  }

  if(path==="/api/admin/tests" && method==="GET") {
    const rows=await db.collection("tests").find({}).sort({sort_order:1,_id:-1}).toArray();
    const tests=await Promise.all(rows.map(async t=>testDto(t,await db.collection("questions").countDocuments({test_id:idOf(t)}),await db.collection("attempts").countDocuments({test_id:idOf(t)}))));
    return json({tests});
  }
  if(path==="/api/admin/tests" && method==="POST") {
    const b=await readBody(request); if(!validateTest(b))return json({error:"Invalid test data."},400);
    const slugBase=(b.title.trim().toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"test");
    let slug=slugBase;if(await db.collection("tests").findOne({slug}))slug=slugBase+"-"+Date.now().toString(36);
    const id=await nextId(db,"tests"),doc={_id:id,id,slug,...testRow(b),created_at:new Date()};
    await db.collection("tests").insertOne(doc);
    return json({test:testDto(doc,0,0)},201);
  }
  const testMatch=path.match(/^\/api\/admin\/tests\/(\d+)(?:\/(questions|questions\/import))?$/);
  if(testMatch) {
    const id=Number(testMatch[1]),action=testMatch[2]||"",filter=idFilter(id);
    if(!action&&method==="PUT"){
      const b=await readBody(request);if(!validateTest(b))return json({error:"Invalid test data."},400);
      const result=await db.collection("tests").updateOne(filter,{$set:testRow(b)});
      if(!result.matchedCount)return json({error:"Test not found."},404);
      const t=await db.collection("tests").findOne(filter);
      return json({test:testDto(t,await db.collection("questions").countDocuments({test_id:id}),await db.collection("attempts").countDocuments({test_id:id}))});
    }
    if(!action&&method==="DELETE"){
      const [attempts]=await Promise.all([db.collection("attempts").countDocuments({test_id:id})]);
      if(attempts)return json({error:"This test has attempts; archive it by unpublishing instead of deleting historical results."},409);
      await db.collection("questions").deleteMany({test_id:id});
      await db.collection("test_best").deleteMany({test_id:id});
      await db.collection("tests").deleteOne(filter);
      return json({ok:true});
    }
    if(action==="questions"&&method==="GET"){
      const rows=await db.collection("questions").find({test_id:id}).sort({q_num:1,_id:1}).toArray();
      return json({questions:rows.map(questionDto)});
    }
    if(action==="questions"&&method==="POST"||action==="questions/import"&&method==="POST"){
      if(!await db.collection("tests").findOne(filter))return json({error:"Test not found."},404);
      const body=await readBody(request);
      const bulk=action==="questions/import";
      const list=bulk?(Array.isArray(body)?body:body?.questions):[body];
      if(!Array.isArray(list)||!list.length||list.length>(bulk?500:1))return json({error:bulk?"Send 1 to 500 questions.":"Invalid question data."},400);
      for(let i=0;i<list.length;i++){const problem=questionError(list[i]);if(problem)return json({error:`Question ${i+1}: ${problem}`},400);}
      const last=await db.collection("questions").find({test_id:id}).sort({q_num:-1}).limit(1).next();
      let qNum=Number(last?.q_num||0)+1;
      const docs=[];
      let qid=await reserveIds(db,"questions",list.length);
      for(const q of list){docs.push({_id:qid,id:qid,...questionRow(q,id,qNum++),created_at:new Date()});qid++;}
      await db.collection("questions").insertMany(docs);
      return bulk?json({imported:docs.length},201):json({question:questionDto(docs[0])},201);
    }
  }
  const questionMatch=path.match(/^\/api\/admin\/questions\/(\d+)$/);
  if(questionMatch){
    const id=Number(questionMatch[1]),filter=idFilter(id),existing=await db.collection("questions").findOne(filter);
    if(method==="PUT"){
      if(!existing)return json({error:"Question not found."},404);
      const b=await readBody(request);const problem=questionError(b);if(problem)return json({error:problem==="invalid question data."?"Invalid question data.":problem},400);
      const qNum=b.qNum||existing.q_num;
      await db.collection("questions").updateOne(filter,{$set:questionRow(b,existing.test_id,qNum)});
      return json({question:questionDto(await db.collection("questions").findOne(filter))});
    }
    if(method==="DELETE"){
      if(existing)await db.collection("questions").deleteOne(filter);
      return json({ok:true});
    }
  }
  if(path==="/api/admin/attempts"&&method==="GET"){
    const testId=url.searchParams.get("testId");
    const filter=testId?{test_id:Number(testId)}:{};
    const [rows,total]=await Promise.all([
      db.collection("attempts").find(filter).sort({_id:-1}).skip(skip).limit(limit).toArray(),
      db.collection("attempts").countDocuments(filter)]);
    const attempts=[];
    for(const a of rows){
      const [u,t]=await Promise.all([db.collection("users").findOne(idFilter(a.user_id)),db.collection("tests").findOne(idFilter(a.test_id))]);
      attempts.push({id:idOf(a),name:u?.name||"",email:u?.email||"",testTitle:t?.title||"",score:Number(a.score),total:a.total,accuracy:a.accuracy,timeSpent:a.time_spent,createdAt:a.created_at});
    }
    return json({total,page,limit,attempts});
  }

  // Notes management
  if(path==="/api/admin/notes" && method==="GET") {
    const rows=await db.collection("notes").find({}).sort({sort_order:1,_id:-1}).toArray();
    return json({notes:await Promise.all(rows.map(async n=>({id:idOf(n),title:n.title,subject:n.subject||"",chapter:n.chapter||"",category:n.category||"clinical",
      content:n.content||"",keyPoints:parsed(n.key_points,[]),pdfUrl:n.pdf_url||"",pdfPreviewUrl:String(n.pdf_url||"").startsWith("r2://")?await signedR2Url(String(n.pdf_url).slice(5),env,String(auth.user.id)):((String(n.pdf_url||"").startsWith("https://")||String(n.pdf_url||"").startsWith("http://"))?n.pdf_url:""),hasPdf:Boolean(n.pdf_url),pdfName:n.pdf_name||"",
      pdfSize:Number(n.pdf_size||0),isFree:n.is_free===undefined?true:bool(n.is_free),locked:false,lockReason:null,
      isPublished:bool(n.is_published),sortOrder:Number(n.sort_order||0),createdAt:n.created_at}))) });
  }
  if(path==="/api/admin/notes" && method==="POST" || /^\/api\/admin\/notes\/\d+$/.test(path) && ["PUT","DELETE"].includes(method)) {
    const match=path.match(/\/(\d+)$/), id=match?Number(match[1]):null, b=method==="DELETE"?null:await readBody(request);
    if(method!=="DELETE" && (!validObject(b)||!text(b.title,255,2)||!["clinical","exam"].includes(b.category||"clinical")
      || typeof (b.content||"")!=="string" || (b.content||"").length>20000
      || (b.keyPoints!==undefined&&!Array.isArray(b.keyPoints))
      || (b.isFree!==undefined&&typeof b.isFree!=="boolean")||(b.isPublished!==undefined&&typeof b.isPublished!=="boolean")))
      return json({error:"Invalid note data."},400);
    const row=b?{title:b.title.trim(),subject:b.subject||"",chapter:b.chapter||"",category:b.category||"clinical",
      content:b.content||"",key_points:JSON.stringify(b.keyPoints||[]),pdf_url:String(b.pdfUrl||""),
      pdf_name:b.pdfUrl?(b.pdfName||"notes.pdf"):"",pdf_size:Number(b.pdfSize||0),is_free:b.isFree??true,
      is_published:b.isPublished??true,sort_order:b.sortOrder??0}:null;
    if(method==="POST"){
      if(!row.content.trim()&&!row.pdf_url)return json({error:"Add note text or upload a PDF."},400);
      const next=await nextId(db,"notes"),doc={_id:next,id:next,...row,created_at:new Date()};
      await db.collection("notes").insertOne(doc);
      return json({note:{...doc,keyPoints:parsed(doc.key_points,[]),pdfUrl:"",hasPdf:Boolean(doc.pdf_url),isFree:bool(doc.is_free),isPublished:bool(doc.is_published)}},201);
    }
    const filter=idFilter(id),existing=await db.collection("notes").findOne(filter);
    if(method==="DELETE"){if(existing)await db.collection("notes").deleteOne(filter);return json({ok:true});}
    if(!existing)return json({error:"Note not found."},404);
    if(!row.content.trim()&&!row.pdf_url)return json({error:"Add note text or upload a PDF."},400);
    await db.collection("notes").updateOne(filter,{$set:row});
    const saved=await db.collection("notes").findOne(filter);
    return json({note:{...saved,id:idOf(saved),keyPoints:parsed(saved.key_points,[]),pdfUrl:"",hasPdf:Boolean(saved.pdf_url),isFree:bool(saved.is_free),isPublished:bool(saved.is_published)}});
  }

  // Video/live class management
  if(path==="/api/admin/classes" && method==="GET"){
    const rows=await db.collection("classes").find({}).sort({sort_order:1,_id:-1}).toArray();
    return json({classes:await Promise.all(rows.map(async c=>({id:idOf(c),title:c.title,subject:c.subject||"",chapter:c.chapter||"",instructor:c.instructor||"",
      type:c.type||"recorded",status:c.status||"recorded",videoUrl:c.video_url||"",pdfUrl:c.pdf_url||"",pdfPreviewUrl:String(c.pdf_url||"").startsWith("r2://")?await signedR2Url(String(c.pdf_url).slice(5),env,String(auth.user.id)):((String(c.pdf_url||"").startsWith("https://")||String(c.pdf_url||"").startsWith("http://"))?c.pdf_url:""),pdfName:c.pdf_name||"",
      hasPdf:Boolean(c.pdf_url),thumbnailUrl:c.thumbnail_url||"",customThumbnail:c.thumbnail_url||"",locked:false,lockReason:null,
      description:c.description||"",scheduledAt:c.scheduled_at||"",durationMinutes:Number(c.duration_minutes||0),
      isFree:c.is_free===undefined?true:bool(c.is_free),isPublished:bool(c.is_published),sortOrder:Number(c.sort_order||0),createdAt:c.created_at}))) });
  }
  if(path==="/api/admin/classes" && method==="POST" || /^\/api\/admin\/classes\/\d+$/.test(path)&&["PUT","DELETE"].includes(method)){
    const match=path.match(/\/(\d+)$/),id=match?Number(match[1]):null,b=method==="DELETE"?null:await readBody(request);
    if(method!=="DELETE"&&(!validObject(b)||!text(b.title,255,2)||!["live","recorded"].includes(b.type||"recorded")
      ||!["upcoming","live","recorded"].includes(b.status||"recorded")||!text(b.videoUrl,1000,9)||!/^https?:\/\//i.test(b.videoUrl)
      ||(b.isFree!==undefined&&typeof b.isFree!=="boolean")||(b.isPublished!==undefined&&typeof b.isPublished!=="boolean")))
      return json({error:"Invalid class data. A valid http(s) videoUrl is required."},400);
    const row=b?{title:b.title.trim(),subject:b.subject||"",chapter:b.chapter||"",instructor:b.instructor||"",type:b.type||"recorded",
      status:b.status||"recorded",video_url:b.videoUrl,pdf_url:b.pdfUrl||"",pdf_name:b.pdfUrl?(b.pdfName||"class-notes.pdf"):"",
      thumbnail_url:b.thumbnailUrl||"",description:b.description||"",scheduled_at:b.scheduledAt||"",duration_minutes:b.durationMinutes||0,
      is_free:b.isFree??true,is_published:b.isPublished??true,sort_order:b.sortOrder??0}:null;
    if(method==="POST"){
      const next=await nextId(db,"classes"),doc={_id:next,id:next,...row,created_at:new Date()};
      await db.collection("classes").insertOne(doc);
      if(b.notifyUsers&&doc.is_published){
        const nid=await nextId(db,"notifications");
        await db.collection("notifications").insertOne({_id:nid,id:nid,type:"class",title:`New class: ${doc.title}`,
          message:[doc.is_free?"":"Premium",doc.subject,doc.chapter,doc.instructor].filter(Boolean).join(" • ")||"Watch in Video & Live Classes",
          link:"/classes",link_label:"Open classes",created_at:new Date()});
      }
      return json({classItem:{...doc,id:next,videoUrl:doc.video_url,pdfUrl:"",thumbnailUrl:doc.thumbnail_url,isFree:bool(doc.is_free),isPublished:bool(doc.is_published)}},201);
    }
    const filter=idFilter(id),existing=await db.collection("classes").findOne(filter);
    if(method==="DELETE"){if(existing)await db.collection("classes").deleteOne(filter);return json({ok:true});}
    if(!existing)return json({error:"Class not found."},404);
    await db.collection("classes").updateOne(filter,{$set:row});
    if(b.notifyUsers&&b.isPublished){
      const nid=await nextId(db,"notifications");
      await db.collection("notifications").insertOne({_id:nid,id:nid,type:"class",title:`Class updated: ${b.title}`,
        message:[b.isFree?"":"Premium",b.subject,b.chapter,b.instructor].filter(Boolean).join(" • ")||"Watch in Video & Live Classes",
        link:"/classes",link_label:"Open classes",created_at:new Date()});
    }
    const saved=await db.collection("classes").findOne(filter);
    return json({classItem:{...saved,id:idOf(saved),videoUrl:saved.video_url,pdfUrl:"",thumbnailUrl:saved.thumbnail_url,isFree:bool(saved.is_free),isPublished:bool(saved.is_published)}});
  }

  // Job management
  if(path==="/api/admin/jobs"&&method==="GET"){
    const [rows,total]=await Promise.all([db.collection("jobs").find({}).sort({_id:-1}).skip(skip).limit(limit).toArray(),db.collection("jobs").countDocuments({})]);
    return json({jobs:rows.map(j=>({id:idOf(j),title:j.title,organization:j.organization,description:j.description||"",location:j.location||"",
      vacancies:j.vacancies||"",qualification:j.qualification||"",salary:j.salary||"",startDate:j.start_date||null,lastDate:j.last_date||null,
      examDate:j.exam_date||null,links:parsed(j.links,[]),tags:parsed(j.tags,[]),isImportant:bool(j.is_important),isPublished:bool(j.is_published),createdAt:j.created_at})),total,page,limit});
  }
  if(path==="/api/admin/jobs"&&method==="POST"||/^\/api\/admin\/jobs\/\d+$/.test(path)&&["PUT","DELETE"].includes(method)){
    const match=path.match(/\/(\d+)$/),id=match?Number(match[1]):null,b=method==="DELETE"?null:await readBody(request);
    if(method!=="DELETE"&&(!validObject(b)||!text(b.title,255,3)||!text(b.organization,190,2)
      ||(b.links!==undefined&&!Array.isArray(b.links))||(b.tags!==undefined&&!Array.isArray(b.tags))))
      return json({error:"Invalid job data."},400);
    const row=b?{title:b.title.trim(),organization:b.organization.trim(),description:b.description||"",location:b.location||"",
      vacancies:b.vacancies||"",qualification:b.qualification||"",salary:b.salary||"",start_date:b.startDate||null,
      last_date:b.lastDate||null,exam_date:b.examDate||null,links:JSON.stringify(b.links||[]),tags:JSON.stringify(b.tags||[]),
      is_important:b.isImportant??false,is_published:b.isPublished??true}:null;
    if(method==="POST"){
      const next=await nextId(db,"jobs"),doc={_id:next,id:next,...row,created_at:new Date()};
      await db.collection("jobs").insertOne(doc);
      if(b.notifyUsers!==false&&doc.is_published){
        const nid=await nextId(db,"notifications");
        const parts=[doc.organization];if(doc.vacancies)parts.push(`${doc.vacancies} posts`);if(doc.last_date)parts.push(`Last date: ${doc.last_date}`);if(doc.exam_date)parts.push(`Exam: ${doc.exam_date}`);
        await db.collection("notifications").insertOne({_id:nid,id:nid,type:"job",title:`New job: ${doc.title}`,message:parts.join(" • "),
          link:`/jobs/${next}`,link_label:"View details",job_id:next,created_at:new Date()});
      }
      return json({job:{...doc,id:next,links:parsed(doc.links,[]),tags:parsed(doc.tags,[]),isImportant:bool(doc.is_important),isPublished:bool(doc.is_published)}},201);
    }
    const filter=idFilter(id),existing=await db.collection("jobs").findOne(filter);
    if(method==="DELETE"){if(existing)await db.collection("jobs").deleteOne(filter);return json({ok:true});}
    if(!existing)return json({error:"Job not found."},404);
    await db.collection("jobs").updateOne(filter,{$set:row});
    if(b.notifyUsers!==false&&b.isPublished){
      const nid=await nextId(db,"notifications");
      const parts=[b.organization];if(b.vacancies)parts.push(`${b.vacancies} posts`);if(b.lastDate)parts.push(`Last date: ${b.lastDate}`);if(b.examDate)parts.push(`Exam: ${b.examDate}`);
      await db.collection("notifications").insertOne({_id:nid,id:nid,type:"job",title:`Job updated: ${b.title}`,message:parts.join(" • "),
        link:`/jobs/${id}`,link_label:"View details",job_id:id,created_at:new Date()});
    }
    const saved=await db.collection("jobs").findOne(filter);
    return json({job:{...saved,id:idOf(saved),links:parsed(saved.links,[]),tags:parsed(saved.tags,[]),isImportant:bool(saved.is_important),isPublished:bool(saved.is_published)}});
  }

  // Notifications
  if(path==="/api/admin/notifications"&&method==="GET"){
    const rows=await db.collection("notifications").find({}).sort({_id:-1}).limit(200).toArray();
    return json({notifications:rows.map(n=>({id:idOf(n),type:n.type,title:n.title,message:n.message||"",link:n.link||"",linkLabel:n.link_label||"",jobId:n.job_id,createdAt:n.created_at}))});
  }
  if(path==="/api/admin/notifications"&&method==="POST"){
    const b=await readBody(request);
    if(!validObject(b)||!text(b.title,255,2)||!["general","job","test","class"].includes(b.type||"general")
      ||(b.link!==undefined&&(!text(b.link,500)||!(b.link.startsWith("/")||/^https?:\/\//i.test(b.link)))))
      return json({error:"Invalid notification data."},400);
    const id=await nextId(db,"notifications"),doc={_id:id,id,type:b.type||"general",title:b.title.trim(),message:b.message||"",
      link:b.link||"",link_label:b.linkLabel||"",created_at:new Date()};
    await db.collection("notifications").insertOne(doc);
    return json({notification:{id,type:doc.type,title:doc.title,message:doc.message,link:doc.link,linkLabel:doc.link_label,createdAt:doc.created_at}},201);
  }
  const notificationMatch=path.match(/^\/api\/admin\/notifications\/(\d+)$/);
  if(notificationMatch&&method==="DELETE"){await db.collection("notifications").deleteOne(idFilter(Number(notificationMatch[1])));return json({ok:true});}

  // Site settings; only known top-level keys can be changed.
  if(path==="/api/admin/settings"&&method==="GET"){
    const row=await db.collection("settings").findOne({key:"site"});
    return json({site:{...DEFAULT_SITE,...(row?parsed(row.value,{}):{})},defaults:DEFAULT_SITE});
  }
  if(path==="/api/admin/settings"&&method==="PUT"){
    const b=await readBody(request);if(!validObject(b))return json({error:"Invalid settings."},400);
    const patch={};for(const key of Object.keys(DEFAULT_SITE))if(b[key]!==undefined)patch[key]=b[key];
    if(patch.modules!==undefined&&!Array.isArray(patch.modules))return json({error:"modules must be a list."},400);
    if(patch.examCategories!==undefined&&!Array.isArray(patch.examCategories))return json({error:"examCategories must be a list."},400);
    if(patch.premiumPlans!==undefined){
      if(!Array.isArray(patch.premiumPlans))return json({error:"premiumPlans must be a list."},400);
      patch.premiumPlans=patch.premiumPlans.map(p=>({id:String(p.id||"").slice(0,40),name:String(p.name||""),days:Number(p.days),price:Number(p.price)}))
        .filter(p=>p.id&&p.name&&Number.isInteger(p.days)&&p.days>0&&p.price>=1);
      if(patch.premiumPlans.length!==b.premiumPlans.length||new Set(patch.premiumPlans.map(p=>p.id)).size!==patch.premiumPlans.length)
        return json({error:"Each plan needs a unique id, name, positive days and price."},400);
    }
    if(JSON.stringify(patch).length>50000)return json({error:"Settings are too large."},400);
    const current=await db.collection("settings").findOne({key:"site"}),site={...DEFAULT_SITE,...(current?parsed(current.value,{}):{}),...patch};
    await db.collection("settings").updateOne({key:"site"},{$set:{value:JSON.stringify(site),updated_at:new Date()}},{upsert:true});
    return json({site});
  }
  if(path==="/api/admin/settings/reset"&&method==="POST"){
    await db.collection("settings").deleteOne({key:"site"});
    return json({site:DEFAULT_SITE});
  }

  if(path==="/api/admin/exam-categories"&&method==="GET") return json({categories:DEFAULT_SITE.examCategories});

  // Read-only payment ledger. Payment creation and verification are migrated separately.
  if(path==="/api/admin/payments"&&method==="GET"){
    const filter=url.searchParams.get("status")?{status:url.searchParams.get("status")}:{};
    const [rows,total,paidTotal]=await Promise.all([
      db.collection("payments").find(filter).sort({_id:-1}).skip(skip).limit(limit).toArray(),
      db.collection("payments").countDocuments(filter),
      db.collection("payments").aggregate([{$match:{status:"paid"}},{$group:{_id:null,total:{$sum:"$amount"}}}]).toArray()]);
    const payments=[];
    for(const p of rows){const u=await db.collection("users").findOne(idFilter(p.user_id));payments.push({id:idOf(p),name:u?.name||"",email:u?.email||"",
      planName:p.plan_name,days:p.days,amountRupees:Number(p.amount||0)/100,status:p.status,orderId:p.order_id,paymentId:p.payment_id||"",createdAt:p.created_at,paidAt:p.paid_at});}
    return json({total,page,limit,paidTotalRupees:Number(paidTotal[0]?.total||0)/100,payments});
  }
  if(path==="/api/admin/uploads/pdf"||path==="/api/admin/uploads/image")
    return json({error:"Worker R2 upload support is not configured yet."},501);

  return json({error:"Admin route not found.",code:"NOT_FOUND"},404);
}
