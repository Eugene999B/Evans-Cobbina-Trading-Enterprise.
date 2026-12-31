"use strict";
const PDFDocument=require("pdfkit");
const {thermalLogo,logo,proof,consume,COMPANY}=require("./evansDocumentProof");
const money=n=>Number(n||0).toLocaleString("en-GH",{minimumFractionDigits:2,maximumFractionDigits:2});
const safe=v=>String(v??"").trim()||"—";
const voided=s=>Number(s.is_voided)===1||["cancelled","voided"].includes(s.sale_status);
const date=v=>new Date(v).toLocaleString("en-GB",{timeZone:"Africa/Accra"});
function renderReceipt(res,sale,items,branch,settings,wide=false){
 const p=proof();if(!p)throw Error("Verification context required");
 const W=wide?595.28:226.77,M=wide?36:9,I=W-2*M;
 const navy=wide?"#092552":"#000000",gold=wide?"#F4BE27":"#000000",ink=wide?"#26374B":"#000000",muted=wide?"#53667C":"#000000";
 const d=new PDFDocument({autoFirstPage:false,margin:0,info:{Title:"Evans receipt "+sale.receipt_number,Author:COMPANY}});
 const font=(b=false,s=9,c=ink)=>d.font(b?"Helvetica-Bold":"Helvetica").fontSize(s).fillColor(c);
 const measure=new PDFDocument({size:[W,12000],margin:0});measure.on("data",()=>{});
 const h=(v,w,b=false,s=9)=>measure.font(b?"Helvetica-Bold":"Helvetica").fontSize(s).heightOfString(safe(v),{width:w,lineGap:1});
 const t=(v,x,y,w,b=false,s=9,a="left",c=ink)=>font(b,s,c).text(safe(v),x,y,{width:w,align:a,lineGap:1});
 const num=(v,x,y,w,b=false,s=9)=>{while(s>5&&font(b,s).widthOfString(safe(v))>w)s-=.25;t(v,x,y,w,b,s,"right")};
 const ref=safe(sale.receipt_number),status=voided(sale)?"VOIDED — NOT VALID INCOME":"SALES RECEIPT";
 const info=[["Branch",branch],["Date",date(sale.created_at)],["Customer",sale.customer_name||"Walk-in customer"],["Phone",sale.customer_phone||"—"],["Served by",sale.staff_name||"—"],["Issued by",settings.printed_by||"—"],["Payment",sale.payment_type],...(voided(sale)?[["Void reason",sale.void_reason||"Not recorded"]]:[])];
 const rows=items.map(i=>({i,h:wide?Math.max(29,h(i.product_name,I*.49,true,10)+14):h(i.product_name,I,true,9)+23}));
 const infoH=info.reduce((n,[k,v])=>n+Math.max(14,h(v,I*.64,false,8)+4),0);
 const height=wide?841.89:Math.min(12000,Math.max(440,475+infoH+h(ref,I,true,10)+rows.reduce((n,r)=>n+r.h,0)));
 d.pipe(res);d.addPage({size:[W,height],margin:0});let y=M;
 function line(dashed=false){d.save().strokeColor(wide?"#C7D2DF":"#000").lineWidth(.5);if(dashed)d.dash(2,{space:2});d.moveTo(M,y).lineTo(W-M,y).stroke().restore();y+=8}
 function header(continued=false){
 if(wide){
 d.rect(M,y,I,5).fill(gold);y+=16;const top=y;
 if(!continued)d.image(logo,M,top,{fit:[150,100]});
 const xx=continued?M:M+170,ww=W-M-xx;
 t(continued?"Sales receipt / continued":"Sales receipt",xx,top,ww,true,continued?17:28,"right",navy);
 t(ref,xx,top+(continued?25:37),ww,true,12,"right",navy);
 if(!continued){t(branch,xx,top+61,ww,false,10,"right",muted);t(date(sale.created_at),xx,top+77,ww,false,10,"right",muted);y=top+112;}else y=top+51;
 if(!continued&&settings.business_phone){t(settings.business_phone,M,y,I,false,9,"right",muted);y+=14}
 }else{
 if(!continued){const lw=132;d.image(logo,(W-lw)/2,y,{width:lw});y+=lw*540/810+5;t(COMPANY,M,y,I,true,7.5,"center");y+=20;}
 t(continued?"RECEIPT CONTINUED":status,M,y,I,true,11,"center");y+=17;t(ref,M,y,I,true,10,"center");y+=h(ref,I,true,10)+6;
 if(!continued&&settings.business_phone){t(settings.business_phone,M,y,I,false,8,"center");y+=13;}
 }
 if(wide&&voided(sale)){d.rect(M,y,I,22).fill("#FCE9E9");t(status,M+6,y+5,I-12,true,10,"center","#A4222A");y+=28;}
 line(!wide);
 }
 function detail(k,v){const labelW=I*.33,sz=wide?10:8;const rh=Math.max(wide?18:14,h(v,I-labelW-5,false,sz)+4);t(k,M,y,labelW,true,sz,"left",muted);t(v,M+labelW+5,y,I-labelW-5,false,sz);y+=rh}
 function tableHead(){if(wide){d.rect(M,y,I,25).fill("#EAF0F7");t("DESCRIPTION",M+8,y+8,I*.48,true,8,"left",navy);t("QTY",M+I*.50,y+8,I*.10,true,8,"right",navy);t("UNIT PRICE",M+I*.61,y+8,I*.17,true,8,"right",navy);t("AMOUNT",M+I*.79,y+8,I*.19,true,8,"right",navy);y+=33;}else{t("ITEM / QTY × PRICE",M,y,I*.66,true,8);t("AMOUNT",M+I*.68,y,I*.32,true,8,"right");y+=16}}
 header();for(const [k,v] of info){if(wide&&["Branch","Date"].includes(k))continue;detail(k,v)}line(!wide);tableHead();
 for(const {i,h:rh} of rows){
 if(y+rh>height-M-14){d.addPage({size:[W,height],margin:0});y=M;header(true);tableHead();}
 if(wide){t(i.product_name,M+8,y,I*.48,true,10);num(i.quantity,M+I*.50,y,I*.10,false,10);num(money(i.unit_price),M+I*.61,y,I*.17,false,10);num(money(i.line_total),M+I*.79,y,I*.19,true,10);y+=rh-7;line();}
 else{t(i.product_name,M,y,I,true,9);y+=h(i.product_name,I,true,9)+3;t(safe(i.quantity)+" × "+money(i.unit_price),M+2,y,I*.62,false,8);num(money(i.line_total),M+I*.65,y,I*.35,true,9);y+=17;}
 }
 const totals=[["Subtotal",sale.subtotal],["Discount",sale.discount_amount],["Tax",sale.tax_amount],["Tendered",sale.amount_tendered],["Paid / settled",sale.amount_paid],...(Number(sale.exchange_credit)>0?[["Return credit applied",sale.exchange_credit],["Other payments",Number(sale.amount_paid)-Number(sale.exchange_credit)]]:[]),["Change",sale.change_due],["Balance",sale.balance]];
 const reserve=(wide?300:236)+(Number(sale.exchange_credit)>0?35:0);
 if(y+reserve>height-M){d.addPage({size:[W,height],margin:0});y=M;header(true);}
 line(!wide);
 if(wide){
 const summaryW=I*.49,sx=W-M-summaryW;const start=y;
 d.rect(M,y,I*.45,86).fill("#F1F5FA");t("PAYMENT SUMMARY",M+10,y+11,I*.45-20,true,9,"left",navy);t(sale.payment_type,M+10,y+29,I*.45-20,true,13,"left",navy);t("All amounts in Ghana cedis (GHS).",M+10,y+53,I*.45-20,false,9,"left",muted);
 for(const [k,v] of totals.slice(0,3)){t(k,sx,y,summaryW*.50,false,10);num(money(v),sx+summaryW*.51,y,summaryW*.49,false,10);y+=17}
 d.rect(sx,y,summaryW,30).fill(navy);t("TOTAL (GHS)",sx+8,y+9,summaryW*.51,true,10,"left","#fff");font(true,13,"#fff").text(money(sale.total),sx+summaryW*.45,y+7,{width:summaryW*.55-8,align:"right"});y+=39;
 for(const [k,v] of totals.slice(3)){t(k,sx,y,summaryW*.50,k==="Balance",10);num(money(v),sx+summaryW*.51,y,summaryW*.49,k==="Balance",10);y+=17}
 y=Math.max(y,start+100)+13;
 d.rect(M,y,I,91).strokeColor("#C7D2DF").stroke();d.image(p.qr,M+8,y+6,{width:78});t("VERIFY RECEIPT",M+98,y+13,I-111,true,11,"left",navy);t("Scan to check the receipt reference, amount and current status. The verification page can compare the original digital PDF.",M+98,y+33,I-111,false,9,"left",muted);font(true,9,navy).text("Open verification page",M+98,y+70,{width:I-111,link:p.url,underline:true});y+=103;
 }else{
 const pair=(k,v,b=false)=>{t(k,M,y,I*.50,b,b?10:8);num(money(v),M+I*.51,y,I*.49,b,b?11:9);y+=b?18:13};
 for(const [k,v] of totals.slice(0,3))pair(k,v);
 y+=2;line(true);pair("TOTAL GHS",sale.total,true);for(const [k,v] of totals.slice(3))pair(k,v,k==="Balance");
 y+=2;line(true);t("SCAN TO VERIFY",M,y,I,true,9,"center");y+=13;d.image(p.qr,(W-77)/2,y,{width:77});y+=81;t("Check receipt reference, amount and validity.",M,y,I,false,7.5,"center");y+=15;
 }
 t("Thank you for trading with Evans.",M,y,I,true,8,"center",navy);
 consume();measure.end();d.end();
}
module.exports={renderReceipt};
