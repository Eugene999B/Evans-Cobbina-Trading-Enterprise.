"use strict";
const F=require("./evansFinance");
const validSale="COALESCE(s.is_voided,0)=0 AND LOWER(COALESCE(s.sale_status,'completed')) NOT IN ('voided','cancelled','canceled')";
const specs={
 sale:{label:"Sales",sql:`SELECT s.id,s.receipt_number reference,DATE_FORMAT(s.created_at,'%Y-%m-%d') date,s.total amount,s.tax_amount,s.customer_name description,CASE WHEN NOT (${validSale}) THEN 'Sale was voided or cancelled — reconcile the linked journal' WHEN EXISTS(SELECT 1 FROM returns r WHERE r.branch_id=s.branch_id AND (r.sale_id=s.id OR r.exchange_sale_id=s.id)) THEN 'Return / exchange — reconcile original and replacement receipts, cash and credit together' WHEN NOT EXISTS(SELECT 1 FROM sale_items i WHERE i.sale_id=s.id) OR EXISTS(SELECT 1 FROM sale_items i WHERE i.sale_id=s.id AND (i.cost_price_at_sale IS NULL OR i.cost_price_at_sale<=0)) THEN 'Missing historical cost — review manually' ELSE '' END manual_reason FROM sales s WHERE s.branch_id=? AND s.created_at>=? AND s.created_at<DATE_ADD(?,INTERVAL 1 DAY) AND (${validSale} OR EXISTS(SELECT 1 FROM evans_finance_journals j WHERE j.branch_id=s.branch_id AND j.source_key=CONCAT('source-sale-',s.id) AND j.status IN ('draft','posted')))`},
 expense:{label:"Expenses",sql:`SELECT e.id,CONCAT('EXP-',e.id) reference,DATE_FORMAT(e.expense_date,'%Y-%m-%d') date,e.amount,0 tax_amount,e.category description,CASE WHEN COALESCE(e.is_voided,0)<>0 OR COALESCE(e.is_reversal,0)<>0 THEN 'Expense voided or reversed — reconcile linked journal' ELSE '' END manual_reason FROM expenses e WHERE e.branch_id=? AND e.expense_date BETWEEN ? AND ? AND ((COALESCE(e.is_voided,0)=0 AND COALESCE(e.is_reversal,0)=0) OR EXISTS(SELECT 1 FROM evans_finance_journals j WHERE j.branch_id=e.branch_id AND j.source_key=CONCAT('source-expense-',e.id) AND j.status IN ('draft','posted')))`},
 purchase:{label:"Purchases",sql:`SELECT id,CONCAT('PUR-',id) reference,DATE_FORMAT(purchase_date,'%Y-%m-%d') date,total_amount amount,0 tax_amount,'Inventory purchase' description,'' manual_reason FROM purchases WHERE branch_id=? AND purchase_date BETWEEN ? AND ?`},
 collection:{label:"Debt repayments",sql:`SELECT dp.id,CONCAT('DEBT-PAY-',dp.id) reference,DATE_FORMAT(dp.paid_at,'%Y-%m-%d') date,dp.amount,0 tax_amount,CONCAT('Receipt ',COALESCE(s.receipt_number,'unlinked')) description,'Reconcile against original receivable and actual settlement channel' manual_reason FROM debt_payments dp JOIN debts d ON d.id=dp.debt_id AND d.branch_id=dp.branch_id LEFT JOIN sales s ON s.id=d.sale_id AND s.branch_id=d.branch_id WHERE dp.branch_id=? AND dp.paid_at>=? AND dp.paid_at<DATE_ADD(?,INTERVAL 1 DAY) AND (s.id IS NULL OR (${validSale}))`},
 return:{label:"Returns / refunds",sql:`SELECT r.id,CONCAT('RET-',r.id) reference,DATE_FORMAT(r.returned_at,'%Y-%m-%d') date,CASE WHEN r.return_type='refund' THEN COALESCE(r.refund_amount,0) ELSE 0 END amount,0 tax_amount,CONCAT(COALESCE(s.receipt_number,'—'),' / ',r.return_type) description,'Review refund, tax, inventory cost and original journal' manual_reason FROM returns r JOIN sales s ON s.id=r.sale_id AND s.branch_id=r.branch_id WHERE r.branch_id=? AND r.returned_at>=? AND r.returned_at<DATE_ADD(?,INTERVAL 1 DAY) AND ${validSale}`}
};
function scope(kind,from,to){F.day(from);F.day(to);if(from>to)throw F.error("Start date must be on or before end date.");if(!Object.hasOwn(specs,kind))throw F.error("Select a valid source type.");return specs[kind]}
function reviewQuery(kind,from,to,b){
 const spec=scope(kind,from,to);
 const sql=`SELECT q.*, j.id journal_id,j.status journal_status,CASE WHEN rv.id IS NOT NULL THEN 'Reversed' WHEN q.manual_reason<>'' OR q.amount<=0 THEN 'Manual review' WHEN j.status='posted' THEN 'Posted' WHEN j.status='draft' THEN 'Draft' ELSE 'Pending' END review_status,CASE WHEN rv.id IS NOT NULL THEN 'Original journal reversed — reconcile before re-posting' WHEN q.manual_reason<>'' THEN q.manual_reason WHEN q.amount<=0 THEN 'Non-positive amount — review manually' WHEN j.status='posted' THEN 'Linked to posted journal' WHEN j.status='draft' THEN 'Awaiting journal approval' ELSE 'Prepare a balanced draft' END review_reason FROM (${spec.sql}) q LEFT JOIN evans_finance_journals j ON j.branch_id=? AND j.source_key=CONCAT(?,q.id) LEFT JOIN evans_finance_journals rv ON rv.reversal_of=j.id AND rv.branch_id=j.branch_id AND rv.status='posted'`;
 return {sql,params:[b,from,to,b,"source-"+kind+"-"],spec};
}
async function sources(db,b,kind,from,to,{limit=null,offset=0,status="all",query=""}={}){
 const v=reviewQuery(kind,from,to,b),where=[],args=[...v.params];
 if(status!=="all"){if(!["Pending","Manual review","Draft","Posted","Reversed"].includes(status))throw F.error("Choose a valid review status.");where.push("x.review_status=?");args.push(status)}
 if(String(query).trim()){where.push("(x.reference LIKE ? OR x.description LIKE ?)");const q="%"+String(query).trim().slice(0,120)+"%";args.push(q,q)}
 const base=" FROM ("+v.sql+") x"+(where.length?" WHERE "+where.join(" AND "):"");
 const [[count]]=await db.query("SELECT COUNT(*) n"+base,args);
 const [rows]=await db.query("SELECT x.*"+base+" ORDER BY x.date DESC,x.id DESC"+(limit?" LIMIT ? OFFSET ?":""),limit?[...args,limit,offset]:args);
 return {rows,total:Number(count.n)};
}
async function coverage(db,b,from,to){
 const result=[];
 for(const kind of Object.keys(specs)){
  const v=reviewQuery(kind,from,to,b);
  const [rows]=await db.query("SELECT review_status,COUNT(*) n,COALESCE(SUM(amount),0) amount FROM ("+v.sql+") x GROUP BY review_status",v.params);
  const stat={kind,label:v.spec.label,total:0,pending:0,draft:0,posted:0,manual:0,reversed:0,amount:0};
  for(const r of rows){const field={"Pending":"pending","Draft":"draft","Posted":"posted","Manual review":"manual","Reversed":"reversed"}[r.review_status];stat[field]=Number(r.n);stat.total+=Number(r.n);stat.amount+=Number(r.amount)}
  stat.amount=Number(stat.amount.toFixed(2));result.push(stat);
 }return result;
}
async function draft(db,b,kind,id,from,to){
 const spec=scope(kind,from,to);if(!["sale","expense","purchase"].includes(kind))throw F.error("This source needs a reviewed manual journal.",409);
 const [[r]]=await db.query("SELECT * FROM ("+spec.sql+") x WHERE x.id=?",[b,from,to,id]);
 if(!r)throw F.error("Source is not eligible or has changed.",409);
 if(r.manual_reason)throw F.error(r.manual_reason,409);
 const a=F.cents(r.amount),tax=F.cents(r.tax_amount||0);if(a<=0||tax>a)throw F.error("Source amount needs manual review.");
 const l=(account_code,debit,credit)=>({account_code,debit:F.money(debit),credit:F.money(credit)});
 let lines;
 if(kind==="sale"){
  // Original allocation rows are evidence of checkout receipts, not later debt collections.
  const [[s]]=await db.query("SELECT amount_paid FROM sales WHERE id=? AND branch_id=?",[r.id,b]);
  const [[c]]=await db.query("SELECT COALESCE(SUM(dp.amount),0) collected FROM debt_payments dp JOIN debts d ON d.id=dp.debt_id AND d.branch_id=dp.branch_id WHERE dp.branch_id=? AND d.sale_id=?",[b,r.id]);
  const [allocations]=await db.query("SELECT payment_channel,SUM(amount) amount FROM sale_payment_allocations WHERE branch_id=? AND sale_id=? GROUP BY payment_channel",[b,r.id]);
  const received=F.cents(s.amount_paid)-F.cents(c.collected);
  if(received<0||received>a)throw F.error("Sale payment evidence does not reconcile; prepare a reviewed manual journal.",409);
  const allocationTotal=allocations.reduce((n,p)=>n+F.cents(p.amount),0);
  if(allocations.length&&allocationTotal!==received)throw F.error("Original payment allocation differs from the sale evidence. Review manually.",409);
  const channels={cash:"1000",bank:"1010",momo:"1020",other:"1090"};
  lines=allocations.length?allocations.map(p=>l(channels[p.payment_channel]||"1090",F.cents(p.amount),0)):[l("1090",received,0)];
  lines.push(l("1100",a-received,0),l("4000",0,a-tax),l("2100",0,tax));
  const [[cost]]=await db.query("SELECT COUNT(*) n,SUM(CASE WHEN cost_price_at_sale IS NULL OR cost_price_at_sale<=0 THEN 1 ELSE 0 END) missing,ROUND(SUM(quantity*cost_price_at_sale),2) cost FROM sale_items WHERE sale_id=?",[r.id]);
  if(!Number(cost.n)||Number(cost.missing))throw F.error("Sale cost history is incomplete; post a reviewed manual journal.",409);
  const v=F.cents(cost.cost);if(v)lines.push(l("5000",v,0),l("1200",0,v));
 }else if(kind==="expense")lines=[l("6000",a,0),l("1090",0,a)];
 else lines=[l("1200",a,0),l("1090",0,a)];
 return {entry_date:r.date,description:spec.label+": "+String(r.description||r.reference).slice(0,145),reference:r.reference,source_key:"source-"+kind+"-"+r.id,lines:lines.filter(x=>x.debit||x.credit)};
}
module.exports={specs,sources,coverage,draft,scope,reviewQuery};
