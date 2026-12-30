"use strict";
const F=require("./evansFinance");
const cents=v=>{const n=Number(v??0);if(!Number.isFinite(n))throw F.error("Invalid ledger amount",500);return Math.round(n*100)};
const amount=c=>c/100;
const sum=(rows,fn)=>rows.reduce((n,r)=>n+fn(r),0);
const number=v=>Number(v??0);
const displayType=t=>({asset:"Assets",liability:"Liabilities",equity:"Equity",income:"Income",expense:"Expenses"}[t]||t);
const metric=(label,value,unit="GHS")=>({label,value:unit==="GHS"?amount(value):value,unit});
function financialModel(accounts){
 const entries=accounts.map(a=>({...a,dc:cents(a.debit),cc:cents(a.credit),pd:cents(a.period_debit),pc:cents(a.period_credit)}));
 const group=t=>entries.filter(a=>a.type===t),balance=a=>a.dc-a.cc,period=a=>a.pc-a.pd;
 const revenue=sum(group("income"),period),cogs=-sum(entries.filter(a=>a.code==="5000"),period),expenses=-sum(group("expense"),period),gross=revenue-cogs,net=revenue-expenses;
 const assets=sum(group("asset"),balance),liabilities=-sum(group("liability"),balance),equity=-sum(group("equity"),balance),earnings=sum(entries.filter(a=>["income","expense"].includes(a.type)),a=>-balance(a));
 const opening=sum(entries,a=>(a.dc-a.pd)-(a.cc-a.pc)),debit=sum(entries,a=>Math.max(balance(a),0)),credit=sum(entries,a=>Math.max(-balance(a),0)),movementDebit=sum(entries,a=>a.pd),movementCredit=sum(entries,a=>a.pc);
 return {revenue:amount(revenue),cogs:amount(cogs),gross:amount(gross),operatingExpenses:amount(expenses-cogs),expenses:amount(expenses),profit:amount(net),assets:amount(assets),liabilities:amount(liabilities),capital:amount(equity),earnings:amount(earnings),equity:amount(equity+earnings),balanceDifference:amount(assets-liabilities-equity-earnings),trialDebit:amount(debit),trialCredit:amount(credit),trialDifference:amount(debit-credit),openingDifference:amount(opening),movementDebit:amount(movementDebit),movementCredit:amount(movementCredit),clearing:amount(sum(entries.filter(a=>a.code==="1090"),balance)),margin:revenue?Math.round(gross/revenue*10000)/100:null};
}
const titleByKind={overview:"Accounting control overview",journal:"General journal",trial:"Ledger balance check (Trial balance)",income:"Income statement",balance:"Balance sheet",operational:"Business activity — source evidence",sources:"Source-to-ledger review"};
const financeNote="Internal management accounts — posted journal entries only. Opening balances, settlement clearing and unposted source activity must be reconciled before treating these as complete financial statements.";
function buildFinanceReport(kind,r,{journals=[],sources=[],sourceKind,filters}={}){
 const m=r.metrics||financialModel(r.accounts),a=r.accounts,e=r.evidence||{},c=r.coverage||[];
 const G=v=>number(v),cash=v=>number(v),cols=(...x)=>x;
 let headers=[],rows=[],summary=[],chart=[],note=financeNote;
 const incomeRows=()=>a.filter(x=>x.type==="income").map(x=>[x.code,x.name,displayType(x.type),amount(cents(x.period_credit)-cents(x.period_debit))]);
 const expenseRows=()=>a.filter(x=>x.type==="expense").map(x=>[x.code,x.name,x.code==="5000"?"Cost of sales":"Operating expenses",amount(cents(x.period_debit)-cents(x.period_credit))]);
 if(kind==="overview"){
  headers=cols("Measure","Amount (GHS)");rows=[["Revenue",m.revenue],["Cost of sales",m.cogs],["Gross profit",m.gross],["Other operating expenses",m.operatingExpenses],["NET RESULT",m.profit],["Assets",m.assets],["Liabilities",m.liabilities],["Equity incl. cumulative earnings",m.equity],["Settlement clearing",m.clearing],["Ledger difference",m.trialDifference],["Balance sheet difference",m.balanceDifference]];
  summary=[metric("Posted revenue",cents(m.revenue)),metric("Net result",cents(m.profit)),metric("Closing assets",cents(m.assets)),metric("Open source records",c.reduce((n,x)=>n+G(x.pending)+G(x.draft)+G(x.manual)+G(x.reversed),0),"count")];chart=[["Revenue",m.revenue],["Cost of sales",m.cogs],["Operating expenses",m.operatingExpenses],["Net result",m.profit]];
 }else if(kind==="journal"){
  headers=cols("Reference","Date","Description","Account","Debit (GHS)","Credit (GHS)","Status","Prepared by");
  rows=journals.flatMap(j=>(j.lines||[]).map(l=>[j.reference,j.entry_date,j.description,l.account_code+" "+(F.chart[l.account_code]?.name||""),cash(l.debit),cash(l.credit),j.reversed?"reversed":j.status,j.preparer||"—"]));
  const p=journals.filter(j=>j.status==="posted"),draft=journals.filter(j=>j.status==="draft");
  summary=[metric("Entries",journals.length,"count"),metric("Drafts",draft.length,"count"),metric("Posted debits",sum(p,j=>sum(j.lines||[],l=>cents(l.debit)))),metric("Posted credits",sum(p,j=>sum(j.lines||[],l=>cents(l.credit))))];chart=[["Drafts",draft.length],["Posted",p.length],["Cancelled",journals.filter(j=>j.status==="cancelled").length]];
  note="Journal register includes selected draft, posted and cancelled entries. Only posted entries contribute to financial statements."+(filters?" Filters: "+filters:"");
 }else if(kind==="trial"){
  headers=cols("Code","Account","Group","Opening net (GHS)","Period debit (GHS)","Period credit (GHS)","Closing debit (GHS)","Closing credit (GHS)");
  rows=a.map(x=>{const b=cents(x.debit)-cents(x.credit);return [x.code,x.name,displayType(x.type),amount(b-cents(x.period_debit)+cents(x.period_credit)),cash(x.period_debit),cash(x.period_credit),amount(Math.max(0,b)),amount(Math.max(0,-b))]});
  rows.push(["TOTAL","","",m.openingDifference,m.movementDebit,m.movementCredit,m.trialDebit,m.trialCredit]);summary=[metric("Closing debit",cents(m.trialDebit)),metric("Closing credit",cents(m.trialCredit)),metric("Difference",cents(m.trialDifference)),metric("Period postings",cents(m.movementDebit))];chart=[["Closing debits",m.trialDebit],["Closing credits",m.trialCredit]];
  note="Opening net is debit less credit before the selected start date. Closing balances are cumulative through the selected end date. A balanced check proves arithmetic equality, not completeness. "+financeNote;
 }else if(kind==="income"){
  headers=cols("Code","Account / subtotal","Group","Amount (GHS)");
  rows=[...incomeRows(),["TOTAL","Revenue","",m.revenue],...expenseRows().filter(x=>x[0]==="5000"),["TOTAL","Gross profit","",m.gross],...expenseRows().filter(x=>x[0]!=="5000"),["TOTAL","Operating expenses","",m.operatingExpenses],["TOTAL","NET RESULT","",m.profit]];
  summary=[metric("Revenue",cents(m.revenue)),metric("Gross profit",cents(m.gross)),metric("Operating expenses",cents(m.operatingExpenses)),metric("Net result",cents(m.profit))];chart=[["Revenue",m.revenue],["Cost of sales",m.cogs],["Operating expenses",m.operatingExpenses],["Net result",m.profit]];
 }else if(kind==="balance"){
  headers=cols("Code","Account / subtotal","Group","Balance (GHS)");
  for(const t of ["asset","liability","equity"]){
   rows.push(...a.filter(x=>x.type===t).map(x=>[x.code,x.name,displayType(t),amount((t==="asset"?1:-1)*(cents(x.debit)-cents(x.credit)))]));
   if(t==="equity")rows.push(["","Cumulative earnings","Equity",m.earnings]);
   rows.push(["TOTAL","Total "+displayType(t).toLowerCase(),"",t==="asset"?m.assets:t==="liability"?m.liabilities:m.equity]);
  }
  rows.push(["TOTAL","Liabilities + equity","",amount(cents(m.liabilities)+cents(m.equity))],["CHECK","Accounting equation difference","",m.balanceDifference]);
  summary=[metric("Assets",cents(m.assets)),metric("Liabilities",cents(m.liabilities)),metric("Equity",cents(m.equity)),metric("Equation difference",cents(m.balanceDifference))];chart=[["Assets",m.assets],["Liabilities",m.liabilities],["Equity",m.equity]];
  note="Financial position as at "+r.to+" (cumulative; start date does not restrict opening balances). "+financeNote;
 }else if(kind==="operational"){
  headers=cols("Source measure","Value","Unit");rows=[["Completed non-void sale records",G(e.records),"Count"],["Gross recorded sales",G(e.sales),"GHS"],["Amount paid against these sales (current)",G(e.paid),"GHS"],["Unpaid on these sales (current)",G(e.balance),"GHS"],["Recorded expenses",G(e.expenses),"GHS"],["Recorded purchases",G(e.purchases),"GHS"],["Debt collections dated within period",G(e.collections),"GHS"],["Recorded refunds dated within period",G(e.refunds),"GHS"]];
  summary=[metric("Sales records",G(e.records),"count"),metric("Gross recorded sales",cents(e.sales)),metric("Outstanding on sales",cents(e.balance)),metric("Recorded expenses",cents(e.expenses))];chart=[["Recorded sales",G(e.sales)],["Purchases",G(e.purchases)],["Expenses",G(e.expenses)],["Refunds",G(e.refunds)]];
  note="Source records, not a reconciled ledger or cash-flow statement. Sale paid and outstanding figures reflect current balances on sales dated in the period; debt payments and refunds are dated independently.";
 }else if(kind==="sources"){
  headers=cols("Reference","Record date","Description","Amount (GHS)","Review status","Reason");
  rows=sources.map(x=>[x.reference,x.date,x.description||"—",G(x.amount),x.review_status||x.journal_status||"Pending",x.review_reason||""]);
  summary=[metric("Source records",sources.length,"count"),metric("Posted",sources.filter(x=>x.review_status==="Posted").length,"count"),metric("Draft",sources.filter(x=>x.review_status==="Draft").length,"count"),metric("Needs review",sources.filter(x=>!["Posted","Draft"].includes(x.review_status)).length,"count")];chart=summary.slice(1).map(x=>[x.label,x.value]);note="Source review for "+(sourceKind||"selected source")+(filters?" ("+filters+")":"")+". Drafts require approval. Reversed, returned, mismatched or incomplete records require manual reconciliation; no money or stock is moved here.";
 }else throw F.error("Select a valid financial report.");
 return {title:titleByKind[kind],headers,rows,summary,chart,chartUnit:["journal","sources"].includes(kind)?"count":"GHS",note,period:{from:r.from,to:r.to},coverage:c,kind};
}
module.exports={financialModel,buildFinanceReport,cents,amount,financeNote};
