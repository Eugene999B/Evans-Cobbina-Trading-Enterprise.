"use strict";
const assert=require("node:assert/strict");
const test=require("node:test");
const {provisionFirstAdmin}=require("../scripts/evansFirstAdmin");
const {passwordChangeOnlyRoute}=require("../middleware/authMiddleware");
const {pool}=require("../config/db");
const env={EVANS_RAILWAY_ONLY:"true",RAILWAY_PROJECT_ID:"19f299f3-2987-4a59-9548-48b99e7a269d",DB_NAME:"evans_business",EVANS_FIRST_ADMIN_PASSWORD_HASH:"$2b$12$"+"a".repeat(53),SYSTEM_ADMIN_USER_ID:"1",SYSTEM_ADMIN_USERNAME:"admin"};
function mock({exists=false,marker=false}={}){
 const calls=[];return {calls,async beginTransaction(){calls.push("begin")},async commit(){calls.push("commit")},async rollback(){calls.push("rollback")},async query(sql,params){calls.push({sql,params});
 if(sql.includes("SELECT DATABASE"))return [[{name:"evans_business"}]];
 if(sql.includes("SELECT filename"))return [marker?[{filename:"evans_first_admin_v1"}]:[]];
 if(sql.includes("SELECT id,username FROM users"))return [exists?[{id:5,username:"existing"}]:[]];
 if(sql.includes("SELECT id,code FROM branches"))return [[{id:10,code:"TAKYIKROM"},{id:11,code:"BESEASE"}]];
 if(sql.includes("SELECT id FROM business_units"))return [[{id:3}]];
 if(sql.includes("SELECT id,username,role"))return [[{id:1,username:"admin",role:"admin",is_active:1,must_change_password:1,can_access_all_branches:1}]];
 return [{affectedRows:1}];
 }};
}
test("first account bootstrap creates admin exactly once with both branches and no plaintext",async()=>{
 const c=mock();await provisionFirstAdmin(c,env);
 assert.equal(c.calls.filter(x=>x.sql?.startsWith("INSERT INTO users")).length,1);
 assert.equal(c.calls.filter(x=>x.sql?.startsWith("INSERT INTO user_branch_access")).length,2);
 assert.equal(c.calls.at(-1),"commit");
 const repeated=mock({marker:true});await provisionFirstAdmin(repeated,env);assert.equal(repeated.calls.filter(x=>x.sql?.startsWith("INSERT INTO")).length,0);
 const populated=mock({exists:true});await assert.rejects(provisionFirstAdmin(populated,env),/not empty/);assert.equal(populated.calls.at(-1),"rollback");
 await assert.rejects(provisionFirstAdmin(mock(),{...env,DB_NAME:"chalin03"}),/outside Evans/);
});
test("temporary-password session cannot bypass route guard",()=>{
 for(const [method,originalUrl] of [["GET","/api/auth/me"],["POST","/api/auth/change-password"],["POST","/api/auth/logout"]])assert.equal(passwordChangeOnlyRoute({method,originalUrl}),true);
 for(const [method,originalUrl] of [["GET","/api/products"],["GET","/api/auth/change-password"],["POST","/api/auth/me"],["GET","/api/auth/me/passwordless"],["POST","/api/auth/passkeys/register"],["GET","/api/exports/products"]])assert.equal(passwordChangeOnlyRoute({method,originalUrl}),false);
});
test.after(()=>pool.end());
