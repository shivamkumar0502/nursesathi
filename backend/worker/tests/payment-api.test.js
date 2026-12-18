import test from "node:test";
import assert from "node:assert/strict";
import { handlePaymentApi } from "../src/payment-api.js";
import { signToken } from "../src/auth.js";

const secret="worker-payment-test-secret-at-least-32-characters";
function fakeDb(data={}) {
  return {collection(name) {
    const rows=data[name]||[];
    const matches=(row,filter)=>Object.entries(filter).every(([k,v])=>{
      if(k==="$or")return v.some(part=>matches(row,part));
      if(v&&typeof v==="object"&&!Array.isArray(v)&&Object.hasOwn(v,"$ne"))return Array.isArray(row[k])?!row[k].includes(v.$ne):row[k]!==v.$ne;
      return row[k]===v;
    });
    const evaluate=(value,row)=>{
      if(typeof value==="string"&&value.startsWith("$"))return row[value.slice(1)];
      if(Array.isArray(value))return value.map(item=>evaluate(item,row));
      if(value&&typeof value==="object"){
        if(Object.hasOwn(value,"$ifNull")){const first=evaluate(value.$ifNull[0],row);return first??evaluate(value.$ifNull[1],row);}
        if(Object.hasOwn(value,"$max"))return Math.max(...value.$max.map(item=>Number(evaluate(item,row))||0));
        if(Object.hasOwn(value,"$add"))return value.$add.reduce((sum,item)=>sum+Number(evaluate(item,row)),0);
        if(Object.hasOwn(value,"$setUnion"))return [...new Set(value.$setUnion.flatMap(item=>{const result=evaluate(item,row);return Array.isArray(result)?result:[result];}))];
      }
      return value;
    };
    return {
      async findOne(filter={}) { return rows.find(row=>matches(row,filter))||null; },
      async insertOne(row) { rows.push(row); return {insertedId:row._id}; },
      async updateOne(filter,update) {
        const row=rows.find(item=>matches(item,filter));
        if(!row)return {matchedCount:0,modifiedCount:0};
        if(Array.isArray(update)){
          for(const stage of update){
            if(stage.$set)for(const [key,value] of Object.entries(stage.$set))row[key]=evaluate(value,row);
          }
        }else Object.assign(row,update.$set||{});
        return {matchedCount:1,modifiedCount:1};
      },
    };
  }};
}
test("payment plans are public and disable checkout without Razorpay credentials",async()=>{
  const db=fakeDb({settings:[{key:"site",value:{premiumPlans:[{id:"3m",name:"3 Months",days:90,price:299},{id:"bad",name:"Bad",days:0,price:0}]}}]});
  const response=await handlePaymentApi(new Request("https://worker.test/api/payments/plans"),db,{});
  const result=await response.json();
  assert.equal(response.status,200);
  assert.equal(result.enabled,false);
  assert.equal(result.keyId,"");
  assert.equal(result.plans.length,1);
  assert.equal(result.plans[0].id,"3m");
});
test("payment order requires authentication",async()=>{
  const response=await handlePaymentApi(new Request("https://worker.test/api/payments/order",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({planId:"3m"})}),fakeDb(),{JWT_SECRET:secret});
  assert.equal(response.status,401);
  assert.equal((await response.json()).error,"Please log in to continue.");
});
test("payment order does not call Razorpay when credentials are missing",async()=>{
  const user={_id:7,id:7,email:"student@example.com",role:"user",name:"Student",activeSessionId:"payment-session"};
  const token=await signToken(user,secret,"payment-session");
  const db=fakeDb({users:[user],settings:[{key:"site",value:{premiumPlans:[{id:"3m",name:"3 Months",days:90,price:299}]}}]});
  const response=await handlePaymentApi(new Request("https://worker.test/api/payments/order",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({planId:"3m"})}),db,{JWT_SECRET:secret});
  assert.equal(response.status,400);
  assert.match((await response.json()).error,/not set up/i);
});
test("Razorpay webhook rejects invalid signatures",async()=>{
  const response=await handlePaymentApi(new Request("https://worker.test/api/payments/webhook",{method:"POST",headers:{"Content-Type":"application/json","x-razorpay-signature":"bad"},body:JSON.stringify({event:"payment.captured"})}),fakeDb(),{RAZORPAY_WEBHOOK_SECRET:"webhook-secret"});
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,"Bad signature.");
});


