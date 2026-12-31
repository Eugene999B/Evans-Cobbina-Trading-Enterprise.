"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const {validateEvansBranchSession,hasBranchAccess,isEvansBranch}=require("../security/evansBranchSession");
const {allowed}=require("../middleware/evansTradeBoundary");
const ctx=branch_id=>({branch_id,workspace_code:"spare_parts"});
test("both Evans sessions remain in their own branch even with manipulated client headers",()=>{
 for(const id of [1,2]){
  assert.equal(validateEvansBranchSession(ctx(id),ctx(id),{"x-evans-branch-id":String(id)}).branchId,id);
  for(const key of ["x-evans-branch-id","x-chalin03-branch-id","x-branch-id"]){
   assert.equal(validateEvansBranchSession(ctx(id),ctx(id),{[key]:String(3-id)}).status,409);
   assert.equal(validateEvansBranchSession(ctx(id),ctx(id),{[key]:"invalid"}).status,409);
  }
  assert.equal(validateEvansBranchSession(ctx(id),ctx(3-id)).status,401);
  assert.equal(validateEvansBranchSession(ctx(id),{branch_id:id,workspace_code:"mining"}).status,401);
 }
 assert.equal(validateEvansBranchSession(ctx(1),ctx(null)).status,401);
});
test("explicitly denied branches do not inherit access from a default branch",()=>{
 const u={default_branch_id:1,can_access_all_branches:0};
 assert.equal(hasBranchAccess(u,1,0),false);
 assert.equal(hasBranchAccess(u,1,undefined),true);
 assert.equal(hasBranchAccess(u,2,undefined),false);
 assert.equal(hasBranchAccess(u,2,1),true);
 assert.equal(hasBranchAccess({...u,can_access_all_branches:1},2,undefined),true);
});
test("only the two active Evans branch identities are admissible",()=>{
 for(const code of ["TAKYIKROM","BESEASE"])assert.equal(isEvansBranch({code,is_active:1}),true);
 assert.equal(isEvansBranch({code:"BESEASE",is_active:0}),false);
 assert.equal(isEvansBranch({code:"OTHER",is_active:1}),false);
});
test("reject inherited owner, installment and finance routes",()=>{
 for(const path of ["/owner-debt/sites","/settings/ownership-reconciliation","/settings/staff-sales-research","/group-configuration/executive-intelligence","/team-sms/finance/status","/installments","/mining-control"])assert.equal(allowed(path),false,path);
 for(const path of ["/products","/sales","/settings/sms-notifications","/team-sms/spare-parts/status","/stock-transfers","/evans-finance","/evans-payroll"])assert.equal(allowed(path),true,path);
});
test("configured Chalin03 origin cannot override Evans browser trust",()=>{
 const before={flag:process.env.EVANS_RAILWAY_ONLY,url:process.env.FRONTEND_URL,node:process.env.NODE_ENV};
 try{process.env.EVANS_RAILWAY_ONLY="true";process.env.FRONTEND_URL="https://staff.chalin03.com";process.env.NODE_ENV="production";
 const f=require("../middleware/securityMiddleware");assert.equal(f.getTrustedFrontendOrigins().has(process.env.FRONTEND_URL),false);
 assert.equal(f.getTrustedFrontendOrigins().has("https://evanscobbinatradingenterprise.com"),true);
 }finally{for(const [key,val] of [["EVANS_RAILWAY_ONLY",before.flag],["FRONTEND_URL",before.url],["NODE_ENV",before.node]]){if(val===undefined)delete process.env[key];else process.env[key]=val;}}
});

test("transfer approval and dispatch are source-only; receiving is destination-only",()=>{
 const {transferStageAllowed}=require("../security/evansBranchSession");
 for(const t of [{from_branch_id:1,to_branch_id:2},{from_branch_id:2,to_branch_id:1}]){
  for(const stage of ["approve","reject","dispatch"]){
   assert.equal(transferStageAllowed(t.from_branch_id,t,stage),true);
   assert.equal(transferStageAllowed(t.to_branch_id,t,stage),false);
  }
  assert.equal(transferStageAllowed(t.to_branch_id,t,"receive"),true);
  assert.equal(transferStageAllowed(t.from_branch_id,t,"receive"),false);
 }
});
