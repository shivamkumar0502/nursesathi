import { authenticateRequest, publicUser } from "./auth.js";
import { DEFAULT_SITE } from "./content-api.js";

const H={"content-type":"application/json; charset=utf-8"};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:H});
const DAY_MS=864e5;
const encoder=new TextEncoder();
const hex=(bytes)=>Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
async function hmac(secret,value){
  const key=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC",key,typeof value==="string"?encoder.encode(value):value)));
}
function safeEqual(a,b){
  const x=encoder.encode(String(a||"").toLowerCase()),y=encoder.encode(String(b||"").toLowerCase());
  let diff=x.length^y.length;
  for(let i=0;i<Math.max(x.length,y.length);i++)diff|=(x[i]||0)^(y[i]||0);
  return diff===0;
}
function cleanPlans(list){
  return (Array.isArray(list)?list:[]).map(p=>({id:String(p.id||"").slice(0,40),name:String(p.name||""),days:Number(p.days),price:Number(p.price)}))
    .filter(p=>p.id&&p.name&&Number.isInteger(p.days)&&p.days>0&&Number.isFinite(p.price)&&p.price>=1);
}
function parse(value,fallback){if(value===undefined||value===null||value==="")return fallback;if(typeof value!=="string")return value;try{return JSON.parse(value)}catch{return fallback}}
async function currentUser(request,db,secret){
  const auth=await authenticateRequest(request,db,secret);
  if(!auth){const hasToken=(request.headers.get("Authorization")||"").startsWith("Bearer ");return {response:json(hasToken?{error:"Your session is no longer active. Please log in again.",code:"SESSION_REPLACED"}:{error:"Please log in to continue.",code:"UNAUTHENTICATED"},401)}};
  const user=auth.user;
  if(user.is_blocked===true||user.is_blocked===1||user.isBlocked===true)return {response:json({error:"Your account is blocked. Contact the admin."},403)};
  return {user:{...user,id:user._id??user.id}};
}
async function siteSettings(db){
  const row=await db.collection("settings").findOne({key:"site"});
  return { ...DEFAULT_SITE, ...parse(row?.value,{}) };
}
async function razorpay(env,method,path,body){
  const keyId=env.RAZORPAY_KEY_ID,keySecret=env.RAZORPAY_KEY_SECRET;
  const auth=btoa(`${keyId}:${keySecret}`);
  const response=await fetch(`${(env.RAZORPAY_API_BASE||"https://api.razorpay.com/v1").replace(/\/$/,"")}${path}`,{
    method,headers:{Authorization:`Basic ${auth}`,"Content-Type":"application/json"},
    body:body?JSON.stringify(body):undefined,
  });
     const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = data?.error || {};
    throw new Error(JSON.stringify({
      httpStatus: response.status,
      code: err.code || null,
      description: err.description || null,
      reason: err.reason || null,
      source: err.source || null,
      step: err.step || null,
      field: err.field || null,
    }));
  }

  return data;
}
// Apply a captured payment without MongoDB multi-document transactions.
// Shared/free MongoDB tiers may not support transactions. The user document stores
// the order ID atomically with the premium extension, making webhook retries safe.
async function markPaid(db,orderId,paymentId){
  const payments=db.collection("payments"),users=db.collection("users");
  const payment=await payments.findOne({order_id:orderId});
  if(!payment)return null;

  const rawId=String(payment.user_id);
  const numericId=/^\\d+$/.test(rawId)?Number(rawId):null;
  const userFilter=numericId===null
    ? {_id:payment.user_id}
    : {$or:[{_id:numericId},{_id:payment.user_id},{id:numericId}]};
  const now=Date.now();
  const days=Number(payment.days);
  if(!Number.isInteger(days)||days<1)throw new Error("Payment has an invalid premium duration");

  // One atomic update both extends access and records that this order was applied.
  // A duplicate webhook cannot extend the same order twice.
  await users.updateOne(
    {...userFilter,premiumPaymentOrderIds:{$ne:orderId}},
    [{$set:{
      premiumUntil:{
        $add:[
          {$max:[{$ifNull:["$premium_until",{$ifNull:["$premiumUntil",0]}]},now]},
          days*DAY_MS
        ]
      },
      premium_until:{
        $add:[
          {$max:[{$ifNull:["$premium_until",{$ifNull:["$premiumUntil",0]}]},now]},
          days*DAY_MS
        ]
      },
      premiumPaymentOrderIds:{
        $setUnion:[{$ifNull:["$premiumPaymentOrderIds",[]]},[orderId]]
      },
      updatedAt:new Date(now),
      updated_at:new Date(now)
    }}]
  );

  const owner=await users.findOne(userFilter,{projection:{_id:1,premiumPaymentOrderIds:1}});
  if(!owner)throw new Error("Payment owner account not found");
  if(!Array.isArray(owner.premiumPaymentOrderIds)||!owner.premiumPaymentOrderIds.includes(orderId)){
    throw new Error("Premium entitlement could not be applied to the payment owner");
  }

  await payments.updateOne(
    {order_id:orderId,status:{$ne:"paid"}},
    {$set:{status:"paid",payment_id:paymentId,paid_at:new Date(now)}}
  );
  return await payments.findOne({order_id:orderId});
}
export async function handlePaymentApi(request,db,env,client){
  const url=new URL(request.url),path=url.pathname,method=request.method;
  if(!path.startsWith("/api/payments/"))return null;
  if(path==="/api/payments/plans"&&method==="GET"){
    const site=await siteSettings(db),enabled=Boolean(env.RAZORPAY_KEY_ID&&env.RAZORPAY_KEY_SECRET);
    return json({enabled,keyId:enabled?env.RAZORPAY_KEY_ID:"",plans:cleanPlans(site.premiumPlans)});
  }
  if(path==="/api/payments/webhook"&&method==="POST"){
    if(!env.RAZORPAY_WEBHOOK_SECRET)return json({error:"Webhook not set up."},400);
    const raw=new Uint8Array(await request.arrayBuffer());
    if(raw.length>1024*1024)return json({error:"Webhook payload too large."},413);
    const signature=request.headers.get("x-razorpay-signature")||"";
    if(!safeEqual(await hmac(env.RAZORPAY_WEBHOOK_SECRET,raw),signature))return json({error:"Bad signature."},400);
    let event;try{event=JSON.parse(new TextDecoder().decode(raw))}catch{return json({error:"Invalid JSON."},400)}
    const payment=event?.payload?.payment?.entity;
    if(["payment.captured","order.paid"].includes(event.event)&&payment?.order_id&&payment?.id){
      const row=await db.collection("payments").findOne({order_id:payment.order_id});
      if(row)await markPaid(db,payment.order_id,payment.id);
    }
    return json({ok:true});
  }
  if(path==="/api/payments/order"&&method==="POST"){
    const auth=await currentUser(request,db,env.JWT_SECRET);if(auth.response)return auth.response;
    if(!env.RAZORPAY_KEY_ID||!env.RAZORPAY_KEY_SECRET)return json({error:"Online payment is not set up yet. Please contact the helpline."},400);
    let body;try{body=await request.json()}catch{return json({error:"Invalid JSON body."},400)}
    if(!body||typeof body.planId!=="string"||body.planId.length<1||body.planId.length>40)return json({error:"Invalid plan."},400);
    const site=await siteSettings(db),plan=cleanPlans(site.premiumPlans).find(p=>p.id===body.planId);
    if(!plan)return json({error:"This plan is not available."},400);
    const amount=Math.round(plan.price*100);
    if(!Number.isSafeInteger(amount)||amount<100)return json({error:"Invalid plan amount."},400);
    let order;try{
      order=await razorpay(env,"POST","/orders",{amount,currency:"INR",receipt:`ns_${Date.now().toString(36)}_${crypto.randomUUID().slice(0,8)}`,notes:{userId:String(auth.user.id),planId:plan.id}});
    }catch(error){console.error("[payments] order failed:",error?.message);return json({error:"Could not start the payment. Please try again."},502)}
    if(!order?.id)return json({error:"Payment provider returned an invalid order."},502);
    await db.collection("payments").insertOne({_id:crypto.randomUUID(),user_id:auth.user.id,plan_id:plan.id,plan_name:plan.name,days:plan.days,amount,currency:"INR",order_id:order.id,status:"created",created_at:new Date()});
    return json({keyId:env.RAZORPAY_KEY_ID,orderId:order.id,amount,currency:"INR",plan,
      name:`${site.brandName||""} ${site.brandHighlight||""}`.trim(),
      prefill:{name:auth.user.name,email:auth.user.email,contact:auth.user.phone||""}},201);
  }
  if(path==="/api/payments/status"&&method==="GET"){
    const auth=await currentUser(request,db,env.JWT_SECRET);if(auth.response)return auth.response;
    const orderId=url.searchParams.get("orderId")||"";
    if(!orderId||orderId.length>80)return json({error:"Invalid order ID."},400);
    const row=await db.collection("payments").findOne({order_id:orderId,user_id:auth.user.id});
    if(!row)return json({error:"Payment not found."},404);
    const raw=String(auth.user.id),n=/^\d+$/.test(raw)?Number(raw):null;
    const fresh=await db.collection("users").findOne(n===null?{_id:raw}:{$or:[{_id:n},{_id:raw},{id:n}]});
    return json({status:row.status,user:publicUser(fresh)});
  }
  if(path==="/api/payments/verify"&&method==="POST"){
    const auth=await currentUser(request,db,env.JWT_SECRET);if(auth.response)return auth.response;
    if(!env.RAZORPAY_KEY_ID||!env.RAZORPAY_KEY_SECRET)return json({error:"Online payment is not set up."},400);
    let body;try{body=await request.json()}catch{return json({error:"Invalid JSON body."},400)}
    const orderId=body?.razorpay_order_id,paymentId=body?.razorpay_payment_id,signature=body?.razorpay_signature;
    if(typeof orderId!=="string"||!orderId||orderId.length>80||typeof paymentId!=="string"||!paymentId||paymentId.length>80||typeof signature!=="string"||!signature||signature.length>200)
      return json({error:"Invalid payment verification data."},400);
    const row=await db.collection("payments").findOne({order_id:orderId});
    if(!row||String(row.user_id)!==String(auth.user.id))return json({error:"Payment not found."},404);
    if(!safeEqual(await hmac(env.RAZORPAY_KEY_SECRET,`${orderId}|${paymentId}`),signature))
      return json({error:"Payment could not be verified. If money was taken, contact the helpline."},400);
    await markPaid(db,orderId,paymentId);
    const raw=String(auth.user.id),n=/^\d+$/.test(raw)?Number(raw):null;
    const fresh=await db.collection("users").findOne(n===null?{_id:raw}:{$or:[{_id:n},{_id:raw},{id:n}]});
    return json({ok:true,user:publicUser(fresh)});
  }
  return null;
}