test("creates a Razorpay order and persists the selected plan for the authenticated owner",async()=>{
  const user={_id:7,id:7,email:"student@example.com",name:"Student",phone:"9999999999",role:"user",activeSessionId:"payment-session"};
  const token=await signToken(user,secret,"payment-session");
  const data={users:[user],settings:[{key:"site",value:{brandName:"Nurse",brandHighlight:"Sathi",premiumPlans:[{id:"3m",name:"3 Months",days:90,price:299}]}}],payments:[]};
  const db=fakeDb(data);
  const oldFetch=globalThis.fetch;
  globalThis.fetch=async(url,init)=>new Response(JSON.stringify({id:"order_test_123",amount:29900,currency:"INR"}),{status:200,headers:{"content-type":"application/json"}});
  try{
    const response=await handlePaymentApi(new Request("https://worker.test/api/payments/order",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({planId:"3m"})}),db,{JWT_SECRET:secret,RAZORPAY_KEY_ID:"rzp_test_key",RAZORPAY_KEY_SECRET:"razorpay-secret"});
    const body=await response.json();
    assert.equal(response.status,201);
    assert.equal(body.orderId,"order_test_123");
    assert.equal(body.amount,29900);
    assert.equal(data.payments.length,1);
    assert.equal(data.payments[0].user_id,7);
    assert.equal(data.payments[0].status,"created");
  }finally{globalThis.fetch=oldFetch;}
});

test("rejects payment verification for an order owned by another account",async()=>{
  const user={_id:8,id:8,email:"student@example.com",role:"user",activeSessionId:"payment-session"};
  const token=await signToken(user,secret,"payment-session");
  const db=fakeDb({users:[user],payments:[{_id:"p1",user_id:7,order_id:"order_1",status:"created"}]});
  const response=await handlePaymentApi(new Request("https://worker.test/api/payments/verify",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({razorpay_order_id:"order_1",razorpay_payment_id:"pay_1",razorpay_signature:"fake"})}),db,{JWT_SECRET:secret,RAZORPAY_KEY_ID:"key",RAZORPAY_KEY_SECRET:"secret"},null);
  assert.equal(response.status,404);
  assert.equal((await response.json()).error,"Payment not found.");
});


async function signature(secret,value){
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,"0")).join("");
}
function transactionClient(){
  return {startSession(){return {async withTransaction(fn){return fn();},async endSession(){}};}};
}
test("verified payment grants Premium once and is safe to retry",async()=>{
  const user={_id:7,id:7,email:"student@example.com",name:"Student",role:"user",premium_until:0,activeSessionId:"payment-session"};
  const payment={_id:"p1",user_id:7,plan_id:"3m",plan_name:"3 Months",days:90,amount:29900,order_id:"order_paid_1",status:"created"};
  const data={users:[user],payments:[payment]};
  const db=fakeDb(data),token=await signToken(user,secret,"payment-session"),keySecret="razorpay-live-secret";
  const body={razorpay_order_id:payment.order_id,razorpay_payment_id:"pay_123"};
  body.razorpay_signature=await signature(keySecret,body.razorpay_order_id+"|"+body.razorpay_payment_id);
  const request=()=>new Request("https://worker.test/api/payments/verify",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)});
  const env={JWT_SECRET:secret,RAZORPAY_KEY_ID:"key",RAZORPAY_KEY_SECRET:keySecret};
  const first=await handlePaymentApi(request(),db,env,transactionClient());
  assert.equal(first.status,200);
  assert.equal((await first.json()).ok,true);
  const granted=user.premium_until;
  assert.ok(granted>Date.now()+89*864e5);
  assert.equal(payment.status,"paid");
  const second=await handlePaymentApi(request(),db,env,transactionClient());
  assert.equal(second.status,200);
  assert.equal(user.premium_until,granted,"duplicate verification must not extend Premium again");
});
