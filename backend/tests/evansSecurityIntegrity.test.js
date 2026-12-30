"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),bcrypt=require("bcryptjs");
const {allowed}=require("../middleware/evansTradeBoundary");
const {pilotEnabled,enforced}=require("../services/staffPasswordlessCrypto");
const {verifyStaffProtectedAction}=require("../services/staffProtectedActionService");
const {parseProfile}=require("../services/evansStaffProfile");
const F=require("../services/evansFinance");
const {staffDocument}=require("../services/evansStaffDocuments"),QRCode=require("qrcode");
test("Evans blocks all old sign-in endpoints even when inherited flags are enabled",()=>{
 const env={EVANS_RAILWAY_ONLY:"true",STAFF_PASSWORDLESS_PILOT:"true",STAFF_PASSWORDLESS_ENFORCED:"true"};
 assert.equal(pilotEnabled(env),false);assert.equal(enforced(env),false);
 for(const route of ["/auth/passkeys/register/options","/auth/passkey","/auth/passwordless/mode","/auth/passwordless/administrator/revoke-authenticator","/AUTH/GOOGLE","/release2-final/owner/recover","/release2-final/workers"])assert.equal(allowed(route),false,route);
 for(const route of ["/auth/login","/auth/account-security","/auth/account-security/sessions/revoke","/release2-final/security/unlock","/users/12/reset-password"])assert.equal(allowed(route),true,route);
});
test("protected operations require the correct password, not a legacy code",async()=>{
 const password="Evans-Test#2026!",hash=await bcrypt.hash(password,4),db={query:async()=>[[{password_hash:hash,is_active:1,is_login_locked:0}]]};
 const opts={userId:99001,db,env:{EVANS_RAILWAY_ONLY:"true"},now:1000};
 assert.equal((await verifyStaffProtectedAction({...opts,code:"123456"})).ok,false);
 assert.equal((await verifyStaffProtectedAction({...opts,password:"wrong"})).ok,false);
 assert.equal((await verifyStaffProtectedAction({...opts,password})).ok,true);
 const locked={query:async()=>[[{password_hash:hash,is_active:1,is_login_locked:1}]]};
 assert.equal((await verifyStaffProtectedAction({...opts,password,db:locked})).ok,false);
});
test("password reconfirmation has a bounded failure budget",async()=>{
 const hash=await bcrypt.hash("ValidPassword!1",4),base={userId:99002,db:{query:async()=>[[{password_hash:hash,is_active:1,is_login_locked:0}]]},env:{EVANS_RAILWAY_ONLY:"true"},password:"wrong",now:1000};
 for(let i=0;i<6;i++)assert.equal((await verifyStaffProtectedAction(base)).status,403);
 assert.equal((await verifyStaffProtectedAction(base)).status,429);
 assert.equal((await verifyStaffProtectedAction({...base,password:"ValidPassword!1",now:901001})).ok,true);
});
test("staff compensation uses the identical cent rounding as payroll",()=>{
 assert.doesNotThrow(()=>parseProfile({payroll_enabled:1,monthly_salary:"0.01",ssnit_employee_pct:"49",ssnit_employer_pct:"0",recurring_deduction:"0.01",deduction_label:"Test"}));
 assert.throws(()=>parseProfile({payroll_enabled:1,monthly_salary:"0.01",ssnit_employee_pct:"50",ssnit_employer_pct:"0",recurring_deduction:"0.01",deduction_label:"Test"}),/exceed/);
 const v=F.payrollCalc({base_salary:"2500.55",employee_pct:"5.50",employer_pct:"13.00",bonus:"100.00",allowance:"15.00",recurring_deduction:"20.00",other_deduction:"10.00",other_label:"Test deduction",withholding:"50.00"});
 assert.deepEqual(v,{employee_pension:137.53,employer_pension:325.07,net_pay:2398.02});
});
test("ledger refuses one-sided, unbalanced and invalid journals",()=>{
 assert.throws(()=>F.entries([{account_code:"1000",debit:"10.00"},{account_code:"4000",credit:"9.99"}]),/equal/);
 assert.throws(()=>F.entries([{account_code:"1000",debit:"10.00",credit:1},{account_code:"4000",credit:9}]),/either/);
 assert.equal(F.entries([{account_code:"1000",debit:"10.00"},{account_code:"4000",credit:"10.00"}]).length,2);
});
test("staff credentials render exactly two CR80 PDF pages with long names",async()=>{
 const qr=await QRCode.toBuffer("https://evans-frontend-production.up.railway.app/verify/abcdefghijabcdefghijabcdefghijab",{width:300,margin:4});
 const pdf=await staffDocument({full_name:"Super Long Employee Example Name for Layout Testing",staff_id:"EVS-000009",role:"accountant",branch_name:"Besease",job_title:"Senior accounts and inventory management employee"},"card",qr);
 const source=pdf.toString("latin1");assert.equal((source.match(/\/Type \/Page\b/g)||[]).length,2);assert.match(source,/MediaBox \[0 0 243 153\]/);
});
test("Evans staff card uses concise company identification and retains scan verification",()=>{
 const source=require("node:fs").readFileSync(require.resolve("../services/evansStaffDocuments"),"utf8");
 assert.doesNotMatch(source,/not a government ID|for company use only|before relying on it/i);
 assert.match(source,/SCAN TO VERIFY/);
 assert.match(source,/DATE ISSUED/);
});
