import { verifyToken, hashPassword } from "./auth.js";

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
  topic: q.topic || "", level: q.level || "Moderate", question: q.question,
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
function validateQuestion(q) {
  return validObject(q) && text(q.question,5000,3) && Array.isArray(q.options) && q.options.length >= 2 && q.options.length <= 8
    && q.options.every(o => validObject(o) && text(o.id,4,1) && text(o.text,1000,1))
    && text(q.correctAnswer,4,1) && q.options.some(o => o.id === q.correctAnswer)
    && ["Easy","Moderate","Hard"].includes(q.level || "Moderate")
    && ["explanation","highYieldKeyPoints","whyOtherOptionsWrong"].every(k => q[k] === undefined || Array.isArray(q[k]));
}
function questionRow(q,testId,qNum) {
  return { test_id:testId, q_num:q.qNum || qNum, exam_ref:q.exam || "", subject:q.subject || "", topic:q.topic || "",
    level:q.level || "Moderate", question:q.question.trim(), options:JSON.stringify(q.options),
    correct_answer:q.correctAnswer, explanation:JSON.stringify(q.explanation || []),
    why_wrong:JSON.stringify(q.whyOtherOptionsWrong || []), nursing_tip:q.priorityNursingTip || "",
    exam_tip:q.examTip || "", key_points:JSON.stringify(q.highYieldKeyPoints || []) };
}
async function nextId(db, collectionName) {
  const latest = await db.collection(collectionName).find({}, {projection:{_id:1,id:1}}).sort({_id:-1}).limit(1).next();
  const seed = Math.max(Number(latest?._id)||0, Number(latest?.id)||0);
  const counters = db.collection("_counters");
  await counters.updateOne({_id:collectionName}, {$max:{value:seed}}, {upsert:true});
  await counters.updateOne({_id:collectionName}, {$inc:{value:1}}, {upsert:true});
  const counter = await counters.findOne({_id:collectionName});
  return counter.value;
}
async function requireAdmin(request,db,secret) {
  const h = request.headers.get("Authorization") || "";
  const claims = await verifyToken(h.startsWith("Bearer ") ? h.slice(7) : "",secret);
  if (!claims) return {response:json({error:"Please log in to continue."},401)};
  const raw=String(claims.sub), n=/^\d+$/.test(raw)?Number(raw):null;
  const user=await db.collection("users").findOne(n===null?{_id:raw}:{$or:[{_id:n},{id:n},{_id:raw}]});
  if (!user) return {response:json({error:"Account not found."},401)};
  if (bool(user.is_blocked ?? user.isBlocked)) return {response:json({error:"Your account is blocked. Contact the admin."},403)};
  if (user.role!=="admin") return {response:json({error:"Admin access only."},403)};
  return {user:{...user,id:idOf(user)}};
}
async function findTest(db,id) {
  const n=Number(id);
  return db.collection("tests").findOne(Number.isSafeInteger(n)&&String(n)===String(id)?{$or:[{_id:n},{id:n}]}:{slug:String(id)});
}
async function readBody(request) { try { return await request.json(); } catch { return null; } }

