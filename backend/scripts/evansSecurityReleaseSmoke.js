"use strict";
// One-off post-listen checks against the NEW running backend. Only the prior
// disabled release-audit account may be used, never real employees or records.
const bcrypt=require("bcryptjs"),crypto=require("node:crypto"),{pool}=require("../config/db");
const marker="evans_branch_isolation_20261231_v4";
async function runSecurityReleaseSmoke(port){
 if(process.env.EVANS_RAILWAY_ONLY!=="true"||process.env.RAILWAY_PROJECT_ID!=="19f299f3-2987-4a59-9548-48b99e7a269d"||process.env.DB_NAME!=="evans_business")return;
 await new Promise(resolve=>setTimeout(resolve,18000));
 // Verify the new browser origins through the existing live gateway before DNS cutover.
 for(const origin of ["https://evanscobbinatradingenterprise.com","https://www.evanscobbinatradingenterprise.com","https://invalid.evanscobbinatradingenterprise.com"]){
  try{const r=await fetch("https://evans-frontend-production.up.railway.app/api/auth/me",{headers:{origin},signal:AbortSignal.timeout(12000)});const allowed=!origin.includes("invalid.");const ok=allowed?r.status===401&&r.headers.get("access-control-allow-origin")===origin:r.status===403;console.log("EVANS DOMAIN SMOKE "+origin+" HTTP "+r.status+" "+(ok?"PASS":"FAIL"));}catch(e){console.log("EVANS DOMAIN SMOKE "+origin+" "+e.name+" FAIL");}
 }
 const c=await pool.getConnection();let account,armed=false,passes=0,failures=0;
 const verify=(ok,label)=>{console.log("EVANS SECURITY SMOKE "+label+" "+(ok?"PASS":"FAIL"));if(ok)passes++;else failures++;return ok};
 try{
 const [[db]]=await c.query("SELECT DATABASE() name");if(db.name!=="evans_business")return;
 const [[done]]=await c.query("SELECT COUNT(*) n FROM evans_bootstrap_progress WHERE filename=?",[marker]);if(done.n)return;
 const [[prior]]=await c.query("SELECT id,username,default_branch_id FROM users WHERE full_name='Release audit (temporary)' AND username LIKE 'evans-release-audit-%' AND is_active=0 AND phone IS NULL ORDER BY id LIMIT 1");if(!prior){console.log("EVANS SECURITY SMOKE skipped: no prior disabled audit account.");return;}account=prior;
 const [branches]=await c.query("SELECT id,name FROM branches WHERE is_active=1 ORDER BY id");const [[trade]]=await c.query("SELECT id FROM business_units WHERE code='spare_parts'");
 if(branches.length!==2||!trade||!branches.some(b=>b.name==="Takyikrom")||!branches.some(b=>b.name==="Besease"))throw Error("Audit branch selection unavailable");
 const secret="Ev!7-"+crypto.randomBytes(25).toString("base64url"),replacement="Ev!8-"+crypto.randomBytes(25).toString("base64url");
 await c.beginTransaction();const [locked]=await c.query("UPDATE users SET password_hash=?,is_active=1,must_change_password=1,token_version=token_version+1,failed_login_attempts=0,is_login_locked=0,locked_until=NULL WHERE id=? AND is_active=0 AND username=?",[await bcrypt.hash(secret,12),account.id,account.username]);if(locked.affectedRows!==1){await c.rollback();return}
 for(const b of branches)await c.query("UPDATE user_branch_access SET can_access=1 WHERE user_id=? AND branch_id=?",[account.id,b.id]);await c.query("UPDATE user_business_access SET can_access=1 WHERE user_id=? AND business_unit_id=?",[account.id,trade.id]);await c.commit();armed=true;
 const origin="https://evanscobbinatradingenterprise.com",base=origin;
 async function req(path,expected,token,body,extraHeaders={}){try{const r=await fetch(base+"/api"+path,{method:body?"POST":"GET",headers:{origin,...extraHeaders,...(token?{authorization:"Bearer "+token}:{}),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000)});verify(r.status===expected,path+" HTTP "+r.status);return await r.json().catch(()=>({}));}catch(e){verify(false,path+" "+e.name);return {}}}
 const login=(branch,password)=>req("/auth/login",200,null,{identifier:account.username,password,branch_id:branch.id,workspace_code:"spare_parts"});
 const wrong=await req("/auth/login",401,null,{identifier:account.username,password:"intentional-invalid-audit-password",branch_id:branches[0].id,workspace_code:"spare_parts"});verify(/password|credentials/i.test(String(wrong.message||""))&&!/SQL|stack|request failed/i.test(String(wrong.message||"")),"clear and safe incorrect-password feedback");
 const first=await login(branches[0],secret);if(!verify(first.token&&first.user?.must_change_password,"temporary credentials"))return;
 await req("/auth/account-security",403,first.token);
 await req("/auth/change-password",200,first.token,{current_password:secret,new_password:replacement,confirm_password:replacement});
 await req("/auth/me",401,first.token);
 const a=await login(branches[0],replacement),b=await login(branches[1],replacement);if(!verify(a.token&&b.token,"both branch sign-ins"))return;
 for(const [index,token] of [[0,a.token],[1,b.token]]){const config=await req("/settings/sms-notifications",200,token);verify(Number(config.branch_id)===Number(branches[index].id)&&config.rules?.length>=24&&config.policies?.length===config.rules?.length&&config.staff?.every(s=>!s.username?.startsWith("demo_")&&(!s.phone||s.phone.startsWith("•••• "))),"SMS settings branch isolation and recipient privacy");}
 for(const token of [a.token,b.token]){
  const provider=await req("/team-sms/spare-parts/status",200,token);verify(provider.live_sending===true&&provider.provider==="arkesel"&&provider.sender_id==="ECobbinaTrd","manual SMS provider live with approved sender");console.log("EVANS ARKESEL CONNECTION "+String(provider.connection?.state||"not_checked")+" HTTP "+String(provider.connection?.http_status||"none"));
  for(const target of ["staff","customers","manual"]){const directory=await req("/team-sms/spare-parts/recipients?target="+target,200,token);verify(directory.live_sending===true&&Array.isArray(directory.recipients)&&directory.recipients.every(r=>!(/\[DEMO\]|DEMO-EVS-/i.test(r.name))),"manual SMS "+target+" directory");}
  await req("/team-sms/spare-parts/history",200,token);await req("/team-sms/spare-parts/campaigns",200,token);
  const preview=await req("/team-sms/spare-parts/preview",200,token,{target:"manual",mode:"manual",phone:"0240000000",message:"EVANS non-sending preview check"});verify(preview.count===1&&!!preview.fingerprint,"SMS preview / no message sent");
  await req("/team-sms/spare-parts/campaigns",400,token,{confirmation:"",contact_eligible:false});
  const reminders=await req("/debt-reminders/settings",200,token);verify(reminders.sms?.live_sending===true&&reminders.sms?.sender_id==="ECobbinaTrd","debt reminder live provider");
  await req("/debt-reminders/preview",200,token);
 }
 for(const [i,t] of [[0,a.token],[1,b.token]]){
  await req("/auth/me",200,t,undefined,{"x-evans-branch-id":String(branches[i].id)});
  await req("/sms/customers?branch_id="+branches[1-i].id,409,t);
  await req("/products",409,t,undefined,{"x-evans-branch-id":String(branches[1-i].id)});
  await req("/sales",409,t,undefined,{"x-chalin03-branch-id":String(branches[1-i].id)});
  await req("/settings/sms-notifications",409,t,undefined,{"x-branch-id":String(branches[1-i].id)});
  for(const route of ["/settings/ownership-reconciliation","/settings/staff-sales-research","/owner-debt/sites","/group-configuration/executive-intelligence"])await req(route,404,t);
 }
 await req("/team-sms/finance/status",404,b.token);
 const security=await req("/auth/account-security",200,b.token);verify(security.sessions?.some(s=>Number(s.current_session)===1),"current session identified");
 await req("/auth/account-security/sessions/revoke",403,b.token,{session_id:null,current_password:"invalid-test-password"});
 await req("/auth/account-security/sessions/revoke",200,b.token,{session_id:null,current_password:replacement});
 await req("/auth/me",401,a.token);await req("/auth/me",200,b.token);
 await req("/auth/passkeys",404,b.token);await req("/auth/passwordless/mode",404,b.token);
 const month=new Date().toISOString().slice(0,7);
 for(const path of ["/evans-staff","/evans-staff/"+account.id,"/evans-payroll?period="+month,"/evans-finance","/products","/sales","/expenses","/returns","/debts/summary","/daily-closing/summary","/users","/purchases/suppliers","/reports/summary","/reports/low-stock","/stock-transfers/branches","/settings"])await req(path,200,b.token);
 const search=await req("/record-search?q=DEMO",200,b.token);verify(Array.isArray(search.results)&&Array.isArray(search.unavailable)&&search.unavailable.length===0,"cross-record search sources available");
 const range="from="+month+"-01&to="+new Date().toISOString().slice(0,10);
 const ledger=await req("/evans-finance?"+range,200,b.token);
 verify(Array.isArray(ledger.coverage)&&ledger.coverage.length===5&&!!ledger.reports?.trial,"financial reports and source coverage");
 for(const kind of ["sale","expense","purchase","collection","return"])await req("/evans-finance/sources?kind="+kind+"&"+range,200,b.token);
 const stock=await req("/products/stock-readiness?days=30&horizon=14",200,b.token);verify(Array.isArray(stock.products),"stock readiness forecast");
 for(const kind of ["bank","momo"]){const accounts=await req("/treasury/"+kind+"/accounts",200,b.token);if(accounts.accounts?.length){const a=accounts.accounts[0],from=[month+"-01",a.opening_date||""].sort().at(-1),to=new Date().toISOString().slice(0,10);if(from<=to){await req("/treasury/"+kind+"/report?account_id="+a.id+"&from="+from+"&to="+to,200,b.token);for(const mode of ["statement","analysis"])for(const format of ["pdf","xlsx"]){try{const r=await fetch(base+"/api/treasury/"+kind+"/export?account_id="+a.id+"&from="+from+"&to="+to+"&format="+format+"&mode="+mode,{headers:{origin,authorization:"Bearer "+b.token},signal:AbortSignal.timeout(20000)});const buffer=Buffer.from(await r.arrayBuffer());verify(r.ok&&buffer.subarray(0,format==="pdf"?4:2).toString()===(format==="pdf"?"%PDF":"PK"),kind+" "+mode+" "+format+" HTTP "+r.status);}catch(e){verify(false,kind+" "+mode+" "+format+" "+e.name)}}}}}
 for(const kind of ["overview","journal","trial","income","balance","operational","sources"])for(const format of ["pdf","xlsx"]){try{const path="/evans-finance/export?kind="+kind+"&format="+format+"&"+range;const r=await fetch(base+"/api"+path,{headers:{origin,authorization:"Bearer "+b.token},signal:AbortSignal.timeout(20000)});const buffer=Buffer.from(await r.arrayBuffer());verify(r.ok&&buffer.subarray(0,format==="pdf"?4:2).toString()===(format==="pdf"?"%PDF":"PK"),"export "+kind+" "+format+" HTTP "+r.status);}catch(e){verify(false,"export "+kind+" "+format+" "+e.name)}}
 for(const token of [a.token,b.token].slice(1)){
  const accounts=await req("/debts/customers?include_paid=true&credit_profiles=1",200,token);
  verify(Array.isArray(accounts.accounts)&&!Object.hasOwn(accounts,"credit_profiles")&&!Object.hasOwn(accounts,"owner_sites"),"simple debt list");
  const demo=accounts.accounts?.find(x=>String(x.customer_name).startsWith("[DEMO]"));
  if(demo){const detail=await req("/debts/customers/"+encodeURIComponent(demo.customer_key),200,token);verify(!!detail.summary&&!Object.hasOwn(detail,"credit_profile"),"simple debt detail");}
  const controls=await req("/debt-customers/feature-controls",200,token);verify(controls.controls?.customer_merge_enabled===false,"merge disabled");
  await req("/debts/history?mode=payments&limit=5",200,token);
  for(const endpoint of ["/sales/credit-approvals","/settings/customer-credit","/debt-customers/merge-preview","/debt-customers/merge-accounts"])await req(endpoint,404,token);
 }
 try{const r=await fetch(origin+"/images/business/evans-trading-logo.webp",{signal:AbortSignal.timeout(12000)});const b=Buffer.from(await r.arrayBuffer());verify(r.ok&&crypto.createHash("sha256").update(b).digest("hex")==="66d72ad029cb93befad1e8b00ce3b5e9d0070ad397301310a539c4c5a7e0a082","correct public logo bytes");}catch(e){verify(false,"public logo retrieval");}
 // Exercise actual receipt PDF generation without changing any sales.
 const [demoSales]=await c.query("SELECT id,branch_id FROM sales WHERE receipt_number LIKE 'DEMO-EVS-%' AND COALESCE(is_voided,0)=0 ORDER BY id LIMIT 100");
 const selected=demoSales.find(s=>Number(s.branch_id)===Number(branches[1].id)),other=demoSales.find(s=>Number(s.branch_id)===Number(branches[0].id));
 if(other)await req("/receipts/sales/"+other.id+"/pdf",404,b.token);
 if(selected)for(const paper of ["thermal","a4"]){try{const r=await fetch(base+"/api/receipts/sales/"+selected.id+"/pdf?paper="+paper,{headers:{origin,authorization:"Bearer "+b.token},signal:AbortSignal.timeout(20000)});const bytes=Buffer.from(await r.arrayBuffer()),digest=crypto.createHash("sha256").update(bytes).digest("hex");const [[issue]]=await c.query("SELECT COUNT(*) n FROM evans_document_issues WHERE file_sha256=? AND sale_id=? AND issued_by=?",[digest,selected.id,account.id]);verify(r.ok&&bytes.subarray(0,4).toString()==="%PDF"&&Number(issue.n)>0,paper+" receipt PDF and exact verification checksum");}catch(e){verify(false,paper+" receipt "+e.name)}}
 await req("/verify-document/"+"A".repeat(32),404,null);
 await req("/auth/logout",200,b.token,{});
 }catch(e){verify(false,"unexpected "+(e.code||e.name));try{await c.rollback()}catch{}}
 finally{if(armed){try{await c.beginTransaction();await c.query("UPDATE users SET is_active=0,password_hash=?,token_version=token_version+1 WHERE id=? AND username=?",[await bcrypt.hash(crypto.randomBytes(32).toString("hex"),12),account.id,account.username]);await c.query("UPDATE auth_sessions SET revoked_at=COALESCE(revoked_at,UTC_TIMESTAMP()),revocation_reason='release_audit_complete' WHERE user_id=?",[account.id]);await c.query("UPDATE user_branch_access SET can_access=0 WHERE user_id=?",[account.id]);await c.query("UPDATE user_business_access SET can_access=0 WHERE user_id=?",[account.id]);await c.query("INSERT IGNORE INTO evans_bootstrap_progress(filename) VALUES (?)",[marker]);await c.commit();console.log("EVANS SECURITY SMOKE audit account disabled; passed="+passes+" failed="+failures)}catch(e){await c.rollback();console.error("EVANS SECURITY SMOKE cleanup failed:",e.code||e.name)}}c.release()}
}
module.exports={runSecurityReleaseSmoke};
