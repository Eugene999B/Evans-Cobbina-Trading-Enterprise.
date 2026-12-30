const test=require("node:test"),assert=require("node:assert/strict");
const {productUnits,sameUnits,nameWithUnit}=require("../services/evansStockUnits");
const {publicFeedback}=require("../security/evansFeedback");
const {seedEvansDemo}=require("../scripts/evansDemoSeed");
test("stock units and packages retain exact base counts",()=>{assert.deepEqual(productUnits({stock_unit:"cm",pack_label:"box",pack_size:100}),{stock_unit:"cm",pack_label:"box",pack_size:100});assert.equal(productUnits({stock_unit:"foo"}),null);assert.equal(productUnits({pack_label:"box",pack_size:1}),null);assert.equal(sameUnits({stock_unit:"cm"},{stock_unit:"m"}),false);assert.equal(nameWithUnit({name:"Hose",stock_unit:"cm"}),"Hose (cm)")});
test("friendly and secure feedback",()=>{assert.match(publicFeedback(401,{message:"Incorrect password."},"POST","/api/auth/login"),/Incorrect username/);assert.equal(publicFeedback(401,{message:"Current password is incorrect.",code:"CURRENT_PASSWORD_INCORRECT"},"POST","/api/auth/change-password"),"Current password is incorrect.");assert.doesNotMatch(publicFeedback(400,{message:"SELECT password_hash FROM users"}),/password_hash/);assert.match(publicFeedback(500,{message:"raw database error"},"POST"),/could not confirm/);assert.equal(publicFeedback(400,{message:"Choose a valid quantity."}),"Choose a valid quantity.")});
test("seed fixture balances, exact base quantities, no outbound messages and one-time transaction",async()=>{const rows={},updates=[],keys=["demo_admin","demo_manager","demo_cashier","demo_cashier_b","demo_auditor","demo_staff"],hashes=Object.fromEntries(keys.map(k=>[k,"$2b$12$"+"A".repeat(53)]));let id=10,committed=false,rollback=false;
const c={beginTransaction:async()=>{},commit:async()=>{committed=true},rollback:async()=>{rollback=true},query:async(q,p=[])=>{
 if(q.startsWith("SELECT DATABASE"))return [[{name:"evans_business"}]];
 if(q.includes("FROM evans_bootstrap_progress"))return [[{n:0}]];
 if(q.includes("FROM branches WHERE"))return [[{id:1,code:"TAKYIKROM",name:"Takyikrom"},{id:2,code:"BESEASE",name:"Besease"}]];
 if(q.includes("FROM users WHERE id=1"))return [[{id:1}]];
 if(q.includes("FROM business_units"))return [[{id:1}]];
 if(q.includes("FROM users WHERE username IN")||q.startsWith("SELECT (SELECT COUNT"))return [[{n:0}]];
 if(q.startsWith("SELECT DATE_FORMAT"))return [[{d:"2026-12-29",prior:"2026-12-28"}]];
 if(q.startsWith("SELECT name FROM customers"))return [[{name:"[DEMO] Customer"}]];
 if(q.startsWith("UPDATE products")){updates.push(p);const prod=rows.products.find(r=>r.id===p[1]);assert.ok(prod.quantity>=p[0]);prod.quantity-=p[0];return [{affectedRows:1}]}
 const m=q.match(/^INSERT INTO (\w+) \((.+)\) VALUES/);assert.ok(m,q);const row={id:++id,...Object.fromEntries(m[2].split(",").map((k,i)=>[k,p[i]]))};(rows[m[1]]??=[]).push(row);return [{insertId:row.id}];
 }};
 await seedEvansDemo(c,{EVANS_DEMO_ACCOUNT_HASHES:JSON.stringify(hashes),EVANS_RAILWAY_ONLY:"true",RAILWAY_PROJECT_ID:"19f299f3-2987-4a59-9548-48b99e7a269d",DB_NAME:"evans_business"});
 assert.ok(committed&&!rollback);assert.equal(rows.users.length,6);assert.ok(rows.users.every(u=>u.must_change_password===1&&!u.phone));assert.equal(rows.products.length,16);assert.equal(rows.sales.length,16);assert.equal(rows.debts.length,4);assert.equal(rows.daily_closings.length,2);assert.equal(rows.treasury_accounts.length,4);assert.equal(rows.sms_log,undefined);
 for(const close of rows.daily_closings){const sales=rows.sales.filter(s=>s.branch_id===close.branch_id),sum=sales.reduce((n,s)=>n+s.total,0);assert.equal(close.sales_total,sum);assert.equal(close.expected_total,close.total_counted);assert.equal(close.expected_total,close.sales_received-close.expenses_total);}
 for(const item of rows.sale_items){assert.equal(item.line_total,Math.round(item.quantity*item.unit_price*100)/100);const p=rows.products.find(p=>p.id===item.product_id);assert.equal(p.quantity,rows.purchase_items.find(i=>i.product_id===p.id).quantity-item.quantity)}
});
