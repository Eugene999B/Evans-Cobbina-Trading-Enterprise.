"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {calculateSettlement,validateFunding,createReplacementSale,quote}=require("../services/evansReturnSettlement");
const {computeMetrics,period}=require("../routes/evansBranchComparisonRoutes");
const {normalizeSaleForClosing}=require("../routes/dailyClosingRoutes")._test;
const {attachAdminPhone}=require("../scripts/evansAdminPhone");
const {pool}=require("../config/db");
test("cash refund is fully automatic; debt-first for partially paid sales",()=>{
 const q=calculateSettlement({value:500,debt:0,paidAvailable:500,outcome:"refund"});assert.equal(q.refund_amount,500);assert.equal(q.debt_reduction,0);
 const partial=calculateSettlement({value:500,debt:200,paidAvailable:300,outcome:"refund"});assert.equal(partial.debt_reduction,200);assert.equal(partial.refund_amount,300);
});
test("exchange cheaper, equal, dearer, full and partial credit",()=>{
 const base={value:500,debt:0,paidAvailable:500,outcome:"exchange"};
 assert.equal(calculateSettlement({...base,replacementTotal:350}).refund_amount,150);
 assert.equal(calculateSettlement({...base,replacementTotal:500}).refund_amount,0);
 let q=calculateSettlement({...base,replacementTotal:650});assert.deepEqual([q.additional_paid,q.new_credit,q.exchange_credit],[150,0,500]);
 q=calculateSettlement({...base,replacementTotal:650,extraMode:"credit"});assert.deepEqual([q.additional_paid,q.new_credit],[0,150]);
 q=calculateSettlement({...base,replacementTotal:650,extraMode:"partial",partial:40});assert.deepEqual([q.additional_paid,q.new_credit],[40,110]);
 assert.throws(()=>calculateSettlement({...base,replacementTotal:650,extraMode:"partial",partial:160}),/valid additional/);
});
test("no refund of unpaid money, no unaccounted paid stock-only return",()=>{
 assert.throws(()=>calculateSettlement({value:100,debt:0,paidAvailable:50,outcome:"refund"}),/paid balance/);
 assert.throws(()=>calculateSettlement({value:100,debt:50,paidAvailable:50,outcome:"stock_only"}),/paid customer value/);
 assert.equal(calculateSettlement({value:100,debt:100,paidAvailable:0,outcome:"stock_only"}).debt_reduction,100);
});
test("source evidence and precise refund funding",()=>{
 const q={refund_amount:20};assert.throws(()=>validateFunding(q,{}),/comes from/);
 assert.throws(()=>validateFunding(q,{funding_source:"prior_day_reserve"}),/reference/);
 assert.equal(validateFunding(q,{funding_source:"today_closing"}).funding_source,"today_closing");
 assert.equal(validateFunding(q,{funding_source:"treasury",funding_reference:"TR-1"}).funding_reference,"TR-1");
});
test("replacement receipt, real payment, debt and inventory are linked atomically by caller",async()=>{
 const calls=[];const db={async query(sql,params){calls.push({sql,params});if(sql.includes("INSERT INTO sales"))return [{insertId:42}];if(sql.includes("SELECT debt_reminder_days"))return [[{debt_reminder_days:10}]];return [{affectedRows:1}]}};
 const q={replacementPrivate:{id:9,name:"Bearing",quantity:2,unit_price:325,cost_price:200},sale:{customer_id:11,customer_name:"Test customer",customer_phone:"000"},replacement_total:650,exchange_credit:500,additional_paid:40,new_credit:110,additional_method:"cash"};
 assert.equal((await createReplacementSale(db,{branchId:2,userId:5,q,returnId:10})).id,42);
 assert.equal(calls[0].sql.match(/\?/g).length,calls[0].params.length);
 assert.deepEqual(calls.filter(c=>c.sql.includes("INSERT INTO sale_payment_allocations")).map(c=>c.params.slice(2,4)),[["other",500],["cash",40]]);
 assert.ok(calls.some(c=>c.sql.includes("INSERT INTO debts")&&c.params.includes(110)));
 assert.ok(calls.some(c=>c.sql.includes("UPDATE returns SET exchange_sale_id")&&c.params[0]===42));
});
test("exchange allowance never counts as new cash in closing",()=>{
 const x=normalizeSaleForClosing({payment_type:"mixed",total:650,amount_paid:540,balance:110,exchange_credit:500,allocation_count:2,allocation_cash:40,allocation_other:500});
 assert.equal(x.amount_paid,40);assert.equal(x.cash_received,40);assert.equal(x.other_received,0);assert.equal(x.balance,110);
});
test("profit uses historical cost and returned value, with missing evidence not reported as profit",()=>{
 const s={pretax_sales:1000,gross_sales:1000,historical_cost:600},r={returned_value:100,returned_pretax:100,return_cost:60},e={expenses:50};
 const m=computeMetrics(s,r,e,{},{},{},{});assert.equal(m.gross_profit,360);assert.equal(m.net_profit,310);
 assert.equal(computeMetrics({...s,missing_cost:1},r,e,{},{},{},{}).net_profit,null);assert.throws(()=>period("2026-02-30","2026-03-05"));
});
test("admin phone linkage is one-time and never overwrites another staff account",async()=>{
 const calls=[];const env={EVANS_RAILWAY_ONLY:"true",RAILWAY_PROJECT_ID:"19f299f3-2987-4a59-9548-48b99e7a269d",DB_NAME:"evans_business",EVANS_ADMIN_LOGIN_PHONE:"0240000000"};
 const mock=collision=>({beginTransaction:async()=>{},commit:async()=>calls.push("commit"),rollback:async()=>calls.push("rollback"),query:async(sql,p)=>{calls.push(sql);if(sql.includes("SELECT filename"))return [[]];if(sql.includes("SELECT id,username"))return [[{id:1,role:"admin",is_active:1,default_branch_id:1}]];if(sql.includes("SELECT id,phone"))return [collision?[{id:2,phone:"0240000000"}]:[]];if(sql.includes("SELECT login_phone_normalized"))return [[{login_phone_normalized:"+233240000000"}]];return [{affectedRows:1}]}});
 await attachAdminPhone(mock(false),env);assert.ok(calls.some(x=>x.startsWith("UPDATE users SET phone")));assert.equal(calls.at(-1),"commit");
 await assert.rejects(attachAdminPhone(mock(true),env),/already assigned/);assert.equal(calls.at(-1),"rollback");
});
test.after(()=>pool.end());
