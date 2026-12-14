import { verifyToken } from "./auth.js";

const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8"}});
const MAX_PDF=25*1024*1024,MAX_IMAGE=2*1024*1024,encoder=new TextEncoder();
const bool=v=>v===true||v===1||v==="1";
function safeEqual(a,b){const x=encoder.encode(String(a||"")),y=encoder.encode(String(b||""));let d=x.length^y.length;for(let i=0;i<Math.max(x.length,y.length);i++)d|=(x[i]||0)^(y[i]||0);return d===0;}
async function signature(secret,value){const key=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",key,encoder.encode(value))),b=>b.toString(16).padStart(2,"0")).join("");}
function safeName(name,extension){const base=String(name||"file").split(/[\\/]/).pop().replace(/\.[^.]*$/,"").toLowerCase().replace(/[^a-z0-9_-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,60)||"file";return base+"."+extension;}
function imageType(bytes){if(bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return["jpg","image/jpeg"];if(bytes.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return["png","image/png"];if(bytes.length>=12&&new TextDecoder().decode(bytes.slice(0,4))==="RIFF"&&new TextDecoder().decode(bytes.slice(8,12))==="WEBP")return["webp","image/webp"];return null;}
async function admin(request,db,env){const h=request.headers.get("Authorization")||"",claims=await verifyToken(h.startsWith("Bearer ")?h.slice(7):"",env.JWT_SECRET);if(!claims)return null;const raw=String(claims.sub),n=/^\d+$/.test(raw)?Number(raw):null;const user=await db.collection("users").findOne(n===null?{_id:raw}:{$or:[{_id:n},{_id:raw},{id:n}]});return user&&!bool(user.is_blocked??user.isBlocked)&&user.role==="admin"?user:null;}
async function userFromRequest(request,db,env){const h=request.headers.get("Authorization")||"",claims=await verifyToken(h.startsWith("Bearer ")?h.slice(7):"",env.JWT_SECRET);if(!claims)return null;const raw=String(claims.sub),n=/^\d+$/.test(raw)?Number(raw):null;const user=await db.collection("users").findOne(n===null?{_id:raw}:{$or:[{_id:n},{_id:raw},{id:n}]});return user&&!bool(user.is_blocked??user.isBlocked)?user:null;}
async function signedUrl(key,env,userId="public"){const exp=Math.floor(Date.now()/1000)+6*3600;const subject=String(userId??"public");const sig=await signature(env.FILE_SIGNING_SECRET||env.JWT_SECRET,key+":"+exp+":"+subject);return `/api/files/${key}?exp=${exp}&uid=${encodeURIComponent(subject)}&sig=${sig}`;}
async function upload(request,db,env){
  if(!await admin(request,db,env))return json({error:"Admin access only."},403);
  const url=new URL(request.url),kind=url.pathname.endsWith("/pdf")?"pdf":"image";
  const bucket=env.ASSETS;if(!bucket)return json({error:"Cloudflare R2 bucket binding ASSETS is not configured."},503);
  const length=Number(request.headers.get("Content-Length")||0),max=kind==="pdf"?MAX_PDF:MAX_IMAGE;
  if(length>max)return json({error:kind==="pdf"?"PDF file must be 25 MB or smaller.":"Image must be 2 MB or smaller."},413);
  const bytes=new Uint8Array(await request.arrayBuffer());
  if(!bytes.length||bytes.length>max)return json({error:"Empty or oversized file."},400);
  let extension,type;
  if(kind==="pdf"){if(bytes.length<5||new TextDecoder().decode(bytes.slice(0,5))!=="%PDF-")return json({error:"File must be a valid PDF."},400);extension="pdf";type="application/pdf";}
  else{const detected=imageType(bytes);if(!detected)return json({error:"Image must be a JPG, PNG or WebP file."},400);[extension,type]=detected;}
  const filename=safeName(url.searchParams.get("filename"),extension),key=`${kind==="pdf"?"pdfs":"images"}/${Date.now().toString(36)}-${crypto.randomUUID()}-${filename}`;
  await bucket.put(key,bytes,{httpMetadata:{contentType:type,contentDisposition:kind==="pdf"?"inline":"inline",cacheControl:kind==="pdf"?"private, no-store":"public, max-age=31536000, immutable"},customMetadata:{kind,originalName:filename}});
  const file={url:kind==="pdf"?`r2://${key}`:`/api/files/${key}`,previewUrl:kind==="pdf"?await signedUrl(key,env,String((await admin(request,db,env)).id??(await admin(request,db,env))._id)):undefined,name:filename,size:bytes.length};
  return json({file},201);
}
async function serveFile(request,db,env){
  const url=new URL(request.url),key=decodeURIComponent(url.pathname.slice("/api/files/".length));
  if(!/^(pdfs|images)\/[a-z0-9-]+\.(pdf|jpg|png|webp)$/i.test(key))return json({error:"File not found."},404);
  const bucket=env.ASSETS;if(!bucket)return json({error:"File storage is not configured."},503);
  if(key.startsWith("pdfs/")){
    const exp=Number(url.searchParams.get("exp")),sig=url.searchParams.get("sig")||"";
    if(!Number.isSafeInteger(exp)||exp*1000<Date.now()||exp*1000>Date.now()+7*3600*1000||!safeEqual(await signature(env.FILE_SIGNING_SECRET||env.JWT_SECRET,key+":"+exp),sig))return json({error:"This link has expired. Please open the file again from the website."},403);
    const [note,classItem]=await Promise.all([
      db.collection("notes").findOne({pdf_url:"r2://"+key}),
      db.collection("classes").findOne({pdf_url:"r2://"+key}),
    ]);
    if(!note&&!classItem)return json({error:"File not found."},404);
    const user=await userFromRequest(request,db,env);
    if(note){const free=note.is_free===undefined||note.is_free===null||bool(note.is_free);const premium=Number(user?.premium_until??user?.premiumUntil??0)>Date.now()||user?.role==="admin";if(!free&&!premium)return json({error:"Premium access required."},403);}
    if(classItem){if(uid==="public")return json({error:"Please log in to continue."},401);const free=classItem.is_free===undefined||classItem.is_free===null||bool(classItem.is_free);const premium=Number(user?.premium_until??user?.premiumUntil??0)>Date.now()||user?.role==="admin";if(!user||(!free&&!premium))return json({error:free?"Please log in to continue.":"Premium access required."},403);}
  }
  const object=await bucket.get(key);if(!object)return json({error:"File not found."},404);
  const headers=new Headers();object.writeHttpMetadata(headers);headers.set("etag",object.httpEtag);headers.set("x-content-type-options","nosniff");headers.set("content-disposition","inline");headers.set("cache-control",key.startsWith("pdfs/")?"private, no-store":"public, max-age=31536000, immutable");
  return new Response(object.body,{headers});
}
export async function handleFileApi(request,db,env){
  const path=new URL(request.url).pathname;
  if(path==="/api/admin/uploads/pdf"||path==="/api/admin/uploads/image"){
    if(request.method!=="POST")return json({error:"Method not allowed."},405);
    return upload(request,db,env);
  }
  if(path.startsWith("/api/files/")&&request.method==="GET")return serveFile(request,db,env);
  return null;
}
export { signedUrl as signedR2Url };
