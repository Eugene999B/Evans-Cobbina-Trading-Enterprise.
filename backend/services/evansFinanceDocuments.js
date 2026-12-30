"use strict";
const PDFDocument=require("pdfkit"),QRCode=require("qrcode"),crypto=require("crypto"),{pool}=require("../config/db"),{logo}=require("./evansDocumentProof");
const ExcelModule=require("exceljs"),ExcelJS=ExcelModule.default||ExcelModule,sharp=require("sharp");
const navy="#092552",blue="#17498E",gold="#F4C227",muted="#526579",white="#FFFFFF";
const currency=n=>"GHS "+Number(n).toLocaleString("en-GH",{minimumFractionDigits:2,maximumFractionDigits:2});
const value=(n,unit)=>unit==="GHS"?currency(n):Number(n).toLocaleString("en-GH",{maximumFractionDigits:3});
const cellUnit=(h,row,i)=>/GHS/i.test(h)||(/value/i.test(h)&&row[i+1]==="GHS")?"GHS":"count";
const display=(h,row,i)=>typeof row[i]==="number"?value(row[i],cellUnit(h,row,i)):String(row[i]??"—");
const emph=row=>/^(TOTAL|CHECK|NET RESULT|NET PAY)/i.test(String(row[0]));
const xml=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
async function chartImage(chart,unit){
 const w=1040,h=80+chart.length*64,max=Math.max(1,...chart.map(x=>Math.abs(x[1]))),negative=chart.some(x=>x[1]<0),zero=negative?570:290,span=negative?260:530;
 const bars=chart.map(([label,n],i)=>{const y=60+i*64,bw=Math.abs(n)/max*span;return '<text x="24" y="'+(y+22)+'" font-size="21" fill="#203552">'+xml(label)+'</text><rect x="'+(n<0?zero-bw:zero)+'" y="'+y+'" width="'+Math.max(n===0?0:2,bw)+'" height="29" rx="5" fill="'+(n<0?"#B64949":blue)+'"/><text x="1010" y="'+(y+22)+'" text-anchor="end" font-size="20" font-weight="bold" fill="#092552">'+xml(value(n,unit))+'</text>'}).join("");
 return sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'"><rect width="100%" height="100%" rx="14" fill="#F1F5FA"/><text x="24" y="32" font-size="20" font-weight="bold" fill="#092552">REPORT COMPARISON</text><line x1="'+zero+'" x2="'+zero+'" y1="50" y2="'+(h-20)+'" stroke="#A7B9D0"/><g font-family="Arial,sans-serif">'+bars+'</g></svg>')).png().toBuffer();
}
const fill=c=>({type:"pattern",pattern:"solid",fgColor:{argb:"FF"+c.slice(1)}});
const font=(size,color=navy,bold=false)=>({name:"Calibri",size,bold,color:{argb:"FF"+color.slice(1)}});
function merged(s,range,text,style={}){s.mergeCells(range);const c=s.getCell(range.split(":")[0]);c.value=text;Object.assign(c,style);return c;}
async function workbook(report,qr,url,issuedAt){
 const {title,subtitle,headers,rows,summary=[],chart=[],chartUnit="GHS",note="",coverage=[],sections=[]}=report;
 const b=new ExcelJS.Workbook();b.creator="Evans Cobbina Trading Enterprise";b.created=new Date(issuedAt);const im=b.addImage({buffer:logo,extension:"png"}),q=b.addImage({buffer:qr,extension:"png"});
 const d=b.addWorksheet("Summary",{views:[{showGridLines:false,zoomScale:90}]});d.columns=[{width:3},...Array.from({length:8},()=>({width:16}))];
 for(let i=2;i<=5;i++){d.getRow(i).height=25;for(let j=2;j<=9;j++)d.getCell(i,j).fill=fill(navy);}
 d.addImage(im,{tl:{col:1.15,row:1.18},ext:{width:140,height:94}});
 merged(d,"D2:I3",title,{fill:fill(navy),font:font(22,white,true),alignment:{vertical:"middle",wrapText:true}});
 merged(d,"D4:I5",subtitle,{fill:fill(navy),font:font(12,white),alignment:{vertical:"middle",wrapText:true}});
 const cards=summary.length?summary.slice(0,4):[{label:"Records included",value:rows.length,unit:"count"}];
 cards.forEach((m,i)=>{const r=7+Math.floor(i/2)*3,left=i%2?"F":"B",right=i%2?"I":"E";merged(d,left+r+":"+right+r,m.label,{fill:fill("#E6EDF6"),font:font(12,muted,true),alignment:{indent:1}});const c=merged(d,left+(r+1)+":"+right+(r+2),m.value,{fill:fill("#F1F5FA"),font:font(22,navy,true),alignment:{vertical:"middle",indent:1}});c.numFmt=m.unit==="GHS"?'"GHS" #,##0.00;[Red]("GHS" #,##0.00)':'#,##0.###';});
 let next=14;
 if(chart.length){const png=await chartImage(chart,chartUnit);d.addImage(b.addImage({buffer:png,extension:"png"}),{tl:{col:1,row:13},ext:{width:790,height:Math.round((80+chart.length*64)*790/1040)}});next=15+Math.ceil((80+chart.length*64)*790/1040/20);}
 if(note){merged(d,"B"+next+":I"+(next+3),note,{fill:fill("#FFF6D6"),font:font(12,navy),alignment:{wrapText:true,vertical:"middle",indent:1}});next+=5;}
 merged(d,"B"+next+":I"+next,"Issued "+issuedAt.slice(0,10)+"  |  Open Records for detailed figures",{font:font(11,muted)});
 d.addImage(q,{tl:{col:1,row:next},ext:{width:100,height:100}});
 merged(d,"D"+(next+1)+":I"+(next+2),{text:"Verify original document",hyperlink:url},{font:{...font(12,blue,true),underline:true},alignment:{vertical:"middle"}});
 d.pageSetup={orientation:"landscape",paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:1,printArea:"B2:I"+(next+6)};
 function records(name,hh,rr){
  const s=b.addWorksheet(name,{views:[{state:"frozen",ySplit:7,showGridLines:false,zoomScale:90}]});const end=Math.max(hh.length,4),last=s.getColumn(end).letter;
  for(let i=1;i<=end;i++)s.getColumn(i).width=i<=hh.length?(/description|account \/|reason|account$/i.test(hh[i-1])?40:/reference/i.test(hh[i-1])?24:/date|code|group|status|unit/i.test(hh[i-1])?17:22):16;
  merged(s,"A1:"+last+"2","EVANS COBBINA TRADING ENTERPRISE",{font:font(18,white,true),fill:fill(navy),alignment:{vertical:"middle",indent:1}});
  merged(s,"A3:"+last+"3",name==="Records"?title:name,{font:font(15,navy,true),fill:fill("#E6EDF6")});s.getRow(3).height=24;
  merged(s,"A4:"+last+"5",subtitle,{font:font(12,muted),alignment:{wrapText:true,vertical:"middle"}});s.getRow(4).height=25;
  merged(s,"A6:"+last+"6",rr.length+" records  |  GHS where indicated",{font:font(11,muted)});
  const head=s.getRow(7);head.values=hh;head.height=30;head.eachCell(c=>{c.font=font(11,white,true);c.fill=fill(navy);c.alignment={wrapText:true,vertical:"middle"}});
  rr.forEach((r,i)=>{const row=s.addRow(r);let rh=24;row.eachCell({includeEmpty:true},(c,j)=>{const numeric=typeof c.value==="number";c.font=font(11,navy,emph(r));c.fill=fill(emph(r)?"#FFE9A0":i%2?"#FFFFFF":"#F1F5FA");c.alignment={vertical:"middle",wrapText:true,horizontal:numeric?"right":"left"};if(numeric)c.numFmt=cellUnit(hh[j-1],r,j-1)==="GHS"?'"GHS" #,##0.00;[Red]("GHS" #,##0.00)':'#,##0.###';else rh=Math.max(rh,Math.min(150,16*Math.ceil(String(c.value??"").length/Math.max(8,s.getColumn(j).width-3))+8));});row.height=rh;});
  if(rr.length&&!rr.some(emph))s.autoFilter={from:{row:7,column:1},to:{row:7+rr.length,column:hh.length}};
  s.pageSetup={orientation:hh.length>4?"landscape":"portrait",paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:"1:7"};return s;
 }
 records("Records",headers,rows);sections.forEach((section,i)=>records((i+1)+" "+section.name.slice(0,26),section.headers,section.rows));
 if(chart.length)records("Chart data",["Measure",chartUnit==="GHS"?"Amount (GHS)":"Records"],chart);
 if(coverage.length)records("Source coverage",["Source","Total","Posted","Draft","Pending","Manual review","Reversed"],coverage.map(x=>[x.kind||x.source_kind||x.source,Number(x.total||0),Number(x.posted||0),Number(x.draft||0),Number(x.pending||0),Number(x.manual||0),Number(x.reversed||0)]));
 const v=b.addWorksheet("Verification",{views:[{showGridLines:false}]});v.columns=[{width:27},{width:27},{width:27},{width:27}];merged(v,"A1:D2","DOCUMENT VERIFICATION",{font:font(19,white,true),fill:fill(navy)});merged(v,"A3:D4",subtitle,{font:font(12,muted),alignment:{wrapText:true}});v.addImage(im,{tl:{col:0,row:5},ext:{width:210,height:140}});v.addImage(q,{tl:{col:2,row:5},ext:{width:150,height:150}});merged(v,"A15:D16",{text:"Verify issuance and compare original file",hyperlink:url},{font:{...font(13,blue,true),underline:true}});merged(v,"A17:D19",url,{font:font(10,muted),alignment:{wrapText:true}});
 return Buffer.from(await b.xlsx.writeBuffer());
}
async function pdf(report,qr,url,issuedAt){
 const {title,subtitle,headers,rows,summary=[],chart=[],chartUnit="GHS",note="",sections=[]}=report;
 return new Promise((resolve,reject)=>{
 const doc=new PDFDocument({size:"A4",layout:headers.length>5?"landscape":"portrait",margin:30,bufferPages:true,info:{Title:title,Author:"Evans Cobbina Trading Enterprise"}}),chunks=[];doc.on("data",b=>chunks.push(b));doc.on("end",()=>resolve(Buffer.concat(chunks)));doc.on("error",reject);
 const W=doc.page.width-60,left=30,bottom=()=>doc.page.height-93;let y=0;
 let currentHeaders=headers;function getWidths(hh){const weights=hh.map(h=>/description|reason|account \/|account$/i.test(h)?2.25:/reference/i.test(h)?1.5:/code|unit|date|status/i.test(h)?.95:1.2),sum=weights.reduce((n,x)=>n+x,0),widths=weights.map(w=>W*w/sum);return widths;}let widths=getWidths(headers);
 function tx(s,x,yy,w,size=10,color=navy,bold=false,extra={}){doc.font(bold?"Helvetica-Bold":"Helvetica").fontSize(size).fillColor(color).text(String(s??"—"),x,yy,{width:w,...extra});}
 function top(){doc.rect(0,0,doc.page.width,8).fill(gold);doc.image(logo,left,20,{fit:[92,64]});tx("EVANS COBBINA TRADING ENTERPRISE",132,22,W-102,9,blue,true);tx(title,132,39,W-102,19,navy,true);tx(subtitle,132,66,W-102,10,muted,false,{height:32});y=105;}
 function head(){let x=left;doc.rect(left,y,W,32).fill(navy);currentHeaders.forEach((h,i)=>{tx(h,x+5,y+6,widths[i]-10,8,white,true,{height:23});x+=widths[i]});y+=32;}
 function nextPage(){doc.addPage();top();head();}
 top();
 if(summary.length){const cards=summary.slice(0,4),cw=(W-10)/2;cards.forEach((m,i)=>{const x=left+(i%2)*(cw+10),yy=y+Math.floor(i/2)*53;doc.roundedRect(x,yy,cw,46,5).fill("#F1F5FA");tx(m.label,x+9,yy+6,cw-18,9,muted,true);tx(value(m.value,m.unit),x+9,yy+20,cw-18,15,navy,true,{height:22});});y+=Math.ceil(cards.length/2)*53+6;}
 if(chart.length){const h=22+chart.length*22; if(y+h+30>bottom()){doc.addPage();top();}tx("Report comparison",left,y,W,11,navy,true);y+=19;const max=Math.max(1,...chart.map(x=>Math.abs(x[1]))),neg=chart.some(x=>x[1]<0),start=left+W*.34,span=W*.36,zero=start+(neg?span/2:0),scale=neg?span/2:span;chart.forEach(([label,n])=>{tx(label,left,y,W*.33,9,muted,false,{height:19});doc.rect(start,y+3,span,12).fill("#E6EDF6");if(n)doc.rect(n<0?zero-Math.abs(n)/max*scale:zero,y+3,Math.abs(n)/max*scale,12).fill(n<0?"#B64949":blue);tx(value(n,chartUnit),left+W*.72,y,W*.28,9,navy,true,{align:"right",height:20});y+=22;});y+=7;}
 if(note){doc.font("Helvetica").fontSize(9);const h=doc.heightOfString(note,{width:W-20})+15;if(y+h+35>bottom()){doc.addPage();top();}doc.roundedRect(left,y,W,h,5).fill("#FFF6D6");tx(note,left+10,y+7,W-20,9,navy);y+=h+12;}
 if(y+56>bottom()){doc.addPage();top();}head();
 if(!rows.length){tx("No records for the selected period.",left+5,y+8,W-10,10,muted);y+=30;}
 function drawRows(list){list.forEach((row,i)=>{doc.font("Helvetica").fontSize(9);let h=Math.max(25,...row.map((_,j)=>doc.heightOfString(display(currentHeaders[j],row,j),{width:widths[j]-10})+12));h=Math.min(h,bottom()-137);if(y+h>bottom())nextPage();if(emph(row)||i%2===0)doc.rect(left,y,W,h).fill(emph(row)?"#FFE9A0":"#F1F5FA");let x=left;row.forEach((v,j)=>{tx(display(currentHeaders[j],row,j),x+5,y+5,widths[j]-10,9,navy,emph(row),{height:h-9,align:typeof v==="number"?"right":"left",ellipsis:true});x+=widths[j]});y+=h;});}
 drawRows(rows);for(const section of sections){currentHeaders=section.headers;widths=getWidths(currentHeaders);doc.addPage();top();tx(section.name,left,y,W,13,navy,true);y+=23;head();drawRows(section.rows);if(!section.rows.length){tx("No records for this section.",left,y+8,W,10,muted);}}
 const n=doc.bufferedPageRange().count;for(let i=0;i<n;i++){doc.switchToPage(i);let f=doc.page.height-82;doc.moveTo(left,f).lineTo(left+W,f).strokeColor("#CBD5E4").stroke();doc.image(qr,left,f+4,{width:54});tx("Internal finance report  •  "+issuedAt.slice(0,10),left+66,f+8,W-66,9,navy,true,{height:13});tx("Scan to verify issuance and compare the original file.",left+66,f+23,W-66,8,muted,false,{height:12,link:url});tx("Page "+(i+1)+" of "+n,left+66,f+38,W-66,8,muted,false,{height:12});}doc.end();
 });
}
async function renderFinanceDocument(report,{qr,url,issuedAt=new Date().toISOString()}){return report.format==="xlsx"?workbook(report,qr,url,issuedAt):pdf(report,qr,url,issuedAt);}
async function sendDocument(req,res,report){
 const {title,filename,format="pdf"}=report;if(!["pdf","xlsx"].includes(format))throw Object.assign(Error("Select PDF or Excel."),{status:400});
 const token=crypto.randomBytes(24).toString("base64url"),origin=new URL(process.env.FRONTEND_URL||process.env.EVANS_PUBLIC_ORIGIN);
 if(origin.protocol!=="https:"||origin.hostname.includes("chalin03"))throw Error("Invalid document origin");
 const url=origin.origin+"/verify/"+token,qr=await QRCode.toBuffer(url,{width:300,margin:4}),branch=req.sparePartsBranch;
 const file=await renderFinanceDocument({...report,format},{qr,url}),name=filename.replace(/[^a-zA-Z0-9_.-]/g,"-")+"."+format;
 await pool.query("INSERT INTO evans_document_issues(token_hash,file_sha256,document_kind,filename,branch_id,issued_by,branch_name) VALUES (?,?,?,?,?,?,?)",[crypto.createHash("sha256").update(token).digest("hex"),crypto.createHash("sha256").update(file).digest("hex"),title.slice(0,100),name,branch.id,req.user.id,branch.name]);res.set({"Content-Type":format==="xlsx"?"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"application/pdf","Content-Disposition":'attachment; filename="'+name+'"',"Cache-Control":"private, no-store"}).send(file);
}
module.exports={sendDocument,renderFinanceDocument};
