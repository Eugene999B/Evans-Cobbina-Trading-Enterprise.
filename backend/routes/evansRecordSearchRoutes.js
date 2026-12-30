"use strict";
const express=require("express");
const {pool}=require("../config/db");
const {hasPermission}=require("../security/permissionCatalog");
const {isOriginalSystemAdministrator}=require("../security/systemAdminIdentity");
const {canAccessSparePartsUserSettings}=require("../services/sparePartsUserSettingsAccessService");
const {hasDelegatedCapability,loadUser}=require("../services/delegatedAdministrationService");
const {COUNT_PERMISSION,COUNT_ROLES}=require("../services/sparePartsBlindCountAccess");
const router=express.Router();
const roles=["admin","manager","cashier","auditor","staff"];
const managers=["admin","manager"];
const readers=["admin","manager","auditor"];
const permission=(u,code)=>isOriginalSystemAdministrator(u)||hasPermission(u,code);
const role=u=>String(u?.role||"").toLowerCase();
const isStaffPurchase=u=>role(u)==="staff"&&permission(u,"page.spare_parts.purchases.view")&&permission(u,"spare_parts.sell");
const purchaseRead=u=>readers.includes(role(u))||isStaffPurchase(u);
const closingRead=u=>managers.includes(role(u))||(["staff","cashier","auditor"].includes(role(u))&&permission(u,"spare_parts.sell")&&permission(u,"page.spare_parts.daily_closing.view"));
const purchaseFields=u=>role(u)==="admin"?{"Total (GHS)":"p.total_amount","Paid (GHS)":"p.amount_paid","Balance (GHS)":"p.balance"}:{};
// Fixed SQL specifications only. Every query (including exact-record retrieval)
// uses the authorised selected branch, never a branch supplied by the client.
const specs={
 product:{label:"Products",page:"products",icon:"box",allow:u=>roles.includes(role(u)),from:"products p",id:"p.id",scope:"p.branch_id=? AND p.is_active=TRUE",title:"p.name",subtitle:"CONCAT_WS(' · ',NULLIF(p.category,''),NULLIF(p.size,''),NULLIF(p.barcode,''))",search:["p.name","p.category","p.size","p.barcode"],fields:()=>({"Barcode":"p.barcode","Category":"p.category","Size":"p.size","Stock quantity":"p.quantity","Selling price (GHS)":"p.selling_price"}),order:"p.name ASC,p.id ASC"},
 customer:{label:"Customers",page:"sales-history",icon:"users",allow:u=>roles.includes(role(u)),from:"customers c",id:"c.id",scope:"c.branch_id=?",title:"c.name",subtitle:"CONCAT_WS(' · ',NULLIF(c.phone,''),NULLIF(c.location,''))",search:["c.name","c.phone","c.location"],fields:()=>({"Phone":"c.phone","Location":"c.location"}),order:"c.name ASC,c.id ASC"},
 sale:{label:"Sales & receipts",page:"sales-history",icon:"receipt",allow:u=>roles.includes(role(u)),from:"sales s LEFT JOIN customers c ON c.id=s.customer_id AND c.branch_id=s.branch_id",id:"s.id",scope:"s.branch_id=?",title:"s.receipt_number",subtitle:"CONCAT_WS(' · ',COALESCE(NULLIF(c.name,''),NULLIF(s.customer_name,''),'Walk-in customer'),DATE_FORMAT(s.created_at,'%Y-%m-%d'))",search:["s.receipt_number","s.customer_name","s.customer_phone","c.name","c.phone","s.payment_type","DATE_FORMAT(s.created_at,'%Y-%m-%d')"],fields:()=>({"Customer":"COALESCE(c.name,s.customer_name)","Phone":"COALESCE(c.phone,s.customer_phone)","Date":"DATE_FORMAT(s.created_at,'%Y-%m-%d %H:%i')","Payment":"s.payment_type","Total (GHS)":"s.total","Status":"CASE WHEN COALESCE(s.is_voided,0)=1 THEN 'voided' ELSE s.sale_status END"}),order:"s.id DESC"},
 debt:{label:"Debts",page:"debts",icon:"wallet",allow:u=>roles.includes(role(u)),from:"debts d LEFT JOIN sales s ON s.id=d.sale_id AND s.branch_id=d.branch_id LEFT JOIN customers c ON c.id=COALESCE(s.customer_id,d.customer_id) AND c.branch_id=d.branch_id",id:"d.id",scope:"d.branch_id=?",title:"COALESCE(NULLIF(c.name,''),NULLIF(s.customer_name,''),NULLIF(d.customer_name,''),CONCAT('Debt #',d.id))",subtitle:"CONCAT_WS(' · ',s.receipt_number,d.status)",search:["c.name","c.phone","s.customer_name","s.customer_phone","d.customer_name","d.customer_phone","s.receipt_number","d.status"],target:"COALESCE(s.customer_id,d.customer_id)",fields:()=>({"Receipt":"s.receipt_number","Phone":"COALESCE(c.phone,s.customer_phone,d.customer_phone)","Outstanding (GHS)":"d.balance","Status":"d.status","Due date":"DATE_FORMAT(d.due_date,'%Y-%m-%d')"}),order:"d.id DESC"},
 debtpayment:{label:"Debt payments",page:"debts",icon:"wallet",allow:u=>roles.includes(role(u)),from:"debt_payments p JOIN debts d ON d.id=p.debt_id AND d.branch_id=p.branch_id LEFT JOIN sales s ON s.id=d.sale_id AND s.branch_id=d.branch_id LEFT JOIN customers c ON c.id=COALESCE(s.customer_id,d.customer_id) AND c.branch_id=d.branch_id",id:"p.id",scope:"p.branch_id=?",title:"CONCAT('Payment · ',COALESCE(c.name,s.customer_name,d.customer_name,CONCAT('Debt #',d.id)))",subtitle:"CONCAT_WS(' · ',s.receipt_number,p.payment_method,DATE_FORMAT(p.paid_at,'%Y-%m-%d'))",search:["c.name","c.phone","s.receipt_number","d.customer_name","d.customer_phone","p.payment_method","DATE_FORMAT(p.paid_at,'%Y-%m-%d')"],target:"CONCAT(CASE WHEN COALESCE(s.customer_id,d.customer_id) IS NULL THEN 'legacy-' ELSE 'customer-' END,COALESCE(s.customer_id,d.customer_id,d.id))",fields:()=>({"Receipt":"s.receipt_number","Amount (GHS)":"p.amount","Method":"p.payment_method","Date":"DATE_FORMAT(p.paid_at,'%Y-%m-%d %H:%i')"}),order:"p.id DESC"},
 stockmovement:{label:"Stock adjustments",page:"products",icon:"box",allow:u=>managers.includes(role(u)),from:"stock_adjustments a LEFT JOIN products p ON p.id=a.product_id AND p.branch_id=a.branch_id",id:"a.id",scope:"a.branch_id=?",title:"COALESCE(p.name,CONCAT('Stock adjustment #',a.id))",subtitle:"CONCAT_WS(' · ',a.movement_type,a.reference_number,DATE_FORMAT(a.adjusted_at,'%Y-%m-%d'))",search:["p.name","p.barcode","a.movement_type","a.reference_number","DATE_FORMAT(a.adjusted_at,'%Y-%m-%d')"],target:"a.product_id",fields:()=>({"Movement":"a.movement_type","Quantity":"a.quantity","Previous stock":"a.old_quantity","New stock":"a.new_quantity","Reference":"a.reference_number","Date":"DATE_FORMAT(a.adjusted_at,'%Y-%m-%d')"}),order:"a.id DESC"},
 expense:{label:"Expenses",page:"expenses",icon:"wallet",allow:u=>managers.includes(role(u)),from:"expenses e LEFT JOIN users u ON u.id=e.recorded_by",id:"e.id",scope:u=>"e.branch_id=? AND e.is_reversal=0"+(role(u)==="admin"?"":" AND e.is_voided=0"),title:"COALESCE(NULLIF(e.description,''),e.category)",subtitle:"CONCAT_WS(' · ',e.category,DATE_FORMAT(e.expense_date,'%Y-%m-%d'))",search:["e.category","e.description","u.full_name","DATE_FORMAT(e.expense_date,'%Y-%m-%d')"],fields:()=>({"Category":"e.category","Date":"DATE_FORMAT(e.expense_date,'%Y-%m-%d')","Amount (GHS)":"e.amount","Payment":"e.payment_method","Recorded by":"u.full_name","Status":"CASE WHEN e.is_voided=1 THEN 'voided' ELSE 'recorded' END"}),order:"e.expense_date DESC,e.id DESC"},
 supplier:{label:"Suppliers",page:"purchases",icon:"truck",allow:purchaseRead,from:"suppliers s",id:"s.id",scope:"s.branch_id=? AND s.is_active=TRUE",title:"s.name",subtitle:"CONCAT_WS(' · ',NULLIF(s.contact_person,''),NULLIF(s.phone,''))",search:["s.name","s.contact_person","s.phone","s.email","s.address"],fields:()=>({"Contact":"s.contact_person","Phone":"s.phone","Email":"s.email","Address":"s.address"}),order:"s.name ASC,s.id ASC"},
 purchase:{label:"Purchases",page:"purchases",icon:"truck",allow:purchaseRead,from:"purchases p LEFT JOIN suppliers s ON s.id=p.supplier_id AND s.branch_id=p.branch_id",id:"p.id",scope:"p.branch_id=?",title:"COALESCE(NULLIF(p.invoice_number,''),CONCAT('Purchase #',p.id))",subtitle:"CONCAT_WS(' · ',s.name,DATE_FORMAT(p.purchase_date,'%Y-%m-%d'))",search:["p.invoice_number","s.name","p.payment_status","DATE_FORMAT(p.purchase_date,'%Y-%m-%d')"],fields:u=>({"Supplier":"s.name","Date":"DATE_FORMAT(p.purchase_date,'%Y-%m-%d')","Status":"p.payment_status",...purchaseFields(u)}),order:"p.id DESC"},
 supplierpayment:{label:"Supplier payments",page:"purchases",icon:"wallet",allow:u=>role(u)==="admin",from:"purchase_payments x JOIN purchases p ON p.id=x.purchase_id AND p.branch_id=x.branch_id LEFT JOIN suppliers s ON s.id=p.supplier_id AND s.branch_id=p.branch_id",id:"x.id",scope:"x.branch_id=?",title:"CONCAT('Payment · ',COALESCE(s.name,p.invoice_number,CONCAT('Purchase #',p.id)))",subtitle:"CONCAT_WS(' · ',p.invoice_number,x.payment_method,DATE_FORMAT(x.paid_at,'%Y-%m-%d'))",search:["s.name","p.invoice_number","x.payment_method","DATE_FORMAT(x.paid_at,'%Y-%m-%d')"],target:"p.id",fields:()=>({"Invoice":"p.invoice_number","Supplier":"s.name","Amount (GHS)":"x.amount","Method":"x.payment_method","Date":"DATE_FORMAT(x.paid_at,'%Y-%m-%d %H:%i')"}),order:"x.id DESC"},
 return:{label:"Returns",page:"returns",icon:"return",allow:u=>readers.includes(role(u)),from:"returns r LEFT JOIN sales s ON s.id=r.sale_id AND s.branch_id=r.branch_id LEFT JOIN products p ON p.id=r.product_id AND p.branch_id=r.branch_id",id:"r.id",scope:"r.branch_id=?",title:"COALESCE(p.name,CONCAT('Return #',r.id))",subtitle:"CONCAT_WS(' · ',s.receipt_number,r.return_type,DATE_FORMAT(r.returned_at,'%Y-%m-%d'))",search:["p.name","s.receipt_number","s.customer_name","s.customer_phone","r.reason","r.return_type"],fields:()=>({"Receipt":"s.receipt_number","Customer":"s.customer_name","Quantity":"r.quantity","Return type":"r.return_type","Refund (GHS)":"r.refund_amount","Reason":"r.reason","Date":"DATE_FORMAT(r.returned_at,'%Y-%m-%d')"}),order:"r.id DESC"},
 transfer:{label:"Stock transfers",page:"stock-transfers",icon:"swap",allow:u=>managers.includes(role(u)),from:"stock_transfers t LEFT JOIN branches f ON f.id=t.from_branch_id LEFT JOIN branches b ON b.id=t.to_branch_id",id:"t.id",scope:"(t.from_branch_id=? OR t.to_branch_id=?)",scopeParams:b=>[b,b],title:"t.transfer_number",subtitle:"CONCAT_WS(' → ',f.name,b.name)",search:["t.transfer_number","f.name","b.name","t.status"],fields:()=>({"From branch":"f.name","To branch":"b.name","Status":"t.status"}),order:"t.id DESC"},
 count:{label:"Stock counts",page:"stock-count",icon:"check",allow:u=>COUNT_ROLES.includes(role(u))&&permission(u,COUNT_PERMISSION),from:"spare_parts_blind_counts c",id:"c.id",scope:"c.branch_id=? AND (c.created_by=? OR (c.status IN ('submitted','reviewed') AND EXISTS (SELECT 1 FROM spare_parts_blind_count_shares sh WHERE sh.count_id=c.id AND sh.viewer_id=? AND sh.revoked_at IS NULL)))",scopeParams:(b,u)=>[b,u.id,u.id],title:"c.title",subtitle:"CONCAT_WS(' · ',c.status,DATE_FORMAT(c.created_at,'%Y-%m-%d'))",search:["c.title","c.status","DATE_FORMAT(c.created_at,'%Y-%m-%d')"],fields:()=>({"Status":"c.status","Created":"DATE_FORMAT(c.created_at,'%Y-%m-%d')"}),order:"c.id DESC"},
 closing:{label:"Daily closings",page:"daily-closing",icon:"check",allow:closingRead,from:"daily_closings c",id:"c.id",scope:"c.branch_id=?",title:"CONCAT('Closing · ',DATE_FORMAT(c.closing_date,'%Y-%m-%d'))",subtitle:"c.verification_status",search:["DATE_FORMAT(c.closing_date,'%Y-%m-%d')","c.verification_status"],target:"DATE_FORMAT(c.closing_date,'%Y-%m-%d')",fields:()=>({"Date":"DATE_FORMAT(c.closing_date,'%Y-%m-%d')","Status":"c.verification_status"}),order:"c.closing_date DESC,c.id DESC"},
 sms:{label:"SMS history",page:"sms",icon:"message",allow:u=>managers.includes(role(u)),from:"sms_log s",id:"s.id",scope:"s.branch_id=? AND s.archived_at IS NULL AND s.sms_type<>'security_alert' AND COALESCE(s.source_reference,'') NOT REGEXP 'staff-account|invitation|otp|authenticator' AND COALESCE(s.message,'') NOT REGEXP 'one.time (code|password)|verification code|authenticator|temporary password|OTP'",title:"CONCAT('SMS to ',s.recipient_phone)",subtitle:"CONCAT_WS(' · ',s.sms_type,s.status,DATE_FORMAT(s.created_at,'%Y-%m-%d'))",search:["s.recipient_phone","s.message","s.source_reference","s.status"],fields:()=>({"Recipient":"s.recipient_phone","Message":"s.message","Delivery status":"s.status","Date":"DATE_FORMAT(s.created_at,'%Y-%m-%d %H:%i')","Reference":"s.source_reference"}),order:"s.id DESC"},
 staff:{label:"Staff",page:"users-settings",icon:"users",allow:async u=>role(u)==="admin"&&await canAccessSparePartsUserSettings(u),from:"users u",id:"u.id",scope:"(u.primary_workspace_code='spare_parts' OR (u.role='admin' AND u.category_assignment_status='system_admin')) AND (u.default_branch_id=? OR u.can_access_all_branches=1 OR EXISTS(SELECT 1 FROM user_branch_access ba WHERE ba.user_id=u.id AND ba.branch_id=? AND ba.can_access=1))",scopeParams:b=>[b,b],title:"u.full_name",subtitle:"CONCAT_WS(' · ',u.username,u.role)",search:["u.full_name","u.username","u.role","u.phone"],fields:()=>({"Username":"u.username","Role":"u.role","Phone":"u.phone","Active":"CASE WHEN u.is_active=1 THEN 'Yes' ELSE 'No' END"}),order:"u.full_name ASC,u.id ASC"},
 activity:{label:"Activity log",page:"activity-log",icon:"history",allow:async u=>{if(!permission(u,"audit.view"))return false;if(role(u)!=="admin"||isOriginalSystemAdministrator(u))return true;const verified=await loadUser(u.id);return Boolean(verified&&await hasDelegatedCapability(verified,"audit_view"));},from:"activity_log a LEFT JOIN users u ON u.id=a.user_id",id:"a.id",scope:"a.branch_id=? AND (a.workspace_code IS NULL OR a.workspace_code='spare_parts')",title:"a.action",subtitle:"CONCAT_WS(' · ',u.full_name,DATE_FORMAT(a.created_at,'%Y-%m-%d %H:%i'))",search:["a.action","a.request_id","a.entity_type","a.entity_id","u.full_name","u.username"],fields:()=>({"User":"u.full_name","Date":"DATE_FORMAT(a.created_at,'%Y-%m-%d %H:%i')","Entity":"a.entity_type","Reference":"a.entity_id","Outcome":"a.outcome","Request ID":"a.request_id"}),order:"a.id DESC"}
};
const escapeLike=s=>"%"+s.replace(/[!%_]/g,c=>"!"+c)+"%";
const validId=s=>/^[1-9]\d{0,14}$/.test(String(s));
function stringify(v){return v==null?null:String(v).slice(0,500);}
function queryFor(kind,user,branch,{q="",id=null,limit=8}={}){
 const spec=specs[kind];const fields=spec.fields(user);const params=spec.scopeParams?spec.scopeParams(branch,user):[branch];
 let where=typeof spec.scope==="function"?spec.scope(user):spec.scope;
 if(id!==null){where+=" AND "+spec.id+"=?";params.push(Number(id));}
 else{
  const terms=q.split(/\s+/).filter(Boolean).slice(0,6);
  for(const term of terms){
   const columns=[...spec.search,...(validId(term)?["CAST("+spec.id+" AS CHAR)"]:[])];
   const parts=columns.map(c=>c+" LIKE ? ESCAPE '!'");
   params.push(...columns.map(()=>escapeLike(term)));
   if(kind==="sale"){parts.push("EXISTS (SELECT 1 FROM sale_items i WHERE i.sale_id=s.id AND i.product_name LIKE ? ESCAPE '!')");params.push(escapeLike(term));}
   where+=" AND ("+parts.join(" OR ")+")";
  }
 }
 const select=[spec.id+" AS record_id",spec.title+" AS title",spec.subtitle+" AS subtitle",...(spec.target?[spec.target+" AS target"]:[]),...Object.values(fields).map((v,i)=>v+" AS field_"+i)];
 return {sql:"SELECT "+select.join(",")+" FROM "+spec.from+" WHERE "+where+" ORDER BY "+spec.order+" LIMIT ?",params:[...params,limit],fields};
}
async function find(db,kind,user,branch,options){
 const spec=specs[kind],query=queryFor(kind,user,branch,options);
 const [rows]=await db.query({sql:query.sql,timeout:5000},query.params);
 return rows.map(row=>({kind,id:String(row.record_id),page:spec.page,icon:spec.icon,category:spec.label,title:stringify(row.title)||spec.label+" #"+row.record_id,subtitle:stringify(row.subtitle)||"",target:stringify(row.target),fields:options.id!==undefined?Object.keys(query.fields).map((label,i)=>({label,value:stringify(row["field_"+i])})).filter(x=>x.value!==null&&x.value!==""):[]}));
}
function authenticated(req,res,next){if(!req.user||!Number.isSafeInteger(Number(req.user.branch_id))||Number(req.user.branch_id)<1||!Number(req.user.id))return res.status(403).json({message:"Select an authorised branch before searching."});res.set("Cache-Control","private, no-store");next();}
router.use(authenticated);
router.get("/",async(req,res)=>{
 const q=typeof req.query.q==="string"?req.query.q.trim().slice(0,120):"";
 if(q.length<2)return res.status(400).json({message:"Enter at least two characters."});
 const type=typeof req.query.type==="string"?req.query.type:"all";
 if(type!=="all"&&!Object.hasOwn(specs,type))return res.status(400).json({message:"Unknown search category."});
 const available=[],unavailable=[],results=[];
 // Limit concurrency and result sizes; errors are reported rather than presented
 // as an empty database. No write operation or history cache is involved.
 const kinds=Object.keys(specs);
 for(let i=0;i<kinds.length;i+=4)await Promise.all(kinds.slice(i,i+4).map(async kind=>{
  try{if(!await specs[kind].allow(req.user))return;available.push({kind,label:specs[kind].label});if(type!=="all"&&type!==kind)return;results.push(...await find(pool,kind,req.user,Number(req.user.branch_id),{q,limit:type==="all"?8:30}));}
  catch(e){unavailable.push(kind);console.warn("Evans search category unavailable:",kind,e.code||e.name);}
 }));
 const order=new Map(kinds.map((k,i)=>[k,i]));results.sort((a,b)=>order.get(a.kind)-order.get(b.kind));available.sort((a,b)=>order.get(a.kind)-order.get(b.kind));
 res.json({results,categories:available,unavailable});
});
router.get("/:kind/:id",async(req,res)=>{
 const {kind,id}=req.params;
 try{if(!Object.hasOwn(specs,kind)||!validId(id)||!await specs[kind].allow(req.user))return res.status(404).json({message:"Record not found or not accessible."});
 const rows=await find(pool,kind,req.user,Number(req.user.branch_id),{id,limit:1});
 if(!rows.length)return res.status(404).json({message:"Record not found or not accessible in this branch."});
 return res.json({record:rows[0]});
 }catch(e){console.warn("Evans record lookup:",kind,e.code||e.name);return res.status(503).json({message:"Record lookup is temporarily unavailable."});}
});
module.exports=router;module.exports.__private={specs,queryFor,find,escapeLike,validId};
