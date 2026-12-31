"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {isDirectManagement,directActor}=require("../services/evansDirectOperation");
const {lockDirectSaleCorrection}=require("../services/saleCorrectionApprovalTransaction");
const {canReviewBlindCount}=require("../services/sparePartsBlindCountReviewPolicy");
const env={EVANS_RAILWAY_ONLY:"true"};
const req=(role,overrides={})=>({user:{id:7,role,branch_id:3,username:"operator"},...overrides});
test("only signed-in Evans global management can bypass independent approval; delegated and forged body roles cannot",()=>{
 for(const role of ["admin","manager"])assert.equal(isDirectManagement(req(role),env),true);
 for(const role of ["staff","cashier","auditor","accountant"])assert.equal(isDirectManagement(req(role,{body:{role:"admin",approvalExecution:{}}}),env),false);
 assert.equal(isDirectManagement(req("staff",{user:{id:7,role:"staff",workspace_role:"admin",branch_id:3}}),env),false);
 assert.equal(isDirectManagement(req("admin",{approvalExecution:{request_id:4}}),env),false);
 assert.equal(isDirectManagement(req("manager",{storeClaim:{request:{}}}),env),false);
 assert.equal(isDirectManagement(req("admin"),{}),false);
});
test("direct authority checks current locked staff account, branch and role without another password",async()=>{
 const previous=process.env.EVANS_RAILWAY_ONLY;process.env.EVANS_RAILWAY_ONLY="true";
 try{
  for(const role of ["admin","manager"]){
   const account={id:7,role,username:"operator",full_name:"Operator",is_active:1,is_login_locked:0,default_branch_id:3};
   const db={query:async(sql,args)=>{if(sql.includes("user_branch_access")){assert.deepEqual(args,[7,3]);return [[]];}assert.match(sql,/WHERE id=\? FOR UPDATE/);assert.deepEqual(args,[7]);return [[account]];}};
   assert.deepEqual((await directActor(db,req(role),3)).approver,{id:7,full_name:"Operator",username:"operator",role});
   assert.ok((await directActor(db,req(role),4)).error);
   account.is_login_locked=1;assert.ok((await directActor(db,req(role),3)).error);account.is_login_locked=0;
   account.is_active=0;assert.ok((await directActor(db,req(role),3)).error);account.is_active=1;
   assert.ok((await directActor({query:async sql=>sql.includes("user_branch_access")?[[{can_access:0}]]:[[account]]},req(role),3)).error);
   account.role="staff";assert.ok((await directActor(db,req(role),3)).error);
  }
 }finally{if(previous===undefined)delete process.env.EVANS_RAILWAY_ONLY;else process.env.EVANS_RAILWAY_ONLY=previous;}
});
test("direct correction locks pending requests, cannot race executing requests, and does not bypass lower-level review",async()=>{
 const previous=process.env.EVANS_RAILWAY_ONLY;process.env.EVANS_RAILWAY_ONLY="true";
 try{const r=req("manager");
  const db={query:async(sql,params)=>{assert.match(sql,/branch_id=\? AND entity_id=\?/);assert.match(sql,/FOR UPDATE/);assert.deepEqual(params,[3,21]);return [[{id:2,execution_status:"pending"}]];}};
  await lockDirectSaleCorrection(db,r,21,3);assert.deepEqual(r.directStaleCorrections,[2]);
  await assert.rejects(lockDirectSaleCorrection({query:async()=>[[{id:3,execution_status:"executing"}]]},r,21,3),{statusCode:409});
  await lockDirectSaleCorrection({query:async()=>assert.fail("staff direct bypass")},req("staff"),21,3);
  assert.equal(canReviewBlindCount({status:"submitted",created_by:7,submitted_by:7},"admin",7),true);
  assert.equal(canReviewBlindCount({status:"submitted",created_by:7,submitted_by:7},"staff",7),false);
 }finally{if(previous===undefined)delete process.env.EVANS_RAILWAY_ONLY;else process.env.EVANS_RAILWAY_ONLY=previous;}
});
test("management UI no longer requests independent passwords and destructive operations retain evidence",()=>{
 const fs=require("node:fs"),read=p=>fs.readFileSync(require("node:path").join(__dirname,"../..",p),"utf8");
 const sales=read("frontend/src/pages/SalesHistoryPage.jsx"),expenses=read("frontend/src/components/ExpenseVoidApprovalPanel.jsx"),products=read("backend/routes/productRoutes.js"),transfer=read("backend/routes/stockTransferRoutes.js");
 assert.doesNotMatch(sales,/Independent approver password/);assert.doesNotMatch(expenses,/Independent approver password/);
 assert.match(sales,/\["admin","manager"\].includes\(role\)/);
 assert.match(products,/operation_mode:"direct_management".*before:current,after:/);
 assert.match(products,/UPDATE products SET is_active=0 WHERE id=\? AND branch_id=\?/);
 assert.match(transfer,/STOCK_TRANSFER_DIRECT_AUTHORIZED/);
 assert.match(transfer,/status='approved'.*approved_by=\?/);
});
