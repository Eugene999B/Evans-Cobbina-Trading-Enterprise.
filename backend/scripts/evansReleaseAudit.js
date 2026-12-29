"use strict";
// Opt-in smoke checks in the isolated Evans production deployment.
// A throwaway branch-scoped administrator has a random secret held only in
// memory. Its sessions and access are revoked in finally; real staff, stock,
// financial records and credentials are never edited by the audit.
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const ORIGIN = "https://evans-frontend-production.up.railway.app";
const MARKER = "evans_release_audit_20261229_v4";
async function runEvansReleaseAudit(c,env=process.env) {
  if(env.EVANS_RELEASE_AUDIT!==MARKER)return;
  if(env.EVANS_RAILWAY_ONLY!=="true"||env.RAILWAY_PROJECT_ID!=="19f299f3-2987-4a59-9548-48b99e7a269d"||env.DB_NAME!=="evans_business")throw Error("Release audit refused outside Evans.");
  const [[db]]=await c.query("SELECT DATABASE() AS name");
  if(db.name!=="evans_business")throw Error("Incorrect audit database.");
  const [[done]]=await c.query("SELECT COUNT(*) AS n FROM evans_bootstrap_progress WHERE filename=?",[MARKER]);
  if(done.n)return;
  const [[admin]]=await c.query("SELECT id,is_active,must_change_password,password_changed_at FROM users WHERE id=1 AND username='admin'");
  if(!admin||Number(admin.is_active)!==1)throw Error("Original admin is missing or inactive.");
  console.log("EVANS AUDIT original administrator active; temporary password pending="+Boolean(admin.must_change_password)+"; password-change recorded="+Boolean(admin.password_changed_at));
  const [branches]=await c.query("SELECT id,name,code FROM branches WHERE is_active=1 ORDER BY id");
  if(branches.length!==2||!branches.some(b=>b.name==="Takyikrom")||!branches.some(b=>b.name==="Besease"))throw Error("Unexpected branch directory.");
  const [[trade]]=await c.query("SELECT id FROM business_units WHERE code='spare_parts' AND is_enabled=1");
  if(!trade)throw Error("Trade workspace not available.");
  const [[prior]]=await c.query("SELECT id,username FROM users WHERE id=2 AND full_name='Release audit (temporary)' AND username LIKE 'evans-release-audit-%' AND is_active=0 AND phone IS NULL");
  const username=prior?.username||"evans-release-audit-"+crypto.randomBytes(10).toString("hex");
  const temporary="Ev!1-"+crypto.randomBytes(24).toString("base64url");
  const replacement="Ev!2-"+crypto.randomBytes(24).toString("base64url");
  const hash=await bcrypt.hash(temporary,12);
  let userId;
  let failures=0;
  async function request(path,{token,body,method=body?"POST":"GET",expected=200,code,label=path}={}){
    try{
      const response=await fetch(ORIGIN+path,{method,redirect:"manual",headers:{origin:ORIGIN,accept:"application/json",...(token?{authorization:"Bearer "+token}:{}),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
      let data={};try{data=await response.json()}catch{}
      const ok=response.status===expected&&(!code||data.code===code);
      console.log("EVANS AUDIT "+label+" HTTP "+response.status+" "+(ok?"PASS":"FAIL")+(ok?"":" code="+String(data.code||"none").slice(0,80)));
      if(!ok){failures++;return null;}
      return data;
    }catch(error){console.log("EVANS AUDIT "+label+" FAIL "+(error.code||error.name));failures++;return null;}
  }
  const login=(branch,password,label)=>request("/api/auth/login",{body:{identifier:username,username,password,workspace_code:"spare_parts",branch_id:branch.id},label});
  const assertState=(condition,label)=>{console.log("EVANS AUDIT "+label+" "+(condition?"PASS":"FAIL"));if(!condition)failures++;return Boolean(condition);};
  try {
    if(prior){
      const [updated]=await c.query("UPDATE users SET password_hash=?,is_active=1,must_change_password=1,token_version=token_version+1,failed_login_attempts=0,locked_until=NULL WHERE id=? AND username=? AND is_active=0",[hash,prior.id,username]);
      if(updated.affectedRows!==1)throw Error("Prior audit account no longer inactive.");
      userId=prior.id;
    } else {
    const [insert]=await c.query("INSERT INTO users (full_name,username,password_hash,role,default_branch_id,can_access_all_branches,is_active,must_change_password,primary_workspace_code,category_assignment_status,category_assignment_reviewed_at) VALUES (?,?,?,'admin',?,1,1,1,'spare_parts','assigned',NOW())",["Release audit (temporary)",username,hash,branches[0].id]);
    userId=insert.insertId;
    }
    for(const b of branches)await c.query("INSERT INTO user_branch_access(user_id,branch_id,access_role,is_primary,can_access) VALUES (?,?,'admin',?,1) ON DUPLICATE KEY UPDATE can_access=1",[userId,b.id,b.id===branches[0].id?1:0]);
    await c.query("INSERT INTO user_business_access(user_id,business_unit_id,access_role,can_access,is_default) VALUES (?,?,'admin',1,1) ON DUPLICATE KEY UPDATE can_access=1",[userId,trade.id]);
    const first=await login(branches[0],temporary,"temporary sign-in");
    if(!assertState(first?.token&&first?.user?.must_change_password===true,"first-login password requirement"))return;
    await request("/api/products",{token:first.token,expected:403,code:"PASSWORD_CHANGE_REQUIRED",label:"temporary session denied inventory"});
    await request("/api/auth/me",{token:first.token,label:"temporary account profile"});
    const change=await request("/api/auth/change-password",{token:first.token,body:{current_password:temporary,new_password:replacement,confirm_password:replacement},label:"actual password rotation"});
    if(!assertState(change?.user?.must_change_password===false,"rotation clears mandatory password flag"))return;
    await request("/api/auth/me",{token:first.token,expected:401,label:"old bearer revoked"});
    for(const branch of branches){
      const signed=await login(branch,replacement,branch.name+" new-password login");
      if(!assertState(signed?.token&&signed?.user?.must_change_password===false&&Number(signed?.user?.branch_id)===Number(branch.id),branch.name+" selected branch profile"))continue;
      const routes=["/products","/products/low-stock","/sales","/purchases","/purchases/suppliers","/returns","/stock-transfers","/stock-transfers/branches","/spare-parts/stock-counts","/expenses","/reports/summary","/daily-closing/summary","/debts/summary","/audit-signoffs/latest","/settings","/sms/status","/sales/customers","/debt-customers/feature-controls","/settings/user-settings-access","/audit-unlock-requests/operational","/daily-closing","/debts","/sms/logs"];
      for(let i=0;i<routes.length;i+=4)await Promise.all(routes.slice(i,i+4).map(route=>request("/api"+route,{token:signed.token,label:branch.name+" "+route})));
      // This disposable administrator is not the protected owner and has no
      // delegated audit authority. The access restriction must stay intact.
      await request("/api/activity-log",{token:signed.token,expected:403,code:"DELEGATED_ADMIN_AUTHORITY_REQUIRED",label:branch.name+" restricted audit log denied"});
      const [[sentinel]]=await c.query("SELECT COUNT(*) AS n FROM products WHERE id=2147483647");
      if(assertState(Number(sentinel.n)===0,"nonexistent product sentinel verified")){
        await request("/api/products/2147483647",{token:signed.token,method:"DELETE",expected:403,code:"PRODUCT_DELETE_REQUIRES_SYSTEM_ADMIN_APPROVAL",label:branch.name+" direct removal blocked for non-owner"});
        await request("/api/audit-unlock-requests/operational/product-delete/2147483647",{token:signed.token,body:{reason:"Release audit: nonexistent product only"},expected:404,label:branch.name+" removal request checks product existence"});
      }
      await request("/api/mining",{token:signed.token,expected:404,label:branch.name+" mining blocked"});
      await request("/api/installments",{token:signed.token,expected:404,label:branch.name+" installments blocked"});
      await request("/api/auth/logout",{token:signed.token,body:{},label:branch.name+" logout"});
      await request("/api/auth/me",{token:signed.token,expected:401,label:branch.name+" logged-out token invalid"});
    }
  } finally {
    if(userId){
      await c.beginTransaction();
      try{
        await c.query("UPDATE users SET is_active=0,token_version=token_version+1,password_hash=? WHERE id=? AND username=?",[await bcrypt.hash(crypto.randomBytes(48).toString("hex"),12),userId,username]);
        await c.query("UPDATE auth_sessions SET revoked_at=COALESCE(revoked_at,UTC_TIMESTAMP()),revocation_reason=COALESCE(revocation_reason,'release_audit_complete') WHERE user_id=?",[userId]);
        await c.query("UPDATE user_branch_access SET can_access=0 WHERE user_id=?",[userId]);
        await c.query("UPDATE user_business_access SET can_access=0 WHERE user_id=?",[userId]);
        await c.commit();
        console.log("EVANS AUDIT temporary account disabled, credentials and sessions revoked.");
      }catch(error){await c.rollback();throw error;}
    }
    await c.query("INSERT INTO evans_bootstrap_progress(filename) VALUES (?)",[MARKER]);
    console.log("EVANS AUDIT complete; failed checks="+failures+"; no sales, inventory or financial records created.");
  }
}
module.exports={runEvansReleaseAudit};
