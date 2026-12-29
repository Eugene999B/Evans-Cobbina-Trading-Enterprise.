"use strict";
// One-time, owner-requested bootstrap. Only the isolated Evans database can
// invoke this function, and only while the user table is completely empty.
const MARKER="evans_first_admin_v1";
async function provisionFirstAdmin(c,env=process.env){
 if(env.EVANS_RAILWAY_ONLY!=="true"||env.RAILWAY_PROJECT_ID!=="19f299f3-2987-4a59-9548-48b99e7a269d"||env.DB_NAME!=="evans_business")throw Error("Refusing first admin provisioning outside Evans.");
 const hash=String(env.EVANS_FIRST_ADMIN_PASSWORD_HASH||"");
 if(!hash)return;
 if(!/^\$2[aby]\$12\$[./A-Za-z0-9]{53}$/.test(hash))throw Error("First admin requires a bcrypt cost-12 password hash.");
 if(Number(env.SYSTEM_ADMIN_USER_ID||1)!==1||String(env.SYSTEM_ADMIN_USERNAME||"admin").toLowerCase()!=="admin")throw Error("Unexpected protected administrator identity.");
 const [[db]]=await c.query("SELECT DATABASE() AS name");
 if(db.name!=="evans_business")throw Error("Wrong database selected.");
 await c.beginTransaction();
 try{
  const [marker]=await c.query("SELECT filename FROM evans_bootstrap_progress WHERE filename=? FOR UPDATE",[MARKER]);
  if(marker.length){await c.commit();console.log("Evans first administrator already provisioned; no changes.");return;}
  const [existing]=await c.query("SELECT id,username FROM users LIMIT 1 FOR UPDATE");
  if(existing.length)throw Error("User table is not empty. First administrator bootstrap refused.");
  const [branches]=await c.query("SELECT id,code FROM branches WHERE is_active=1 ORDER BY (code='TAKYIKROM') DESC,id FOR UPDATE");
  if(branches.length!==2||!branches.some(b=>b.code==="TAKYIKROM")||!branches.some(b=>b.code==="BESEASE"))throw Error("Expected both Evans branches.");
  const [[trade]]=await c.query("SELECT id FROM business_units WHERE code='spare_parts' AND is_enabled=1");
  if(!trade)throw Error("Evans Trade & Stock is unavailable.");
  await c.query("INSERT INTO users (id,full_name,username,password_hash,role,default_branch_id,can_access_all_branches,is_active,must_change_password,password_changed_at,primary_workspace_code,category_assignment_status,category_assignment_reviewed_at) VALUES (1,'admin','admin',?,'admin',?,1,1,1,NULL,'*','system_admin',NOW())",[hash,branches[0].id]);
  for(const b of branches)await c.query("INSERT INTO user_branch_access (user_id,branch_id,access_role,is_primary,can_access) VALUES (1,?,'admin',?,1)",[b.id,b.id===branches[0].id?1:0]);
  await c.query("INSERT INTO user_business_access (user_id,business_unit_id,access_role,can_access,is_default) VALUES (1,?,'admin',1,1)",[trade.id]);
  await c.query("INSERT INTO activity_log (branch_id,user_id,action,details,workspace_code,entity_type,entity_id,outcome,severity) VALUES (?,1,'EVANS_FIRST_ADMIN_PROVISIONED','First administrator created; temporary password change required.','spare_parts','user','1','success','high')",[branches[0].id]);
  await c.query("INSERT INTO evans_bootstrap_progress (filename) VALUES (?)",[MARKER]);
  const [[verified]]=await c.query("SELECT id,username,role,is_active,must_change_password,can_access_all_branches FROM users WHERE id=1");
  if(verified.username!=="admin"||verified.role!=="admin"||Number(verified.is_active)!==1||Number(verified.must_change_password)!==1||Number(verified.can_access_all_branches)!==1)throw Error("First admin verification failed.");
  await c.commit();
  console.log("Evans first administrator provisioned: admin, both branches, mandatory password change.");
 }catch(e){await c.rollback();throw e;}
}
module.exports={provisionFirstAdmin};
