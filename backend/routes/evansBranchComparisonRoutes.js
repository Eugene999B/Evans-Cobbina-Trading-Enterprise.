"use strict";
const router=require("express").Router(),{pool}=require("../config/db");
const roles=new Set(["admin","manager","accountant","auditor"]);
const active="s.sale_status='completed' AND COALESCE(s.is_voided,0)=0";
const money=n=>Math.round(Number(n||0)*100)/100;
const toNumbers=(row,keys)=>Object.fromEntries(keys.map(k=>[k,Number(row?.[k]||0)]));
function period(from,to){
 const valid=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v))&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
 if(!valid(from)||!valid(to)||from>to||Date.parse(to)-Date.parse(from)>366*86400000)throw Object.assign(new Error("Select a valid reporting period of up to one year."),{statusCode:400});
 return [from,to];
}
function computeMetrics(s,r,e,i,d,p,c){
 const data={...toNumbers(s,["transactions","gross_sales","pretax_sales","discounts","tax","sold_units","historical_cost","missing_cost","exchange_credit"]),...toNumbers(r,["returned_units","returned_pretax","returned_value","return_cost","refunds","external_refunds","return_count","unvalued_returns","missing_return_cost"]),...toNumbers(e,["expenses"]),...toNumbers(i,["product_lines","stock_units","stock_cost","stock_retail","low_stock","out_of_stock"]),...toNumbers(d,["outstanding","debt_accounts","collections"]),...toNumbers(p,["purchases"]),...toNumbers(c,["closing_count","closing_variance"])};
 data.net_merchandise_sales=data.unvalued_returns?null:money(data.gross_sales-data.returned_value);
 data.net_pretax=data.unvalued_returns?null:money(data.pretax_sales-data.returned_pretax);
 data.gross_profit=data.missing_cost||data.missing_return_cost||data.unvalued_returns?null:money(data.net_pretax-data.historical_cost+data.return_cost);
 data.net_profit=data.gross_profit===null?null:money(data.gross_profit-data.expenses);
 data.margin=data.net_profit===null||!data.net_pretax?null:money(100*data.net_profit/data.net_pretax);
 return data;
}
async function readBranch(db,b,from,to){
 const args=[b.id,from,to];
 const [[s]]=await db.query(`SELECT COUNT(*) transactions,COALESCE(SUM(s.total),0) gross_sales,COALESCE(SUM(s.total-s.tax_amount),0) pretax_sales,COALESCE(SUM(s.discount_amount),0) discounts,COALESCE(SUM(s.tax_amount),0) tax,COALESCE(SUM(x.units),0) sold_units,COALESCE(SUM(x.cost),0) historical_cost,COALESCE(SUM(CASE WHEN x.sale_id IS NULL THEN 1 ELSE x.missing END),0) missing_cost,COALESCE(SUM(s.exchange_credit),0) exchange_credit FROM sales s LEFT JOIN (SELECT si.sale_id,SUM(si.quantity) units,SUM(si.quantity*si.cost_price_at_sale) cost,SUM(CASE WHEN si.cost_price_at_sale IS NULL OR si.cost_price_at_sale<=0 THEN 1 ELSE 0 END) missing FROM sale_items si JOIN sales sx ON sx.id=si.sale_id WHERE sx.branch_id=? AND sx.created_at>=? AND sx.created_at<DATE_ADD(?,INTERVAL 1 DAY) GROUP BY si.sale_id)x ON x.sale_id=s.id WHERE s.branch_id=? AND s.created_at>=? AND s.created_at<DATE_ADD(?,INTERVAL 1 DAY) AND ${active}`,[...args,...args]);
 // Returned merchandise is valued using historical line totals and historical cost,
 // not today's selling price. Cash refunds remain a separate financial measure.
 const [[r]]=await db.query(`SELECT COUNT(*) return_count,COALESCE(SUM(r.quantity),0) returned_units,COALESCE(SUM(CASE WHEN s.subtotal>0 AND x.qty>=r.quantity THEN x.gross*r.quantity/x.qty*(s.total-s.tax_amount)/s.subtotal ELSE 0 END),0) returned_pretax,COALESCE(SUM(COALESCE(r.return_value,CASE WHEN s.subtotal>0 AND x.qty>=r.quantity THEN x.gross*r.quantity/x.qty*s.total/s.subtotal ELSE 0 END)),0) returned_value,COALESCE(SUM(CASE WHEN r.stock_disposition='restock' THEN x.cost*r.quantity/NULLIF(x.qty,0) ELSE 0 END),0) return_cost,COALESCE(SUM(r.refund_amount),0) refunds,COALESCE(SUM(CASE WHEN r.funding_source<>'today_closing' THEN r.refund_amount ELSE 0 END),0) external_refunds,COALESCE(SUM(CASE WHEN x.qty IS NULL OR x.qty<r.quantity OR s.subtotal<=0 THEN 1 ELSE 0 END),0) unvalued_returns,COALESCE(SUM(CASE WHEN r.stock_disposition='restock' AND (x.missing>0 OR x.qty IS NULL) THEN 1 ELSE 0 END),0) missing_return_cost FROM returns r JOIN sales s ON s.id=r.sale_id AND s.branch_id=r.branch_id LEFT JOIN (SELECT sale_id,product_id,SUM(quantity) qty,SUM(line_total) gross,SUM(quantity*cost_price_at_sale) cost,SUM(CASE WHEN cost_price_at_sale IS NULL OR cost_price_at_sale<=0 THEN 1 ELSE 0 END) missing FROM sale_items GROUP BY sale_id,product_id)x ON x.sale_id=r.sale_id AND x.product_id=r.product_id WHERE r.branch_id=? AND r.returned_at>=? AND r.returned_at<DATE_ADD(?,INTERVAL 1 DAY) AND ${active}`,args);
 const [[e]]=await db.query("SELECT COALESCE(SUM(amount),0) expenses FROM expenses WHERE branch_id=? AND expense_date BETWEEN ? AND ? AND COALESCE(is_voided,0)=0 AND COALESCE(is_reversal,0)=0",args);
 const [[i]]=await db.query("SELECT COUNT(*) product_lines,COALESCE(SUM(quantity),0) stock_units,COALESCE(SUM(quantity*cost_price),0) stock_cost,COALESCE(SUM(quantity*selling_price),0) stock_retail,COALESCE(SUM(quantity<=low_stock_threshold),0) low_stock,COALESCE(SUM(quantity<=0),0) out_of_stock FROM products WHERE branch_id=? AND is_active=1",[b.id]);
 const [[debts]]=await db.query("SELECT COALESCE(SUM(d.balance),0) outstanding,COUNT(*) debt_accounts FROM debts d JOIN sales s ON s.id=d.sale_id AND s.branch_id=d.branch_id WHERE d.branch_id=? AND d.balance>0 AND "+active,[b.id]);
 const [[collection]]=await db.query("SELECT COALESCE(SUM(dp.amount),0) collections FROM debt_payments dp JOIN debts d ON d.id=dp.debt_id AND d.branch_id=dp.branch_id JOIN sales s ON s.id=d.sale_id AND s.branch_id=d.branch_id WHERE dp.branch_id=? AND dp.paid_at>=? AND dp.paid_at<DATE_ADD(?,INTERVAL 1 DAY) AND "+active,args);
 const [[p]]=await db.query("SELECT COALESCE(SUM(total_amount),0) purchases FROM purchases WHERE branch_id=? AND purchase_date BETWEEN ? AND ?",args);
 const [[c]]=await db.query("SELECT COUNT(*) closing_count,COALESCE(SUM(ABS(difference_total)),0) closing_variance FROM daily_closings WHERE branch_id=? AND closing_date BETWEEN ? AND ?",args);
 const [trend]=await db.query(`SELECT day,SUM(sales) sales,SUM(refunds) refunds FROM (SELECT DATE_FORMAT(s.created_at,'%Y-%m-%d') day,SUM(s.total) sales,0 refunds FROM sales s WHERE s.branch_id=? AND s.created_at>=? AND s.created_at<DATE_ADD(?,INTERVAL 1 DAY) AND ${active} GROUP BY day UNION ALL SELECT DATE_FORMAT(r.returned_at,'%Y-%m-%d') day,0 sales,SUM(r.refund_amount) refunds FROM returns r JOIN sales s ON s.id=r.sale_id AND s.branch_id=r.branch_id WHERE r.branch_id=? AND r.returned_at>=? AND r.returned_at<DATE_ADD(?,INTERVAL 1 DAY) AND ${active} GROUP BY day) x GROUP BY day ORDER BY day`,[...args,...args]);
 const [products]=await db.query(`SELECT si.product_id,MAX(si.product_name) name,MAX(p.category) category,SUM(si.quantity) units,SUM(si.line_total*(s.total/NULLIF(s.subtotal,0))) sales,SUM(si.quantity*si.cost_price_at_sale) cost,SUM(CASE WHEN si.cost_price_at_sale<=0 OR si.cost_price_at_sale IS NULL THEN 1 ELSE 0 END) missing_cost FROM sale_items si JOIN sales s ON s.id=si.sale_id LEFT JOIN products p ON p.id=si.product_id AND p.branch_id=s.branch_id WHERE s.branch_id=? AND s.created_at>=? AND s.created_at<DATE_ADD(?,INTERVAL 1 DAY) AND ${active} GROUP BY si.product_id ORDER BY sales DESC LIMIT 15`,args);
 const [categories]=await db.query(`SELECT COALESCE(NULLIF(p.category,''),'Uncategorised') category,SUM(si.quantity) units,SUM(si.line_total*s.total/NULLIF(s.subtotal,0)) sales FROM sale_items si JOIN sales s ON s.id=si.sale_id LEFT JOIN products p ON p.id=si.product_id AND p.branch_id=s.branch_id WHERE s.branch_id=? AND s.created_at>=? AND s.created_at<DATE_ADD(?,INTERVAL 1 DAY) AND ${active} GROUP BY category ORDER BY sales DESC LIMIT 20`,args);
 const [staff]=await db.query(`SELECT s.staff_id,COALESCE(u.full_name,'Unassigned') name,COUNT(*) transactions,SUM(s.total) sales FROM sales s LEFT JOIN users u ON u.id=s.staff_id WHERE s.branch_id=? AND s.created_at>=? AND s.created_at<DATE_ADD(?,INTERVAL 1 DAY) AND ${active} GROUP BY s.staff_id,u.full_name ORDER BY sales DESC LIMIT 20`,args);
 const [stock]=await db.query("SELECT id,name,size,category,quantity,low_stock_threshold,stock_unit FROM products WHERE branch_id=? AND is_active=1 AND quantity<=low_stock_threshold ORDER BY quantity,name LIMIT 15",[b.id]);
 return {id:b.id,name:b.name,code:b.code,...computeMetrics(s,r,e,i,{...debts,...collection},p,c),trend,products,categories,staff,stock};
}
router.get("/",async(req,res)=>{
 if(!roles.has(String(req.user?.role)))return res.status(403).json({message:"Branch comparison is restricted to administrators, managers, accountants and auditors."});
 let db;try{
  const today=new Date().toISOString().slice(0,10),[from,to]=period(req.query.from||today.slice(0,7)+"-01",req.query.to||today);
  db=await pool.getConnection();await db.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");await db.query("START TRANSACTION READ ONLY");
  const [branches]=await db.query("SELECT id,name,code FROM branches WHERE is_active=1 AND code IN ('TAKYIKROM','BESEASE') ORDER BY FIELD(code,'TAKYIKROM','BESEASE')");
  const results=[];for(const b of branches)results.push(await readBranch(db,b,from,to));await db.commit();
  const total={};for(const k of ["transactions","gross_sales","net_merchandise_sales","net_pretax","gross_profit","net_profit","expenses","refunds","external_refunds","exchange_credit","product_lines","stock_units","stock_cost","stock_retail","low_stock","out_of_stock","outstanding","debt_accounts","collections","purchases","returned_units","sold_units","return_count","closing_count","closing_variance","missing_cost","missing_return_cost","unvalued_returns"])total[k]=results.some(b=>b[k]===null)?null:money(results.reduce((n,b)=>n+Number(b[k]||0),0));
  res.set("Cache-Control","private, no-store").json({from,to,branches:results,total,generated_at:new Date().toISOString(),basis:"Operational estimates, not posted general-ledger profit. Revenue excludes returned merchandise and tax for profit; cost uses recorded historical sale costs. Inventory and outstanding balances are current snapshots."});
 }catch(e){if(db)await db.rollback().catch(()=>{});if(e.statusCode)return res.status(e.statusCode).json({message:e.message});console.error("Evans branch comparison:",e.code||e.name);res.status(500).json({message:"Unable to prepare branch comparison."});}finally{db?.release()}
});
module.exports=router;
module.exports.computeMetrics=computeMetrics;
module.exports.period=period;
