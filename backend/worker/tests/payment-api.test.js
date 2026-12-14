import test from "node:test";
import assert from "node:assert/strict";
import { handlePaymentApi } from "../src/payment-api.js";
import { signToken } from "../src/auth.js";

const secret="worker-payment-test-secret-at-least-32-characters";
function fakeDb(data={}) {
  return {collection(name) {
    const rows=data[name]||[];
    return {
      async findOne(filter={}) { return rows.find(row=>Object.entries(filter).every(([k,v])=>k==="$or"?v.some(part=>Object.entries(part).every(([pk,pv])=>row[pk]===pv)):row[k]===v))||null; },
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
  const user={_id:7,id:7,email:"student@example.com",role:"user",name:"Student"};
  const token=await signToken(user,secret);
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
