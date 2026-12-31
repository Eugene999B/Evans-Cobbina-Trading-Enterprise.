"use strict";
const crypto=require("node:crypto");
const {pool}=require("../config/db");
const {getSmsConfig,normalizeGhanaPhone}=require("./smsService");
const {sendSmsAlertToPhone}=require("./smsAlertService");
// Each rule corresponds to a committed audit event or an explicit, once-daily check.
const rule=(group,label,description,actions=[],schedule=null)=>({group,label,description,actions,schedule});
const rules=Object.freeze({
 closing:rule("Cash & closing","Daily closing submitted","Expected, counted and difference amounts.",["DAILY_CLOSING"]),
 closing_variance:rule("Cash & closing","Closing variance","A nonzero closing difference requires attention.",["DAILY_CLOSING"]),
 closing_review:rule("Cash & closing","Closing verified or reconciled","Record of verified or reconciled closing.",["DAILY_CLOSING_VERIFIED","DAILY_CLOSING_RECONCILED"]),
 closing_missing:rule("Cash & closing","Missing daily closing","Once after your selected hour if no closing exists today.",[],"closing"),
 sale_created:rule("Sales & debt","New sale","Receipt reference, total and paid amount.",["CREATE_SALE"]),
 sale_changed:rule("Sales & debt","Sale edited or voided","Receipt changes and cancellations.",["EDIT_SALE","VOID_SALE"]),
 return_processed:rule("Sales & debt","Return or refund","Return reference, quantity and refund amount.",["CREATE_RETURN"]),
 debt_payment:rule("Sales & debt","Debt payment received","Payment reference, amount and remaining balance when recorded.",["CUSTOMER_DEBT_PAYMENT","DEBT_PAYMENT"]),
 overdue_debt:rule("Sales & debt","Overdue customer balances","Daily count and outstanding overdue total.",[],"debts"),
 expense_recorded:rule("Finance","Expense recorded","Expense amount and record reference.",["CREATE_EXPENSE"]),
 expense_void:rule("Finance","Expense reversed","Reversal or void recorded.",["VOID_EXPENSE"]),
 treasury_movement:rule("Finance","Bank or MoMo movement","A register entry was recorded or voided.",["TREASURY_MOVEMENT_RECORDED","TREASURY_MOVEMENT_VOIDED"]),
 treasury_review:rule("Finance","Register verification","Movement verified or account reconciled.",["TREASURY_MOVEMENT_VERIFIED","TREASURY_RECONCILIATION_RECORDED"]),
 payroll:rule("Finance","Payroll approved or paid","Payroll period and approval/payment status; no individual salary details.",["EVANS_PAYROLL_APPROVED","EVANS_PAYROLL_PAID"]),
 journal:rule("Finance","Ledger posting or period lock","Journal or accounting control was changed.",["EVANS_JOURNAL_POSTED","EVANS_JOURNAL_REVERSED","EVANS_PERIOD_LOCKED"]),
 price_change:rule("Stock & purchasing","Product price changed","Product reference and new selling price when available; no cost price.",["DIRECT_PRODUCT_MASTER_PRICE_CHANGE","MANAGER_PRODUCT_MASTER_PRICE_CHANGE","APPROVED_PRODUCT_MASTER_PRICE_CHANGE"]),
 stock_adjustment:rule("Stock & purchasing","Stock adjusted","Manual stock adjustment recorded.",["STOCK_ADJUSTMENT"]),
 stock_received:rule("Stock & purchasing","Stock received or purchase","Restock or purchase recorded.",["RESTOCK_PRODUCT","CREATE_PURCHASE"]),
 stock_transfer:rule("Stock & purchasing","Branch stock transfer","Transfer request, approval, dispatch, receipt or cancellation.",["stock_transfer_requested","stock_transfer_approved","stock_transfer_rejected","stock_transfer_dispatched","stock_transfer_received","stock_transfer_cancelled"]),
 stock_alert:rule("Stock & purchasing","Low or out of stock","Daily count of products at or below reorder level.",[],"stock"),
 security_lock:rule("Security & staff","Account locked","Account locked after failed sign-in attempts.",["ACCOUNT_LOGIN_LOCKED"]),
 security_login:rule("Security & staff","Failed staff sign-in","Known-account sign-in failure, at most once per account per 30 minutes.",["LOGIN_FAILURE"]),
 password_change:rule("Security & staff","Password or session changed","Password reset/change or session revocation; never sends credentials.",["CHANGE_PASSWORD","EVANS_PASSWORD_RESET","EVANS_SESSION_REVOKED","EVANS_STAFF_UNLOCK"]),
 staff_change:rule("Security & staff","Staff access changed","Account creation, role adjustment, profile access edit or offboarding.",["CREATE_USER","CHANGE_USER_ROLE","UPDATE_USER","SECURE_OFFBOARD_USER"])
});
const own=(key)=>Object.hasOwn(rules,key);
const id=v=>Number.isSafeInteger(Number(v))&&Number(v)>0?Number(v):0;
const nowDay=()=>new Date().toISOString().slice(0,10); // Ghana is UTC year round.
const short=(v,n=45)=>String(v??"").replace(/[^\p{L}\p{N} ._:/#@+-]/gu," ").replace(/\s+/g," ").trim().slice(0,n);
const gsm=v=>String(v??"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^\x20-\x7e]/g," ").replace(/\s+/g," ").trim();
const hash=phone=>crypto.createHash("sha256").update(phone).digest("hex");
const parse=v=>{try{return typeof v==="string"?JSON.parse(v):v}catch{return null}};
const amount=v=>v!==null&&v!==undefined&&v!==""&&Number.isFinite(Number(v))?"GHS "+Number(v).toFixed(2):null;
const isDemo=r=>/^(?:demo_|evans-release-audit-)/i.test(String(r.username||""))||/^\[DEMO\]/i.test(String(r.full_name||""));
const info=()=>{const c=getSmsConfig();return {enabled:c.enabled,provider:c.provider,sender:c.senderId,ready:c.enabled&&c.provider==="arkesel"&&!!c.arkeselApiKey&&c.senderId==="ECobbinaTrd"}};
function validatePolicy(body){
 if(typeof body.enabled!=="boolean")throw Object.assign(Error("Choose whether this alert is enabled."),{statusCode:400});
 if(!Array.isArray(body.recipient_ids)||body.recipient_ids.length>20||body.recipient_ids.some(x=>!id(x)))throw Object.assign(Error("Choose up to 20 valid staff recipients."),{statusCode:400});
 const recipients=[...new Set(body.recipient_ids.map(Number))].sort((a,b)=>a-b);
 if(body.enabled&&!recipients.length)throw Object.assign(Error("Select at least one recipient before enabling an alert."),{statusCode:400});
 const daily=Number(body.daily_limit),hour=Number(body.send_hour);
 if(!Number.isInteger(daily)||daily<1||daily>100||!Number.isInteger(hour)||hour<0||hour>23)throw Object.assign(Error("Daily limit must be 1–100; select a valid hour."),{statusCode:400});
 return {enabled:body.enabled,recipient_ids:recipients,daily_limit:daily,send_hour:hour};
}
async function directory(db,branch){
 const [rows]=await db.query(`SELECT DISTINCT u.id,u.full_name,u.username,u.role,u.phone,u.login_phone_normalized,
 u.is_active FROM users u LEFT JOIN user_branch_access a ON a.user_id=u.id AND a.branch_id=?
 WHERE u.is_active=1 AND (u.primary_workspace_code='spare_parts' OR u.role='admin')
 AND (u.can_access_all_branches=1 OR a.can_access=1 OR (u.default_branch_id=? AND a.user_id IS NULL)) ORDER BY u.full_name`,[branch,branch]);
 return rows.filter(u=>!isDemo(u)).map(u=>({...u,valid_phone:normalizeGhanaPhone(u.login_phone_normalized||u.phone)}));
}
function publicDirectory(rows){return rows.map(u=>({id:u.id,name:u.full_name,username:u.username,role:u.role,phone:u.valid_phone?"•••• "+u.valid_phone.slice(-4):null,available:!!u.valid_phone}));}
function normalizedPolicy(r){return {event_key:r.event_key,enabled:!!Number(r.enabled),recipient_ids:(parse(r.recipient_ids)||[]).map(Number),daily_limit:Number(r.daily_limit),send_hour:Number(r.send_hour),version:Number(r.version),updated_at:r.updated_at};}
function buildMessage(key,branch,row){
 const meta=parse(row.metadata_json)||{},detail=String(row.details||""),actor=short(row.full_name||row.username||"Staff",30),ref=short(meta.receipt_number||meta.reference||(row.entity_id?"#"+row.entity_id:null)||"#"+row.id,35);
 if(isDemo(row)||/^DEMO[-_]/i.test(ref)||/\[DEMO\]|DEMO-EVS-/i.test(detail))return null;
 let summary=rules[key].label+" "+ref+".";
 if(key==="closing"||key==="closing_variance"){
  const m=detail.match(/Closed business day (\d{4}-\d{2}-\d{2})\. Expected total: GHS (-?[\d.]+), Counted total: GHS (-?[\d.]+), Difference: GHS (-?[\d.]+)/i);
  if(key==="closing_variance"&&(!m||Number(m[4])===0))return null;
  if(m)summary=(key==="closing_variance"?"Closing variance":"Daily closing")+" "+m[1]+": expected "+amount(m[2])+", counted "+amount(m[3])+", difference "+amount(m[4])+".";
 }else if(key==="sale_created"){summary="Sale "+ref+(amount(meta.total)?" total "+amount(meta.total):"")+(amount(meta.amount_paid)?" paid "+amount(meta.amount_paid):"")+(Number(meta.balance)>0?" balance "+amount(meta.balance):"")+"."}
 else if(key==="sale_changed"){summary=(row.action==="VOID_SALE"?"Sale voided ":"Sale edited ")+ref+"."}
 else if(key==="return_processed"){summary="Return "+ref+(meta.quantity!=null?" qty "+short(meta.quantity,12):"")+(amount(meta.refund_amount)?" refund "+amount(meta.refund_amount):"")+"."}
 else if(key==="debt_payment"){summary="Debt payment "+ref+(amount(meta.amount)?" "+amount(meta.amount):"")+(amount(meta.new_outstanding)?" remaining "+amount(meta.new_outstanding):"")+"."}
 else if(key==="expense_recorded"){const m=detail.match(/worth GHS ([\d.]+)/i);summary="Expense "+ref+(m?" "+amount(m[1]):"")+"."}
 else if(key==="price_change"){summary="Product price changed "+ref+(amount(meta.after?.selling_price)?" new selling price "+amount(meta.after.selling_price):"")+"."}
 else if(key==="stock_transfer"){const d=parse(detail)||{};summary="Stock transfer "+short(d.transfer_number||ref,35)+" "+short(row.action.replace("stock_transfer_",""),20)+".";}
 else if(key==="payroll")summary=(row.action==="EVANS_PAYROLL_PAID"?"Payroll payment recorded ":"Payroll approved ")+ref+".";
 else if(key==="journal")summary=({EVANS_JOURNAL_POSTED:"Journal posted ",EVANS_JOURNAL_REVERSED:"Journal reversed ",EVANS_PERIOD_LOCKED:"Accounting period locked "}[row.action]||"Ledger changed ")+ref+".";
 else if(key==="security_lock")summary="Account locked: "+actor+".";
 else if(key==="security_login")summary="Failed sign-in: "+actor+".";
 const text=gsm("EVANS | "+short(branch,24)+" | "+summary+(key.startsWith("security_")?"":" By "+actor+".")+" Review staff portal.");
 return text.slice(0,300);
}
async function scheduled(db,key,branch,date){
 if(key==="closing_missing"){
  const [[r]]=await db.query("SELECT COUNT(*) n FROM daily_closings WHERE branch_id=? AND closing_date=?",[branch,date]);if(!Number(r.n))return "Daily closing not recorded for "+date+".";
 }else if(key==="stock_alert"){
  const [[r]]=await db.query("SELECT SUM(quantity<=0) empty_stock, SUM(quantity>0 AND quantity<=low_stock_threshold) low_stock FROM products WHERE branch_id=? AND is_active=1 AND name NOT LIKE '%[DEMO]%'",[branch]);if(Number(r.empty_stock)||Number(r.low_stock))return "Stock: "+Number(r.empty_stock||0)+" out of stock; "+Number(r.low_stock||0)+" at/below minimum.";
 }else if(key==="overdue_debt"){
  const [[r]]=await db.query("SELECT COUNT(*) n, COALESCE(SUM(d.balance),0) total FROM debts d JOIN sales s ON s.id=d.sale_id AND s.branch_id=d.branch_id WHERE d.branch_id=? AND d.due_date<? AND d.balance>0 AND COALESCE(s.is_voided,0)=0 AND s.receipt_number NOT LIKE 'DEMO-EVS-%'",[branch,date]);if(Number(r.n))return "Overdue debt: "+Number(r.n)+" receipts, "+amount(r.total)+" outstanding.";
 }return null;
}
async function enqueue(db,p,source,message,recipients){
 await db.beginTransaction();
 try{
  const [[current]]=await db.query("SELECT enabled,version FROM evans_sms_policies WHERE branch_id=? AND event_key=? FOR UPDATE",[p.branch_id,p.event_key]);
  if(!current||!Number(current.enabled)||Number(current.version)!==Number(p.version)){await db.rollback();return}
  const [seen]=await db.query("INSERT IGNORE INTO evans_sms_seen(branch_id,event_key,source_key) VALUES(?,?,?)",[p.branch_id,p.event_key,source]);
  if(!seen.affectedRows){await db.rollback();return}
  if(message){
   const [[counts]]=await db.query("SELECT COUNT(*) n,COALESCE(SUM(event_key=?),0) event_n FROM evans_sms_outbox WHERE branch_id=? AND created_at>=UTC_DATE()",[p.event_key,p.branch_id]);
   let slots=Math.max(0,Math.min(150-Number(counts.n),Number(p.daily_limit)-Number(counts.event_n)));
   const phones=new Set();for(const r of recipients){if(!slots||!r.valid_phone||phones.has(r.valid_phone))continue;phones.add(r.valid_phone);
    await db.query("INSERT IGNORE INTO evans_sms_outbox(branch_id,event_key,source_key,recipient_id,phone_hash,phone_suffix,recipient_name,policy_version,message) VALUES(?,?,?,?,?,?,?,?,?)",[p.branch_id,p.event_key,source,r.id,hash(r.valid_phone),r.valid_phone.slice(-4),r.full_name,p.version,message]);slots--;
   }
  }await db.commit();
 }catch(e){await db.rollback();throw e}
}
async function collect(db,p){
 if(!own(p.event_key))return;
 const def=rules[p.event_key],ids=new Set((parse(p.recipient_ids)||[]).map(Number)),recipients=(await directory(db,p.branch_id)).filter(r=>ids.has(Number(r.id))&&r.valid_phone);
 if(def.schedule){const date=nowDay(),d=new Date();if(d.getUTCHours()<Number(p.send_hour))return;
  const [[seen]]=await db.query("SELECT 1 found FROM evans_sms_seen WHERE branch_id=? AND event_key=? AND source_key=?",[p.branch_id,p.event_key,"daily:"+date]);if(seen)return;
  const detail=await scheduled(db,p.event_key,p.branch_id,date);await enqueue(db,p,"daily:"+date,detail?gsm("EVANS | "+p.branch_name+" | "+detail+" Review staff portal.").slice(0,300):null,recipients);return;
 }
 const marks=def.actions.map(()=>"?").join(",");
 const [rows]=await db.query(`SELECT a.*,u.username,u.full_name FROM activity_log a LEFT JOIN users u ON u.id=a.user_id
 WHERE a.branch_id=? AND a.id>? AND a.created_at>=UTC_TIMESTAMP()-INTERVAL 2 HOUR AND a.action IN (${marks})
 AND NOT EXISTS(SELECT 1 FROM evans_sms_seen s WHERE s.branch_id=a.branch_id AND s.event_key=? AND s.source_key=CONCAT('audit:',a.id))
 ORDER BY a.id LIMIT 30`,[p.branch_id,p.since_id,...def.actions,p.event_key]);
 for(const row of rows){
  let message=buildMessage(p.event_key,p.branch_name,row);
  if(message&&p.event_key==="security_login"){
   const [[prior]]=await db.query("SELECT 1 found FROM evans_sms_seen WHERE branch_id=? AND event_key=? AND source_key=?",[p.branch_id,p.event_key,"login:"+row.user_id+":"+Math.floor(new Date(row.created_at).getTime()/1800000)]);
   if(prior)message=null;else await enqueue(db,p,"login:"+row.user_id+":"+Math.floor(new Date(row.created_at).getTime()/1800000),message,recipients);
   message=null;
  }
  await enqueue(db,p,"audit:"+row.id,message,recipients);
 }
 return rows.length;
}
async function dispatch(db,send=sendSmsAlertToPhone,deadline=Infinity){
 // An interrupted submission is never retried automatically: provider may have accepted it.
 await db.query("UPDATE evans_sms_outbox SET status='delivery_unknown',completed_at=UTC_TIMESTAMP() WHERE status='submitting' AND attempted_at<UTC_TIMESTAMP()-INTERVAL 5 MINUTE");
 await db.query("UPDATE evans_sms_outbox SET status='expired',completed_at=UTC_TIMESTAMP() WHERE status='queued' AND created_at<UTC_TIMESTAMP()-INTERVAL 2 HOUR");
 const [rows]=await db.query("SELECT * FROM evans_sms_outbox WHERE status='queued' ORDER BY id LIMIT 12");
 for(const row of rows){
  if(Date.now()>=deadline)break;
  const [[p]]=await db.query("SELECT enabled,recipient_ids,version FROM evans_sms_policies WHERE branch_id=? AND event_key=?",[row.branch_id,row.event_key]);
  const r=(await directory(db,row.branch_id)).find(u=>id(u.id)===id(row.recipient_id));
  if(!p||!Number(p.enabled)||Number(p.version)!==Number(row.policy_version)||!(parse(p.recipient_ids)||[]).map(Number).includes(Number(row.recipient_id))||!r?.valid_phone||hash(r.valid_phone)!==row.phone_hash){
   await db.query("UPDATE evans_sms_outbox SET status='cancelled',completed_at=UTC_TIMESTAMP() WHERE id=? AND status='queued'",[row.id]);continue;
  }
  const [claimed]=await db.query("UPDATE evans_sms_outbox q JOIN evans_sms_policies p ON p.branch_id=q.branch_id AND p.event_key=q.event_key SET q.status='submitting',q.attempted_at=UTC_TIMESTAMP() WHERE q.id=? AND q.status='queued' AND p.enabled=1 AND p.version=q.policy_version",[row.id]);if(!claimed.affectedRows)continue;
  try{const result=await send({branchId:row.branch_id,phone:r.valid_phone,message:row.message,smsType:"security_alert",sourceReference:"evs-alert:"+row.id,evansControlled:true});
   const status=result?.skipped?"cancelled":result?.status==="delivered"?"delivered":result?.status==="delivery_unknown"?"delivery_unknown":result?.ok?"accepted":result?.status==="failed"?"failed":"delivery_unknown";
   await db.query("UPDATE evans_sms_outbox SET status=?,log_id=?,completed_at=UTC_TIMESTAMP() WHERE id=?",[status,result?.log_id||null,row.id]);
  }catch(e){await db.query("UPDATE evans_sms_outbox SET status='delivery_unknown',completed_at=UTC_TIMESTAMP() WHERE id=?",[row.id]);}
 }
 return rows.length;
}
let busy=false;
async function tick({database=pool,strict=false,maxBatches=1,budgetMs=8*60*1000}={}){
 if(busy||process.env.EVANS_RAILWAY_ONLY!=="true"||!info().ready)return {skipped:true};busy=true;let db,held=false;const deadline=Date.now()+budgetMs;let failed=0;
 try{db=await database.getConnection();const [[lock]]=await db.query("SELECT GET_LOCK('evans:sms-dispatch-v1',0) acquired");held=!!Number(lock.acquired);if(!held)return {skipped:true};
  const [policies]=await db.query("SELECT p.*,b.name branch_name FROM evans_sms_policies p JOIN branches b ON b.id=p.branch_id AND b.is_active=1 WHERE p.enabled=1");
  for(const p of policies)try{for(let batch=0;batch<maxBatches&&Date.now()<deadline;batch++){const count=await collect(db,p);if(!count||count<30)break;}}catch(e){failed++;console.warn("Evans SMS rule unavailable:",p.event_key,e.code||e.name)}
  for(let batch=0;batch<maxBatches&&Date.now()<deadline;batch++){const count=await dispatch(db,sendSmsAlertToPhone,strict?deadline:Infinity);if(count<12)break;}
  if(strict&&(failed||Date.now()>=deadline))throw Object.assign(Error("Evans SMS trial run incomplete"),{code:"EVANS_SMS_INCOMPLETE"});
  return {skipped:false,failed};
 }catch(e){console.warn("Evans SMS dispatch unavailable:",e.code||e.name);if(strict)throw e;return {failed:1};}finally{if(db){if(held)try{await db.query("SELECT RELEASE_LOCK('evans:sms-dispatch-v1')")}catch{}db.release()}busy=false}
}
function start(){if(process.env.EVANS_RAILWAY_ONLY!=="true")return;setTimeout(tick,20000).unref();setInterval(tick,30000).unref();console.log("Evans controlled SMS scheduler active; no alert sends without saved recipients and enabled policy.");}
module.exports={rules,info,validatePolicy,directory,publicDirectory,normalizedPolicy,buildMessage,enqueue,collect,dispatch,start,tick,hash};