export async function handleAdminApi(request,db,env) {
  const url=new URL(request.url), path=url.pathname, method=request.method;
  if (!path.startsWith("/api/admin/")) return null;
  const auth=await requireAdmin(request,db,env.JWT_SECRET);
  if (auth.response) return auth.response;
  const user=auth.user;
  const page=Math.max(1,Number.parseInt(url.searchParams.get("page")||"1",10)||1);
  const limit=Math.min(100,Math.max(1,Number.parseInt(url.searchParams.get("limit")||"20",10)||20));
  const skip=(page-1)*limit;

  if(path==="/api/admin/stats" && method==="GET") {
    const names=["users","tests","questions","attempts","notes","classes","jobs","notifications"];
    const counts=await Promise.all(names.map(async n=>[n,await db.collection(n).countDocuments({})]));
    const week=Date.now()-7*864e5;
    const [allUsers,allAttempts,recentUsers,recentAttempts]=await Promise.all([
      db.collection("users").find({}).toArray(), db.collection("attempts").find({}).toArray(),
      db.collection("users").find({}).sort({_id:-1}).limit(5).toArray(),
      db.collection("attempts").find({}).sort({_id:-1}).limit(8).toArray(),
    ]);
    const isRecent=(value)=>{const time=value instanceof Date?value.getTime():Date.parse(String(value||"").replace(" ","T")+"Z");return Number.isFinite(time)&&time>=week;};
    const newUsersThisWeek=allUsers.filter(u=>isRecent(u.created_at??u.createdAt)).length;
    const attemptsThisWeek=allAttempts.filter(a=>isRecent(a.created_at??a.createdAt)).length;
    const recent=[];
    for(const a of recentAttempts){
      const [u,t]=await Promise.all([db.collection("users").findOne(idFilter(a.user_id)),db.collection("tests").findOne(idFilter(a.test_id))]);
      recent.push({id:idOf(a),name:u?.name||"",testTitle:t?.title||"",score:Number(a.score),total:a.total,accuracy:a.accuracy,createdAt:a.created_at});
    }
    return json({ ...Object.fromEntries(counts), admins:await db.collection("users").countDocuments({role:"admin"}),
      newUsersThisWeek,attemptsThisWeek,recentUsers:recentUsers.map(userDto),recentAttempts:recent });
  }

  if(path==="/api/admin/users" && method==="GET") {
    const q=(url.searchParams.get("q")||"").trim().toLowerCase(), role=url.searchParams.get("role"), plan=url.searchParams.get("plan");
    const filter={};
    if(role) filter.role=role;
    if(plan==="premium") filter.premium_until={$gt:Date.now()};
    if(plan==="free") filter.$or=[{premium_until:null},{premium_until:{$lte:Date.now()}},{premium_until:{$exists:false}}];
    let rows=await db.collection("users").find(filter).sort({_id:-1}).toArray();
    if(q) rows=rows.filter(u=>[u.name,u.email,u.phone].join(" ").toLowerCase().includes(q));
    const total=rows.length;
    return json({users:rows.slice(skip,skip+limit).map(userDto),total,page,limit});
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
  const userMatch=path.match(/^\/api\/admin\/users\/(\d+)$/);
  if(userMatch && method==="PATCH") {
    const id=Number(userMatch[1]), b=await readBody(request);
    if(!validObject(b)) return json({error:"Invalid user data."},400);
    if(id===Number(user.id)&&(b.role==="user"||b.isBlocked===true)) return json({error:"You cannot remove your own admin access or block yourself."},400);
    const patch={};
    if(b.role!==undefined){if(!["user","admin"].includes(b.role))return json({error:"Invalid role."},400);patch.role=b.role;}
    if(b.isBlocked!==undefined){if(typeof b.isBlocked!=="boolean")return json({error:"isBlocked must be boolean."},400);patch.is_blocked=b.isBlocked;}
    if(b.name!==undefined){if(!text(b.name,120,2))return json({error:"Invalid name."},400);patch.name=b.name.trim();}
    if(b.newPassword!==undefined){if(!text(b.newPassword,100,6))return json({error:"Invalid password."},400);patch.password_hash=await hashPassword(b.newPassword);}
    if(b.premiumDays!==undefined){
      if(!Number.isInteger(b.premiumDays)||b.premiumDays<0||b.premiumDays>3650)return json({error:"Invalid premiumDays."},400);
      const current=await db.collection("users").findOne(idFilter(id));
      if(!current)return json({error:"User not found."},404);
      patch.premium_until=b.premiumDays===0?null:Math.max(Date.now(),Number(current.premium_until||0))+b.premiumDays*864e5;
    }
    if(!Object.keys(patch).length)return json({error:"Nothing to change."},400);
    patch.updated_at=new Date();
    const result=await db.collection("users").updateOne(idFilter(id),{$set:patch});
    if(!result.matchedCount)return json({error:"User not found."},404);
    return json({user:userDto(await db.collection("users").findOne(idFilter(id)))});
  }
  if(userMatch && method==="DELETE") {
    const id=Number(userMatch[1]);
    if(id===Number(user.id))return json({error:"You cannot delete your own account."},400);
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
      for(let i=0;i<list.length;i++)if(!validateQuestion(list[i]))return json({error:`Question ${i+1}: invalid question data.`},400);
      const last=await db.collection("questions").find({test_id:id}).sort({q_num:-1}).limit(1).next();
      let qNum=Number(last?.q_num||0)+1;
      const docs=[];
      for(const q of list){const qid=await nextId(db,"questions");docs.push({_id:qid,id:qid,...questionRow(q,id,qNum++),created_at:new Date()});}
      await db.collection("questions").insertMany(docs);
      return bulk?json({imported:docs.length},201):json({question:questionDto(docs[0])},201);
    }
  }
  const questionMatch=path.match(/^\/api\/admin\/questions\/(\d+)$/);
  if(questionMatch){
    const id=Number(questionMatch[1]),filter=idFilter(id),existing=await db.collection("questions").findOne(filter);
    if(method==="PUT"){
      if(!existing)return json({error:"Question not found."},404);
      const b=await readBody(request);if(!validateQuestion(b))return json({error:"Invalid question data."},400);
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
  return json({error:"Admin route not found.",code:"NOT_FOUND"},404);
}
