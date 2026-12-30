"use strict";
// Explicitly enabled only for Evans' test business. No SMS, provider calls,
// deletes, or changes to existing records. All inserted entities are fictional.
const MARKER="evans_demo_fixture_20261230_v1";
const roles=[["demo_admin","Administrator","admin",0,true],["demo_manager","Branch Manager","manager",0,true],["demo_cashier","Cashier Takyikrom","cashier",0,false],["demo_cashier_b","Cashier Besease","cashier",1,false],["demo_auditor","Accounts Auditor","auditor",0,true],["demo_staff","Stock Assistant","staff",1,false]];
const products=[
 ["Hydraulic hose 1/2 inch","Hydraulics","cm",null,1,3,5,2400,400],
 ["Excavator bucket teeth","Excavator parts","piece","box",6,70,110,60,12],
 ["Truck tyre 12.00R20","Tyres","piece",null,1,1950,2450,18,4],
 ["Oil filter cartridge","Filters","piece","box",12,40,65,120,24],
 ["12 mm reinforcing rod","Iron rods","piece","bundle",10,82,110,100,20],
 ["Lubricant 20 litre drum","Lubricants","piece",null,1,420,560,20,5],
 ["Heavy duty grease","Lubricants","g",null,1,0.09,0.15,10000,2000],
 ["Excavator seal kit","Hydraulics","piece","pack",4,140,220,8,8],
];
const label=(p)=>p[0]+" [DEMO]"+(p[2]==="piece"?"":" ("+p[2]+")");
async function insert(c,table,row){const keys=Object.keys(row);const [r]=await c.query("INSERT INTO "+table+" ("+keys.join(",")+") VALUES ("+keys.map(()=>"?").join(",")+")",Object.values(row));return r.insertId;}
const num=v=>Math.round(v*100)/100;
async function seedEvansDemo(c,env=process.env){
 const raw=env.EVANS_DEMO_ACCOUNT_HASHES;if(!raw)return;
 if(env.EVANS_RAILWAY_ONLY!=="true"||env.RAILWAY_PROJECT_ID!=="19f299f3-2987-4a59-9548-48b99e7a269d"||env.DB_NAME!=="evans_business")throw Error("Demo seed refused outside Evans.");
 const [[db]]=await c.query("SELECT DATABASE() AS name");if(db.name!=="evans_business")throw Error("Demo seed wrong database.");
 const hashes=JSON.parse(raw);for(const [u] of roles)if(!/^\$2[aby]\$12\$[./A-Za-z0-9]{53}$/.test(hashes[u]||""))throw Error("Demo account hash is invalid.");
 await c.beginTransaction();
 try{
 const [[done]]=await c.query("SELECT COUNT(*) n FROM evans_bootstrap_progress WHERE filename=? FOR UPDATE",[MARKER]);if(Number(done.n)){
  const refresh="evans_demo_password_handover_v2";
  if(env.EVANS_DEMO_HANDOVER===refresh){
   const [[prior]]=await c.query("SELECT COUNT(*) n FROM evans_bootstrap_progress WHERE filename=? FOR UPDATE",[refresh]);
   if(!Number(prior.n)){
    for(const [username,name,role] of roles){
     const [[u]]=await c.query("SELECT id FROM users WHERE username=? AND full_name=? AND role=? AND phone IS NULL AND id<>1 AND is_active=1 FOR UPDATE",[username,"[DEMO] "+name,role]);
     if(!u)throw Error("Demo account identity changed; refusing password refresh.");
     const [updated]=await c.query("UPDATE users SET password_hash=?,must_change_password=1,password_changed_at=NULL,failed_login_attempts=0,locked_until=NULL,token_version=token_version+1 WHERE id=? AND username=?",[hashes[username],u.id,username]);
     if(updated.affectedRows!==1)throw Error("Demo account update did not match.");
     await c.query("UPDATE auth_sessions SET revoked_at=COALESCE(revoked_at,UTC_TIMESTAMP()),revocation_reason=COALESCE(revocation_reason,'demo_password_handover') WHERE user_id=?",[u.id]);
    }
    await insert(c,"evans_bootstrap_progress",{filename:refresh});
    console.log("Evans demo handover: six test account passwords refreshed; original admin untouched.");
   }
  }
  await c.commit();console.log("Evans demo dataset already inserted; no replay.");return;
 }
 const [branches]=await c.query("SELECT id,code,name FROM branches WHERE is_active=1 ORDER BY (code='TAKYIKROM') DESC,id FOR UPDATE");
 if(branches.length!==2||branches[0].code!=="TAKYIKROM"||branches[1].code!=="BESEASE")throw Error("Demo seed expected the two Evans branches.");
 const [[owner]]=await c.query("SELECT id FROM users WHERE id=1 AND username='admin' AND role='admin'");if(!owner)throw Error("Original admin missing.");
 const [[unit]]=await c.query("SELECT id FROM business_units WHERE code='spare_parts' AND is_enabled=1");
 const [[conflict]]=await c.query("SELECT COUNT(*) n FROM users WHERE username IN (?)",[roles.map(r=>r[0])]);if(Number(conflict.n))throw Error("Demo account names already present; refusing to modify existing users.");
 const ids={};
 for(const [username,name,role,branch,all] of roles){
  const id=await insert(c,"users",{full_name:"[DEMO] "+name,username,password_hash:hashes[username],role,default_branch_id:branches[branch].id,can_access_all_branches:all?1:0,is_active:1,must_change_password:1,created_by:1,primary_workspace_code:"spare_parts",category_assignment_status:"assigned",category_assignment_reviewed_at:new Date(),category_assignment_reviewed_by:1});ids[username]=id;
  for(const b of branches.filter(b=>all||b.id===branches[branch].id))await insert(c,"user_branch_access",{user_id:id,branch_id:b.id,access_role:role,is_primary:b.id===branches[branch].id?1:0,can_access:1});
  await insert(c,"user_business_access",{user_id:id,business_unit_id:unit.id,access_role:role,can_access:1,is_default:1,created_by:1});
  await insert(c,"evans_staff_profiles",{user_id:id,job_title:name,department:role==="auditor"?"Finance":role==="cashier"?"Sales":role==="staff"?"Inventory":"Administration",employment_start:"2026-12-01",notes:"Fictional test employee; no real personal or phone information.",updated_by:1});
 }
 // Avoid existing business days, including existing closing records.
 const [dates]=await c.query("SELECT DATE_FORMAT(DATE_SUB(UTC_DATE(),INTERVAL 1 DAY),'%Y-%m-%d') d, DATE_FORMAT(DATE_SUB(UTC_DATE(),INTERVAL 2 DAY),'%Y-%m-%d') prior");
 const date=dates[0].d;
 let counters={products:0,sales:0,debts:0,expenses:0,purchases:0,closings:0,registers:0,movements:0,returns:0};
 for(let bi=0;bi<branches.length;bi++){
  const branch=branches[bi],b=branch.id,staff=ids[bi?"demo_cashier_b":"demo_cashier"],prefix="DEMO-EVS-"+branch.code+"-";
  let day=null,prior=null;
  for(let offset=0;offset<21&&!day;offset++){const candidate=new Date(Date.parse(date+"T00:00:00Z")-offset*86400000).toISOString().slice(0,10),previous=new Date(Date.parse(candidate+"T00:00:00Z")-86400000).toISOString().slice(0,10);
  const [[used]]=await c.query("SELECT (SELECT COUNT(*) FROM sales WHERE branch_id=? AND DATE(created_at) IN (?,?))+(SELECT COUNT(*) FROM daily_closings WHERE branch_id=? AND closing_date IN (?,?))+(SELECT COUNT(*) FROM expenses WHERE branch_id=? AND expense_date IN (?,?))+(SELECT COUNT(*) FROM debt_payments WHERE branch_id=? AND DATE(paid_at) IN (?,?))+(SELECT COUNT(*) FROM returns WHERE branch_id=? AND DATE(returned_at) IN (?,?)) AS n",[b,candidate,previous,b,candidate,previous,b,candidate,previous,b,candidate,previous,b,candidate,previous]);
  if(!Number(used.n)){day=candidate;prior=previous;}
  }
  if(!day)throw Error("No unused test period found in the last three weeks; no records inserted.");
  const canClose=true;
  const supplier=await insert(c,"suppliers",{branch_id:b,name:"[DEMO] Industrial Supplies",contact_person:"Fictional supplier"});
  const customerIds=[];for(const n of ["Amoako Civil Works","Golden Ridge Equipment","Besease Road Services","Takyikrom Workshop"])customerIds.push(await insert(c,"customers",{branch_id:b,name:"[DEMO] "+n,location:"Fictional test record"}));
  const items=[];for(let i=0;i<products.length;i++){const p=products[i],qty=p[7]+(bi&&i!==7?p[4]:0);const id=await insert(c,"products",{branch_id:b,name:p[0]+" [DEMO]",category:p[1],cost_price:p[5],selling_price:p[6],quantity:qty,low_stock_threshold:p[8],barcode:prefix+"P"+i,is_active:1,created_by:ids.demo_manager,stock_unit:p[2],pack_label:p[3],pack_size:p[4]});items.push({id,p,qty});counters.products++}
  const total=num(items.reduce((s,i)=>s+i.qty*i.p[5],0));
  const purchase=await insert(c,"purchases",{branch_id:b,supplier_id:supplier,invoice_number:prefix+"PUR-001",purchase_date:prior,total_cost:total,total_amount:total,amount_paid:0,balance:total,payment_status:"unpaid",notes:"[DEMO] Opening stock acquired on supplier credit.",created_by:ids.demo_manager,created_at:prior+" 09:00:00"});counters.purchases++;
  for(const {id,p,qty} of items)await insert(c,"purchase_items",{purchase_id:purchase,product_id:id,product_name:label(p),quantity:qty,cost_price:p[5],line_total:num(qty*p[5])});
  let cash=0,momo=0,bank=0,credit=0,received=0,salesTotal=0;
  const transactions=[{i:0,q:125,type:"cash"},{i:1,q:3,type:"cash"},{i:3,q:12,type:"momo"},{i:2,q:1,type:"bank"},{i:4,q:10,type:"credit"},{i:5,q:1,type:"credit"},{i:6,q:500,type:"cash"},{i:7,q:1,type:"cash"}];
  for(let j=0;j<transactions.length;j++){const t=transactions[j],item=items[t.i],p=item.p;const total=num(t.q*p[6]),paid=t.type==="credit"?0:total,customerId=customerIds[j%4],[[customer]]=await c.query("SELECT name FROM customers WHERE id=?",[customerId]);const sale=await insert(c,"sales",{branch_id:b,receipt_number:prefix+"S"+String(j+1).padStart(3,"0"),customer_id:customerId,customer_name:customer.name,staff_id:staff,subtotal:total,total,payment_type:t.type,amount_tendered:paid,amount_paid:paid,balance:total-paid,created_at:day+" "+String(9+Math.floor(j/2)).padStart(2,"0")+":00:00"});counters.sales++;
   await insert(c,"sale_items",{sale_id:sale,product_id:item.id,product_name:label(p),quantity:t.q,unit_price:p[6],line_total:total,cost_price_at_sale:p[5]});
   const [changed]=await c.query("UPDATE products SET quantity=quantity-? WHERE id=? AND branch_id=? AND quantity>=?",[t.q,item.id,b,t.q]);if(changed.affectedRows!==1)throw Error("Demo stock underflow.");
   if(paid){await insert(c,"sale_payment_allocations",{branch_id:b,sale_id:sale,payment_channel:t.type,amount:paid,recorded_by:staff,created_at:day+" 13:00:00"});if(t.type==="cash")cash+=paid;if(t.type==="momo")momo+=paid;if(t.type==="bank")bank+=paid;received+=paid;}
   else {credit+=total;await insert(c,"debts",{branch_id:b,sale_id:sale,customer_id:customerId,customer_name:customer.name,amount_owed:total,balance:total,status:"unpaid",due_date:new Date(Date.now()+7*86400000).toISOString().slice(0,10),created_at:day+" 13:00:00"});counters.debts++}
   salesTotal+=total;
  }
  const expenses=[["[DEMO] Transport",40],["[DEMO] Shop supplies",25],["[DEMO] Loading",35]];for(const [category,amount] of expenses){await insert(c,"expenses",{branch_id:b,category,amount,payment_method:"cash",description:"Fictional operating expense for testing.",expense_date:day,recorded_by:staff,funding_source:"today_sales_receipts",affects_daily_closing:1,created_at:day+" 14:00:00"});counters.expenses++}
  const expenseTotal=expenses.reduce((s,e)=>s+e[1],0);
  // Internal registers represent separate fictional provider records, not double posting sales.
  for(const [kind,opening,amount] of [["bank",2000,bank],["momo",250,momo]]){const acct=await insert(c,"treasury_accounts",{branch_id:b,kind,provider:"[DEMO] Test "+kind,provider_key:"demo-test-"+kind,account_name:"[DEMO] "+branch.name+" "+kind,account_last4:kind==="bank"?"0001":"0002",opening_date:prior,opening_balance:opening,opening_reference:prefix+"OPEN-"+kind,created_by:ids.demo_manager});counters.registers++;
   await insert(c,"treasury_movements",{branch_id:b,account_id:acct,transaction_date:day,direction:"in",transaction_type:kind==="bank"?"deposit":"cash_in",amount,reference:prefix+kind+"-001",reference_key:prefix+kind+"-001",counterparty:"[DEMO] Customer payments",narration:"Fictional provider evidence for sample sales",provider_balance_before:opening,provider_balance_after:opening+amount,recorded_by:staff,recorded_by_name:"[DEMO] Cashier",status:"recorded"});counters.movements++;
  }
  if(canClose){const expectedCash=num(cash-expenseTotal),expectedTotal=num(expectedCash+momo+bank);const closingId=await insert(c,"daily_closings",{branch_id:b,closing_date:day,sales_count:transactions.length,sales_total:num(salesTotal),sales_received:num(received),cash_sales:num(cash),momo_sales:num(momo),bank_sales:num(bank),credit_sales_total:num(credit),expenses_count:expenses.length,expenses_total:expenseTotal,expected_cash:expectedCash,expected_momo:num(momo),expected_bank:num(bank),expected_total:expectedTotal,cash_counted:expectedCash,momo_counted:num(momo),bank_counted:num(bank),total_counted:expectedTotal,difference_total:0,counted_confirmed:1,notes:"[DEMO] Balanced sample closing. Not real cash.",closed_by:staff,verification_status:"submitted",closed_at:day+" 18:00:00"});const snapshot=JSON.stringify({cash:expectedCash,momo:num(momo),bank:num(bank),other:0,total:expectedTotal});await insert(c,"daily_closing_revisions",{daily_closing_id:closingId,branch_id:b,closing_date:day,revision_number:1,revision_type:"original",reason:"[DEMO] Initial sample closing.",expected_snapshot_json:snapshot,counted_snapshot_json:snapshot,difference_total:0,changed_by:staff});counters.closings++}
  await insert(c,"activity_log",{branch_id:b,user_id:1,action:"EVANS_DEMO_DATA_SEEDED",details:"Fictional records for testing only; no outbound messages or provider communications.",workspace_code:"spare_parts",outcome:"success",severity:"info"});
 }
 await insert(c,"evans_bootstrap_progress",{filename:MARKER});await c.commit();
 console.log("Evans demo fixture committed: "+JSON.stringify({...counters,users:roles.length,customers:8,suppliers:2}));
 }catch(e){await c.rollback();throw e;}
}
module.exports={seedEvansDemo};
