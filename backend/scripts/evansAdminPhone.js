"use strict";
const {normalizedPhoneForStorage}=require("../services/loginIdentityService");
const marker="evans_owner_phone_alias_20261231_v1";
async function attachAdminPhone(c,env=process.env){
 if(!env.EVANS_ADMIN_LOGIN_PHONE)return;
 if(env.EVANS_RAILWAY_ONLY!=="true"||env.RAILWAY_PROJECT_ID!=="19f299f3-2987-4a59-9548-48b99e7a269d"||env.DB_NAME!=="evans_business")throw Error("Admin phone assignment refused outside Evans.");
 const phone=normalizedPhoneForStorage(env.EVANS_ADMIN_LOGIN_PHONE);
 if(!phone)throw Error("Invalid configured administrator phone.");
 await c.beginTransaction();
 try{
  const [[done]]=await c.query("SELECT filename FROM evans_bootstrap_progress WHERE filename=? FOR UPDATE",[marker]);
  if(done){await c.commit();return;}
  const [[admin]]=await c.query("SELECT id,username,role,is_active,default_branch_id FROM users WHERE id=1 AND username='admin' FOR UPDATE");
  if(!admin||admin.role!=="admin"||!Number(admin.is_active))throw Error("Protected Evans administrator not found.");
  const [users]=await c.query("SELECT id,phone,login_phone_normalized FROM users WHERE id<>1 FOR UPDATE");
  if(users.some(u=>normalizedPhoneForStorage(u.login_phone_normalized||u.phone)===phone||normalizedPhoneForStorage(u.phone)===phone))throw Error("Configured phone is already assigned to a different account.");
  await c.query("UPDATE users SET phone=?,login_phone_normalized=? WHERE id=1 AND username='admin'",[String(env.EVANS_ADMIN_LOGIN_PHONE).trim(),phone]);
  await c.query("INSERT INTO activity_log (branch_id,user_id,action,details,workspace_code,entity_type,entity_id,outcome,severity) VALUES (?,1,'ADMIN_LOGIN_PHONE_LINKED','Owner-requested phone sign-in linked to existing administrator via one-time deployment configuration; password and permissions unchanged.','spare_parts','user','1','success','high')",[admin.default_branch_id]);
  await c.query("INSERT INTO evans_bootstrap_progress(filename) VALUES (?)",[marker]);
  const [[check]]=await c.query("SELECT login_phone_normalized FROM users WHERE id=1");
  if(check.login_phone_normalized!==phone)throw Error("Administrator phone read-back failed.");
  await c.commit();console.log("Evans protected administrator phone login successfully linked; existing credentials unchanged.");
 }catch(e){await c.rollback();throw e;}
}
module.exports={attachAdminPhone};
