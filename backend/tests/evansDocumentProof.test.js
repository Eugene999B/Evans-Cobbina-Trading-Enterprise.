"use strict";
const assert=require("node:assert/strict");
const {test}=require("node:test");
const crypto=require("node:crypto");
const fs=require("node:fs");
const express=require("express");
const {pool}=require("../config/db");
const proof=require("../services/evansDocumentProof");
const Excel=require("../services/excelJsCompat");
const PDF=require("pdfkit");
const {renderReceipt}=require("../services/evansReceiptPdf");
const {buildPrintReportDocx,sendDocx}=require("../services/printReadyReportDocx");
test("issued PDF, receipts, Excel, Word and CSV register exact complete output",async()=>{
 process.env.EVANS_RAILWAY_ONLY="true";process.env.FRONTEND_URL="https://example.up.railway.app";
 const records=[];const orig=pool.query;pool.query=async(_sql,args)=>{records.push(args);return [{affectedRows:1}]};
 const app=express();app.use((req,res,next)=>{req.user={id:1,branch_id:1};proof.middleware(req,res,next)});
 app.get("/receipts/sales/1/pdf",(req,res)=>{const sale={id:1,receipt_number:"TEST-NOT-LIVE",total:12.50,subtotal:12.50,created_at:new Date(),amount_paid:12.50,payment_type:"cash",customer_name:"Test customer",staff_name:"Test staff"};proof.recordReceipt(sale,"Takyikrom");res.attachment("Test.pdf");renderReceipt(res,sale,[{product_name:"Test hose",quantity:1,unit_price:12.50,line_total:12.50}],"Takyikrom",{},req.query.paper==="a4")});
 app.get("/exports/demo",async(req,res)=>{const mode=req.query.format;
 if(mode==="pdf"){res.attachment("Test.pdf");const doc=new PDF({margin:30});doc.pipe(res);doc.text("Test report");proof.pdfSeal(doc);doc.end();}
 else if(mode==="xlsx"){res.attachment("Test.xlsx");const b=new Excel.Workbook();b.addWorksheet("Test").getCell("A1").value="Test report";proof.workbookSeal(b);await b.xlsx.write(res);res.end();}
 else if(mode==="docx"){sendDocx(res,"Test.docx",buildPrintReportDocx({title:"Test report"}));}
 else{res.attachment("Test.csv");res.send(proof.csvSeal("header,value\r\nrow,1"));}
 });
 const server=app.listen(0);
 try{
  const base="http://127.0.0.1:"+server.address().port;
  for(const [url,ext] of [["/receipts/sales/1/pdf","thermal.pdf"],["/receipts/sales/1/pdf?paper=a4","a4.pdf"],["/exports/demo?format=pdf","report.pdf"],["/exports/demo?format=xlsx","report.xlsx"],["/exports/demo?format=docx","report.docx"],["/exports/demo?format=csv","report.csv"]]){
   const r=await fetch(base+url);assert.equal(r.status,200);const bytes=Buffer.from(await r.arrayBuffer());assert.ok(bytes.length>50);assert.equal(records.at(-1)[1],crypto.createHash("sha256").update(bytes).digest("hex"));if(process.env.EVANS_TEST_OUTPUT)fs.writeFileSync(process.env.EVANS_TEST_OUTPUT+"/"+ext,bytes);
  }
  assert.equal(records.length,6);assert.equal(records[0][7],"TEST-NOT-LIVE");
 }finally{server.close();pool.query=orig;await pool.end();}
});
