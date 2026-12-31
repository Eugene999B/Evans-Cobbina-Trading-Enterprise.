"use strict";
const {calculateReturnLimit}=require("./sparePartsReturnLimitService");
const crypto=require("node:crypto");
const fail=(message,statusCode=409)=>{throw Object.assign(new Error(message),{statusCode})};
const cents=n=>Math.round(Number(n||0)*100);
const money=n=>n/100;
const positive=n=>Number.isSafeInteger(Number(n))&&Number(n)>0?Number(n):0;
const methods=new Set(["cash","momo","bank","other"]);
const sources=new Set(["today_closing","prior_day_reserve","treasury","external"]);
const sourceLabels={today_closing:"Today's closing funds",prior_day_reserve:"Prior-day retained funds (outside today's till)",treasury:"Business treasury / separate account",external:"Other separately held funds"};
// The returned value first extinguishes the original receipt's outstanding debt.
// Only the balance of actual paid value can be refunded or spent on a replacement.
function calculateSettlement({value,debt,paidAvailable,replacementTotal=0,outcome,extraMode="pay",partial=0}){
 const v=cents(value),d=Math.min(v,Math.max(0,cents(debt))),available=Math.max(0,cents(paidAvailable));
 if(v<=0)fail("The original returned value must be positive.");
 const credit=v-d;
 if(outcome!=="stock_only"&&credit>available)fail("The paid balance on this receipt cannot cover this return. Reconcile the original receipt and its payments first.");
 if(outcome==="stock_only"&&credit>0)fail("This return has paid customer value. Choose money back or exchange instead of forfeiting the customer's money.");
 const replacement=cents(replacementTotal);
 const applied=outcome==="exchange"?Math.min(credit,replacement):0;
 const refund=outcome==="refund"?credit:outcome==="exchange"?credit-applied:0;
 const extra=outcome==="exchange"?replacement-applied:0;
 const collected=extraMode==="credit"?0:extraMode==="partial"?cents(partial):extra;
 if(!Number.isSafeInteger(collected)||collected<0||collected>extra||(extraMode==="partial"&&(collected<=0||collected>=extra)))fail("Choose a valid additional payment amount.",400);
 return {return_value:money(v),debt_reduction:money(d),customer_credit:money(credit),replacement_total:money(replacement),exchange_credit:money(applied),refund_amount:money(refund),additional_due:money(extra),additional_paid:money(collected),new_credit:money(extra-collected)};
}
async function quote(db,{branchId,saleId,productId,quantity,selection,excludeRequestId=null,lock=false}){
 const {listActiveReturnReservations}=require("./operationalApprovalService");
 if(!positive(saleId)||!positive(productId)||!positive(quantity))fail("Select a receipt, product and whole-number quantity.",400);
 const outcome=String(selection?.outcome||"refund");
 if(!["stock_only","refund","exchange"].includes(outcome))fail("Choose a valid return outcome.",400);
 const stock_disposition=String(selection?.stock_disposition||"restock");
 if(!["restock","damaged"].includes(stock_disposition))fail("Choose whether the returned item is sellable or damaged.",400);
 const extraMode=String(selection?.extra_mode||"pay");
 if(!["pay","credit","partial"].includes(extraMode))fail("Choose how to settle the difference.",400);
 const [[sale]]=await db.query("SELECT * FROM sales WHERE id=? AND branch_id=?"+(lock?" FOR UPDATE":""),[saleId,branchId]);
 if(!sale||sale.sale_status!=="completed"||Number(sale.is_voided))fail("Completed receipt not found in this branch.",404);
 if(sale.payment_type==="installment")fail("Installment receipts require a separate reconciliation.");
 const [[item]]=await db.query("SELECT SUM(quantity) sold,SUM(line_total) gross,MAX(product_name) name FROM sale_items WHERE sale_id=? AND product_id=?",[saleId,productId]);
 const [[prior]]=await db.query("SELECT COALESCE(SUM(quantity),0) qty,COALESCE(SUM(refund_amount+exchange_credit),0) paid FROM returns WHERE branch_id=? AND sale_id=? AND product_id=?",[branchId,saleId,productId]);
 const reservations=await listActiveReturnReservations(db,{branchId,saleId,excludeRequestId,forUpdate:lock});
 // A receipt-wide lock avoids two requests allocating the same debt or cash credit.
 if(reservations.length)fail("This receipt has an active return request. Resolve it before submitting another settlement.");
 if(!item?.sold||quantity>Number(item.sold)-Number(prior.qty))fail("That quantity is no longer available to return.");
 let limit;try{limit=calculateReturnLimit({saleSubtotal:sale.subtotal,saleDiscount:sale.discount_amount,saleTax:sale.tax_amount,saleTotal:sale.total,historicalItemGross:item.gross,soldQuantity:item.sold,returnQuantity:quantity,previouslyRefundedForItem:prior.paid});}catch{fail("The original receipt requires price/discount reconciliation.");}
 const [[balance]]=await db.query("SELECT COALESCE(SUM(balance),0) balance FROM debts WHERE branch_id=? AND sale_id=?",[branchId,saleId]);
 if(Math.abs(cents(balance.balance)-cents(sale.balance))>1)fail("Receipt and debt balances differ. Reconcile before processing a return.");
 const [[used]]=await db.query("SELECT COALESCE(SUM(refund_amount+exchange_credit),0) used FROM returns WHERE branch_id=? AND sale_id=?",[branchId,saleId]);
 const paidAvailable=money(Math.max(0,cents(sale.amount_paid)-cents(used.used)));
 let replacement=null, replacementTotal=0;
 if(outcome==="exchange"){
  const replacementId=positive(selection.replacement_product_id),replacementQty=positive(selection.replacement_quantity);
  if(!replacementId||!replacementQty)fail("Select a replacement item and quantity.",400);
  const [[p]]=await db.query("SELECT id,name,quantity,selling_price,cost_price FROM products WHERE branch_id=? AND id=? AND is_active=1"+(lock?" FOR UPDATE":""),[branchId,replacementId]);
  if(!p||replacementQty>Number(p.quantity)+(replacementId===productId&&stock_disposition==="restock"?quantity:0))fail("Not enough replacement stock in this branch.");
  if(cents(p.selling_price)<=0)fail("Replacement item has no valid selling price.");
  replacement={id:p.id,name:p.name,quantity:replacementQty,unit_price:Number(p.selling_price),cost_price:Number(p.cost_price)};
  replacementTotal=money(cents(p.selling_price)*replacementQty);if(!Number.isSafeInteger(cents(replacementTotal))||replacementTotal>9999999999.99)fail("Replacement amount is too large.",400);
 }
 const priorQuantity=Number(prior.qty);
 const cumulative=calculateReturnLimit({saleSubtotal:sale.subtotal,saleDiscount:sale.discount_amount,saleTax:sale.tax_amount,saleTotal:sale.total,historicalItemGross:item.gross,soldQuantity:item.sold,returnQuantity:priorQuantity+quantity}).estimated_return_amount;
 const priorValue=priorQuantity?calculateReturnLimit({saleSubtotal:sale.subtotal,saleDiscount:sale.discount_amount,saleTax:sale.tax_amount,saleTotal:sale.total,historicalItemGross:item.gross,soldQuantity:item.sold,returnQuantity:priorQuantity}).estimated_return_amount:0;
 const result=calculateSettlement({value:money(cents(cumulative)-cents(priorValue)),debt:balance.balance,paidAvailable,replacementTotal,outcome,extraMode,partial:selection.partial_amount});
 if(result.refund_amount+result.exchange_credit-limit.maximum_refund>0.011)fail("The returned item value has already been settled.");
 if(result.new_credit>0){if(!positive(sale.customer_id)||!sale.customer_name||!sale.customer_phone)fail("Credit requires a registered customer with a name and phone on the original receipt.");const [[customer]]=await db.query("SELECT id FROM customers WHERE id=? AND branch_id=?",[sale.customer_id,branchId]);if(!customer)fail("Customer is not registered in this branch.");}
 const paidMethod=String(selection.additional_method||"cash");
 if(result.additional_paid>0&&!methods.has(paidMethod))fail("Choose a valid additional payment method.",400);
 const quoteData={outcome,stock_disposition,...result,receipt:sale.receipt_number,original_sale_date:sale.created_at,returned_product:item.name,quantity,replacement:replacement?{id:replacement.id,name:replacement.name,quantity:replacement.quantity,unit_price:replacement.unit_price}:null,additional_method:result.additional_paid?paidMethod:"none"};
 const fingerprint=crypto.createHash("sha256").update(JSON.stringify(quoteData)).digest("hex");
 return {...quoteData,fingerprint,sale,replacementPrivate:replacement};
}
function publicQuote(q){const {sale,replacementPrivate,...safe}=q;return safe}
function validateFunding(q,selection){
 const additional_reference=String(selection.additional_reference||"").trim().slice(0,180);
 if(q.additional_paid>0&&q.additional_method!=="cash"&&!additional_reference)fail("Enter the additional payment transaction/reference number.",400);
 if(!q.refund_amount)return {funding_source:"none",funding_reference:"",additional_reference};
 const funding_source=String(selection.funding_source||"");
 const funding_reference=String(selection.funding_reference||"").trim().slice(0,180);
 if(!sources.has(funding_source))fail("Choose where the refund money comes from.",400);
 if(funding_source!=="today_closing"&&!funding_reference)fail("Record the source reference or retained-funds details.",400);
 return {funding_source,funding_reference,additional_reference};
}
async function createReplacementSale(db,{branchId,userId,q,returnId}){
 if(!q.replacementPrivate)return null;
 const p=q.replacementPrivate,receipt="EVS-X-"+crypto.randomUUID().replaceAll("-","").slice(0,20).toUpperCase();
 const paid=q.exchange_credit+q.additional_paid,method=q.new_credit>0?(paid>0?"mixed":"credit"):"mixed";
 const [r]=await db.query("INSERT INTO sales (branch_id,receipt_number,customer_id,customer_name,customer_phone,staff_id,subtotal,discount_amount,tax_amount,total,payment_type,amount_tendered,amount_paid,change_due,balance,sale_status,exchange_credit) VALUES (?,?,?,?,?,?,?,0,0,?,?,?,?,0,?,'completed',?)",[branchId,receipt,q.sale.customer_id,q.sale.customer_name,q.sale.customer_phone,userId,q.replacement_total,q.replacement_total,method,q.additional_paid,paid,q.new_credit,q.exchange_credit]);
 await db.query("INSERT INTO sale_items (sale_id,product_id,product_name,quantity,unit_price,line_total,cost_price_at_sale) VALUES (?,?,?,?,?,?,?)",[r.insertId,p.id,p.name,p.quantity,p.unit_price,q.replacement_total,p.cost_price]);
 const [updated]=await db.query("UPDATE products SET quantity=quantity-? WHERE id=? AND branch_id=? AND quantity>=?",[p.quantity,p.id,branchId,p.quantity]);
 if(updated.affectedRows!==1)fail("Replacement stock changed. Please create a fresh request.");
 // Only the additional real payment enters the till. Trade credit is a non-cash allocation.
 const allocations={other:q.exchange_credit};
 if(q.additional_paid)allocations[q.additional_method]=(allocations[q.additional_method]||0)+q.additional_paid;
 for(const [channel,amount] of Object.entries(allocations))if(amount>0)await db.query("INSERT INTO sale_payment_allocations (branch_id,sale_id,payment_channel,amount,recorded_by) VALUES (?,?,?,?,?)",[branchId,r.insertId,channel,amount,userId]);
 if(q.new_credit>0){const [[settings]]=await db.query("SELECT debt_reminder_days FROM settings WHERE branch_id=? LIMIT 1",[branchId]);await db.query("INSERT INTO debts (branch_id,sale_id,customer_id,customer_name,customer_phone,amount_owed,amount_paid,balance,status,due_date) VALUES (?,?,?,?,?,?,?,?,?,DATE_ADD(CURRENT_DATE,INTERVAL ? DAY))",[branchId,r.insertId,q.sale.customer_id,q.sale.customer_name,q.sale.customer_phone,q.replacement_total,paid,q.new_credit,paid?"partial":"unpaid",Math.max(0,Math.min(365,Number(settings?.debt_reminder_days)||30))]);}
 await db.query("UPDATE returns SET exchange_sale_id=? WHERE id=? AND branch_id=?",[r.insertId,returnId,branchId]);
 return {id:r.insertId,receipt_number:receipt};
}
module.exports={calculateSettlement,quote,publicQuote,validateFunding,createReplacementSale,sourceLabels};
