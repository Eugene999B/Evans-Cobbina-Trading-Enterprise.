"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const express=require("express");
const {pool}=require("../config/db");
const search=require("../routes/evansRecordSearchRoutes");
const {specs,queryFor,find,escapeLike}=search.__private;
const {allowed}=require("../middleware/evansTradeBoundary");
const actor={id:42,role:"staff",branch_id:2,effective_permissions:["spare_parts.sell"]};
test("all record search specifications are bounded, parameterised and selected-branch scoped",()=>{
 assert.equal(Object.keys(specs).length,17);assert.ok(allowed("/record-search"));assert.ok(allowed("/record-search/product/2"));
 const hostile="O'Reilly_%!";assert.equal(escapeLike(hostile),"%O'Reilly!_!%!!%");
 for(const kind of Object.keys(specs)){
  const q=queryFor(kind,{...actor,role:"admin"},2,{q:hostile,limit:8});
  assert.equal(q.params[0],2,kind);assert.equal(q.params.at(-1),8,kind);assert.ok(!q.sql.includes(hostile),kind);
  assert.equal((q.sql.match(/\?/g)||[]).length,q.params.length,kind);
  assert.match(q.sql,/LIMIT \?/);
  const exact=queryFor(kind,actor,2,{id:"19",limit:1});
  assert.deepEqual(exact.params.slice(-2),[19,1]);assert.equal(exact.params[0],2);
 }
 const count=queryFor("count",actor,2,{id:"10",limit:1});
 assert.deepEqual(count.params,[2,42,42,10,1]);assert.match(count.sql,/revoked_at IS NULL/);
 const trans=queryFor("transfer",actor,2,{id:"10",limit:1});assert.deepEqual(trans.params,[2,2,10,1]);
 assert.match(queryFor("expense", {...actor,role:"manager"},2,{id:"3",limit:1}).sql,/is_voided=0/);
 assert.doesNotMatch(queryFor("purchase",{...actor,role:"manager"},2,{q:"invoice",limit:8}).sql,/total_amount|amount_paid|p\.balance/);
 assert.match(queryFor("sms",{...actor,role:"manager"},2,{q:"phone",limit:8}).sql,/security_alert/);
});
test("staff cannot search restricted record categories or exact links; results return minimal detail",async()=>{
 const calls=[];const original=pool.query;
 pool.query=async(input,params)=>{const sql=input.sql||input;calls.push({sql,params});if(sql.includes("FROM products p"))return [[{record_id:9,title:"Hydraulic hose",subtitle:"Parts",field_0:"AB-9",field_1:"Hose"}]];return [[]];};
 const app=express();app.use((req,res,next)=>{if(req.headers["x-test-user"]==="staff")req.user={...actor};if(req.headers["x-test-user"]==="wrong")req.user={...actor,branch_id:null};next();});app.use("/search",search);
 const server=app.listen(0);
 try{
  const root="http://127.0.0.1:"+server.address().port+"/search",request=(url,who="staff")=>fetch(root+url,{headers:{"x-test-user":who}});
  assert.equal((await request("?q=hose","wrong")).status,403);assert.equal((await request("?q=hose","anonymous")).status,403);
  assert.equal((await request("?q=a")).status,400);assert.equal((await request("?q=hose&type=__proto__")).status,400);
  const searchRes=await request("?q=hose");assert.equal(searchRes.status,200);assert.equal(searchRes.headers.get("cache-control"),"private, no-store");
  const data=await searchRes.json();assert.equal(data.results[0].id,"9");assert.deepEqual(data.results[0].fields,[]);
  assert.deepEqual(data.categories.map(x=>x.kind),["product","customer","sale","debt","debtpayment"]);
  assert.ok(calls.every(x=>x.params[0]===2));
  const before=calls.length;
  assert.equal((await request("/expense/9")).status,404);assert.equal((await request("/staff/9")).status,404);assert.equal((await request("/transfer/9")).status,404);assert.equal((await request("/count/9")).status,404);assert.equal(calls.length,before);
  const detail=await (await request("/product/9")).json();assert.equal(detail.record.title,"Hydraulic hose");assert.equal(detail.record.fields[0].label,"Barcode");assert.equal(detail.record.fields[0].value,"AB-9");
  assert.deepEqual(calls.at(-1).params,[2,9,1]);
 }finally{server.close();pool.query=original;await pool.end();}
});
