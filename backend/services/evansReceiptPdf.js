"use strict";
const PDFDocument=require("pdfkit");
const {thermalLogo,logo,proof,consume,COMPANY}=require("./evansDocumentProof");
const money=n=>Number(n||0).toFixed(2);
const safe=v=>String(v??"").trim()||"-";
const voided=s=>Number(s.is_voided)===1||["cancelled","voided"].includes(s.sale_status);
function renderReceipt(res,sale,items,branch,settings,wide=false){
 const p=proof();if(!p)throw Error("Verification context required");
 const width=wide?595.28:226.77, m=wide?36:12, inner=width-m*2;
 const doc=new PDFDocument({autoFirstPage:false,info:{Title:"Receipt "+sale.receipt_number,Author:COMPANY}});
 const font=(bold=false,size=9)=>doc.font(bold?"Helvetica-Bold":"Helvetica").fontSize(size).fillColor("#171717");
 const text=(v,x,y,w,bold=false,size=9,align="left")=>font(bold,size).text(safe(v),x,y,{width:w,align,lineGap:1});
 const height=(v,w,bold=false,size=9)=>font(bold,size).heightOfString(safe(v),{width:w,lineGap:1});
 const nameWidth=wide?inner*.50:inner*.46,qtyW=wide?inner*.12:23,unitW=wide?inner*.17:41,amtW=inner-nameWidth-qtyW-unitW;
 // Measure before creating the only continuous 80 mm page; large orders use multiple sheets if necessary.
 doc.addPage({size:[width,1000],margin:m});
 let rows=items.map(i=>({i,h:Math.max(13,height(i.product_name,nameWidth-4,false,8)+5)}));
 const infoRows=[["Receipt",sale.receipt_number],["Branch",branch],["Date",new Date(sale.created_at).toLocaleString("en-GB",{timeZone:"Africa/Accra"})],["Customer",sale.customer_name||"Walk-in customer"],["Phone",sale.customer_phone||"-"],["Served by",sale.staff_name||"-"],["Payment",sale.payment_type],...(voided(sale)?[["Void reason",sale.void_reason||"-"]]:[])];
 const infoH=infoRows.reduce((n,[k,v])=>n+Math.max(13,height(v,inner*.62,false,8)+4),0);
 // PDFKit page dimensions cannot be changed after generation. The first page is the receipt;
 // more rows paginate with a repeated title and table heading.
 const maxPage=wide?841.89:Math.min(12000,Math.max(680,548+infoH+rows.reduce((n,r)=>n+r.h,0)));
 // Allocate the intended page and discard the measurement instance.
 const out=new PDFDocument({size:[width,maxPage],margin:m,info:{Title:"Receipt "+sale.receipt_number,Author:COMPANY}});
 doc.end();
 const d=out;let y=m;
 const color=wide?"#FFC400":"#171717";
 const f=(b=false,s=9)=>d.font(b?"Helvetica-Bold":"Helvetica").fontSize(s).fillColor("#171717");
 const write=(v,x,Y,w,b=false,s=9,a="left")=>f(b,s).text(safe(v),x,Y,{width:w,align:a,lineGap:1});
 const rule=()=>{d.strokeColor("#232323").lineWidth(.55).moveTo(m,y).lineTo(width-m,y).stroke();y+=8;};
 function header(cont=false){
  d.rect(m,y,inner,3).fill(color);y+=9;
  if(!cont){
   const logoWidth=wide?178:154,logoHeight=logoWidth/(wide?655/440:381/256);
   d.image(wide?logo:thermalLogo,(width-logoWidth)/2,y,{width:logoWidth,height:logoHeight});y+=logoHeight+7;
   write(COMPANY,m,y,inner,true,wide?12:8,"center");y+=wide?18:14;
  }
  write(cont?"SALES RECEIPT / CONTINUED":"SALES RECEIPT",m,y,inner,true,wide?17:12,"center");y+=wide?23:17;
  if(cont){write(sale.receipt_number,m,y,inner,false,8,"center");y+=15;}
  else{
   write(branch,m,y,inner,true,9,"center");y+=14;
   if(settings.business_phone){write(settings.business_phone,m,y,inner,false,8,"center");y+=13;}
   if(voided(sale)){d.rect(m,y,inner,24).stroke();write("VOIDED / CANCELLED — NOT VALID INCOME",m+3,y+5,inner-6,true,8,"center");y+=31;}
  }
  rule();
 }
 const detail=(k,v)=>{const h=Math.max(13,f(false,8).heightOfString(safe(v),{width:inner*.62,lineGap:1})+4);write(k,m,y,inner*.37,true,8);write(v,m+inner*.38,y,inner*.62,false,8);y+=h;};
 const tableHeader=()=>{d.rect(m,y,inner,20).fill("#171717");d.font("Helvetica-Bold").fontSize(7.5).fillColor("#FFFFFF");for(const [v,x,w,a] of [["ITEM",m+3,nameWidth-3,"left"],["QTY",m+nameWidth,qtyW,"right"],["UNIT",m+nameWidth+qtyW,unitW,"right"],["TOTAL",m+nameWidth+qtyW+unitW,amtW-3,"right"]])d.text(v,x,y+6,{width:w,align:a,lineBreak:false});y+=24;};
 d.pipe(res);header();for(const [k,v] of infoRows)detail(k,v);rule();tableHeader();
 for(const {i,h} of rows){
  if(y+h>maxPage-345){d.addPage();y=m;header(true);tableHeader();}
  write(i.product_name,m,y,nameWidth-4,false,8);write(i.quantity,m+nameWidth,y,qtyW,false,8,"right");write(money(i.unit_price),m+nameWidth+qtyW,y,unitW,false,8,"right");write(money(i.line_total),m+nameWidth+qtyW+unitW,y,amtW,false,8,"right");y+=h;
 }
 if(y+325>maxPage-m){d.addPage();y=m;header(true);}
 rule();
 const total=(k,v,b=false)=>{write(k,m,y,inner*.58,b,b?10:8);write(money(v),m+inner*.58,y,inner*.42,b,b?10:8,"right");y+=b?18:13;};
 total("Subtotal (GHS)",sale.subtotal);total("Discount",sale.discount_amount);total("Tax",sale.tax_amount);total("TOTAL (GHS)",sale.total,true);total("Tendered",sale.amount_tendered);total("Paid",sale.amount_paid);total("Change",sale.change_due);total("Balance",sale.balance,true);
 if(voided(sale))total("Valid sales total",0,true);
 rule();write("SCAN TO VERIFY THIS RECEIPT",m,y,inner,true,8,"center");y+=13;
 d.image(p.qr,(width-100)/2,y,{width:100});y+=104;
 write("Compare the receipt number, total and status online.",m,y,inner,false,7,"center");y+=22;
 write("Thank you for trading with Evans.",m,y,inner,true,8,"center");
 consume();d.end();
}
module.exports={renderReceipt};
