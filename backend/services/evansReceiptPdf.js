"use strict";
const PDFDocument=require("pdfkit");
const {thermalLogo,logo,proof,consume,COMPANY}=require("./evansDocumentProof");
const money=n=>Number(n||0).toLocaleString("en-GH",{minimumFractionDigits:2,maximumFractionDigits:2});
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
 let rows=items.map(i=>({i,h:Math.max(13,height(i.product_name,nameWidth-6,false,wide?10:8)+7)}));
 const infoRows=[...(!wide?[["Branch",branch]]:[]),["Date",new Date(sale.created_at).toLocaleString("en-GB",{timeZone:"Africa/Accra"})],["Customer",sale.customer_name||"Walk-in customer"],["Phone",sale.customer_phone||"-"],["Served by",sale.staff_name||"-"],["Payment",sale.payment_type],...(voided(sale)?[["Void reason",sale.void_reason||"-"]]:[])];
 const infoH=infoRows.reduce((n,[k,v])=>n+Math.max(13,height(v,inner*.62,false,8)+4),0);
 // PDFKit page dimensions cannot be changed after generation. The first page is the receipt;
 // more rows paginate with a repeated title and table heading.
 const maxPage=wide?841.89:Math.min(12000,Math.max(610,585+infoH+rows.reduce((n,r)=>n+r.h+2,0)+(settings.business_phone?14:0)+(voided(sale)?40:0)));
 // Allocate the intended page and discard the measurement instance.
 const out=new PDFDocument({size:[width,maxPage],margin:m,info:{Title:"Receipt "+sale.receipt_number,Author:COMPANY}});
 doc.end();
 const d=out;let y=m;
 const color=wide?"#EFB900":"#171717", navy=wide?"#092552":"#171717", muted=wide?"#55667B":"#333333", border=wide?"#D2DBE6":"#6B6B6B";
 const f=(b=false,s=9)=>d.font(b?"Helvetica-Bold":"Helvetica").fontSize(s).fillColor("#171717");
 const write=(v,x,Y,w,b=false,s=9,a="left")=>f(b,s).text(safe(v),x,Y,{width:w,align:a,lineGap:1});
 const rule=()=>{d.strokeColor(border).lineWidth(.6).moveTo(m,y).lineTo(width-m,y).stroke();y+=8;};
 function header(cont=false){
  d.rect(m,y,inner,4).fill(color);y+=12;
  if(wide){
   const top=y;
   if(!cont)d.image(logo,m,top,{fit:[158,106]});
   const titleX=cont?m:m+181,titleW=width-m-titleX;
   d.font("Helvetica-Bold").fontSize(cont?15:25).fillColor(navy).text(cont?"Sales receipt / continued":"Sales receipt",titleX,top+4,{width:titleW,align:"right"});
   d.font("Helvetica-Bold").fontSize(11).fillColor(navy).text(safe(sale.receipt_number),titleX,top+37,{width:titleW,align:"right"});
   if(!cont){
    d.font("Helvetica").fontSize(10).fillColor(muted).text(COMPANY,titleX,top+56,{width:titleW,align:"right"});
    write(branch,titleX,top+73,titleW,true,10,"right");
    y=top+116;
    if(settings.business_phone){write(settings.business_phone,m,y,inner,false,9,"right");y+=14;}
   }else y=top+58;
  }else{
   if(!cont){const lw=137,lh=lw/(381/256);d.image(thermalLogo,(width-lw)/2,y,{width:lw,height:lh});y+=lh+5;write(COMPANY,m,y,inner,true,8,"center");y+=20;}
   write(cont?"RECEIPT / CONTINUED":"SALES RECEIPT",m,y,inner,true,12,"center");y+=17;
   write(sale.receipt_number,m,y,inner,true,9,"center");y+=15;
   if(!cont&&settings.business_phone){write(settings.business_phone,m,y,inner,false,8,"center");y+=13;}
  }
  if(voided(sale)&&!cont){d.rect(m,y,inner,25).strokeColor(wide?"#B43A44":"#171717").stroke();write("VOIDED / CANCELLED - NOT VALID INCOME",m+3,y+6,inner-6,true,8,"center");y+=32;}
  rule();
 }
 const detail=(k,v)=>{const sz=wide?10:8,h=Math.max(wide?17:13,f(false,sz).heightOfString(safe(v),{width:inner*.62,lineGap:1})+4);write(k,m,y,inner*.37,true,sz);write(v,m+inner*.38,y,inner*.62,false,sz);y+=h;};
 const tableHeader=()=>{if(wide)d.rect(m,y,inner,20).fill(navy);else d.rect(m,y,inner,20).strokeColor("#171717").stroke();d.font("Helvetica-Bold").fontSize(7.5).fillColor(wide?"#FFFFFF":"#171717");for(const [v,x,w,a] of [["ITEM",m+3,nameWidth-3,"left"],["QTY",m+nameWidth,qtyW,"right"],["UNIT",m+nameWidth+qtyW,unitW,"right"],["TOTAL",m+nameWidth+qtyW+unitW,amtW-3,"right"]])d.text(v,x,y+6,{width:w,align:a,lineBreak:false});y+=24;};
 d.pipe(res);header();for(const [k,v] of infoRows)detail(k,v);rule();tableHeader();
 for(const [rowIndex,{i,h}] of rows.entries()){
  if(y+h>maxPage-m-25){d.addPage();y=m;header(true);tableHeader();}
  if(wide&&rowIndex%2===0)d.rect(m,y-2,inner,h+2).fill("#F2F5F9");
  write(i.product_name,m+2,y,nameWidth-6,false,wide?10:8);
  const number=(v,x,w)=>{const t=safe(v);let size=wide?10:8;while(size>5&&f(false,size).widthOfString(t)>w-3)size-=.25;write(t,x,y,w-2,false,size,"right");};
  number(i.quantity,m+nameWidth,qtyW);number(money(i.unit_price),m+nameWidth+qtyW,unitW);number(money(i.line_total),m+nameWidth+qtyW+unitW,amtW);y+=h+2;
  if(!wide){d.strokeColor("#BBBBBB").lineWidth(.25).moveTo(m,y-2).lineTo(width-m,y-2).stroke();}

 }
 if(y+330>maxPage-m){d.addPage();y=m;header(true);}
 rule();
 const total=(k,v,b=false)=>{if(b){if(wide)d.rect(m,y-3,inner,22).fill("#EEF3F9");else d.rect(m,y-3,inner,21).strokeColor("#171717").stroke();}write(k,m+4,y,inner*.53,b,b?11:wide?10:8);const t=money(v);let size=b?11:wide?10:8;while(size>5&&f(b,size).widthOfString(t)>inner*.42-7)size-=.25;write(t,m+inner*.55,y,inner*.45-5,b,size,"right");y+=b?25:15;};
 total("Subtotal (GHS)",sale.subtotal);total("Discount",sale.discount_amount);total("Tax",sale.tax_amount);total("TOTAL (GHS)",sale.total,true);total("Tendered",sale.amount_tendered);total("Paid",sale.amount_paid);total("Change",sale.change_due);total("Balance",sale.balance,true);
 if(voided(sale))total("Valid sales total",0,true);
 rule();
 if(wide){
  const panelH=111;d.roundedRect(m,y,inner,panelH,6).strokeColor(border).stroke();d.image(p.qr,m+10,y+8,{width:91});
  d.font("Helvetica-Bold").fontSize(12).fillColor(navy).text("Verify this receipt",m+112,y+14,{width:inner-126});
  d.font("Helvetica").fontSize(9).fillColor(muted).text("Scan the QR code to confirm the receipt number, amount and current status. Compare your digital file on the verification page.",m+112,y+34,{width:inner-126,lineGap:2});
  d.font("Helvetica-Bold").fontSize(9).fillColor(navy).text("Open verification page",m+112,y+83,{width:inner-126,link:p.url,underline:true});y+=panelH+10;
 }else{
  write("SCAN TO VERIFY",m,y,inner,true,9,"center");y+=15;
  d.image(p.qr,(width-92)/2,y,{width:92});y+=97;
  write("Confirm receipt number, total and status online.",m,y,inner,false,7.5,"center");y+=24;
 }
 write("Thank you for trading with Evans.",m,y,inner,true,8,"center");
 consume();d.end();
}
module.exports={renderReceipt};
