"use strict";
const crypto=require("node:crypto");
const fs=require("node:fs");
const path=require("node:path");
const {AsyncLocalStorage}=require("node:async_hooks");
const QRCode=require("qrcode");
const {pool}=require("../config/db");
const storage=new AsyncLocalStorage();
const logo=fs.readFileSync(path.join(__dirname,"../assets/evans-official-logo.png"));
const thermalLogo=fs.readFileSync(path.join(__dirname,"../assets/evans-thermal-logo.png"));
const COMPANY="Evans Cobbina Trading Enterprise";
const LOGO_ASPECT=810/540;
function drawReportLogo(doc,{width=105,align="center"}={}){
 const left=doc.page.margins.left,right=doc.page.width-doc.page.margins.right;
 const w=Math.min(width,right-left),h=w/LOGO_ASPECT,y=doc.y;
 const x=align==="left"?left:align==="right"?right-w:left+(right-left-w)/2;
 doc.image(logo,x,y,{width:w,height:h});
 doc.x=left;doc.y=y+h+7;
}

const matches=p=>/^\/(?:receipts\/sales\/\d+\/pdf|stock-transfers\/\d+\/pdf|exports\/[^/]+|treasury\/(?:bank|momo)\/export|daily-closing\/(?:export\.xlsx|report\.pdf|report\.doc)|customer-debt-reports\/pdf|customer-statement-workspace\/export\/[^/]+|activity-log\/export\.(?:xlsx|pdf|doc|csv)|spare-parts\/stock-counts\/\d+\/export)$/.test(p);
function origin(){const url=new URL(process.env.FRONTEND_URL||process.env.EVANS_PUBLIC_ORIGIN);if(url.protocol!=="https:"||url.hostname.includes("chalin03")||url.username||url.password)throw Error("Invalid Evans verification origin");return url.origin;}
function proof(){return storage.getStore();}
function consume(){const p=proof();if(p)p.stamped=true;return p;}
function recordReceipt(sale,branch){const p=proof();if(p){p.saleId=Number(sale.id);p.reference=String(sale.receipt_number);p.amount=Number(sale.total).toFixed(2);p.branch=branch;p.receipt=true;}}
async function middleware(req,res,next){
 if(process.env.EVANS_RAILWAY_ONLY!=="true"||req.method!=="GET"||!matches(req.path))return next();
 // Invoked after authentication; all original authorization remains in the route.
 try{
  const token=crypto.randomBytes(24).toString("base64url"),url=origin()+"/verify/"+token;
  const p={token,url,qr:await QRCode.toBuffer(url,{errorCorrectionLevel:"M",margin:4,width:320}),stamped:false,branchId:Number(req.user?.branch_id||req.user?.default_branch_id)||null,userId:req.user?.id||null,kind:req.path.split("/")[1]};
  const hash=crypto.createHash("sha256");
  const write=res.write,end=res.end;
  function update(chunk,encoding){if(chunk!==undefined&&chunk!==null&&typeof chunk!=="function")hash.update(Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk,typeof encoding==="string"?encoding:undefined));}
  res.write=function(chunk,enc,...args){update(chunk,enc);return write.call(this,chunk,enc,...args);};
  let ending=false;
  res.end=function(chunk,enc,...args){
   if(ending)return this;
   if(!p.stamped||res.statusCode!==200||!res.getHeader("Content-Disposition"))return end.call(this,chunk,enc,...args);
   ending=true;update(chunk,enc);
   const digest=hash.digest("hex");
   const fileName=String(res.getHeader("Content-Disposition")).match(/filename="([^"]+)"/i)?.[1]||"Evans business document";
   const row=[crypto.createHash("sha256").update(token).digest("hex"),digest,p.receipt?"sales receipt":p.kind,fileName.slice(0,240),p.branchId,p.userId,p.saleId||null,p.reference||null,p.amount||null,p.branch||null];
   // Register the exact output before completing the download. A failed write must
   // never leave a downloadable file presented as an officially verified issue.
   pool.query("INSERT INTO evans_document_issues (token_hash,file_sha256,document_kind,filename,branch_id,issued_by,sale_id,receipt_reference,receipt_total,branch_name) VALUES (?,?,?,?,?,?,?,?,?,?)",row)
    .then(()=>end.call(res,chunk,enc,...args)).catch(e=>{console.error("Evans document issue registration failed:",e.code||e.name);res.destroy();});
   return this;
  };
  storage.run(p,next);
 }catch(e){console.error("Evans document proof initialization:",e.code||e.name);return res.status(503).json({message:"Document verification is unavailable. Please try again."});}
}
function pdfSeal(doc){
 const p=consume();if(!p)return;
 // Dedicated verification panel follows report content, not an overlapping overlay.
 doc.addPage();
 const left=doc.page.margins.left, width=doc.page.width-left-doc.page.margins.right;
 const top=doc.y;
 doc.rect(left,top,width,5).fill("#FFC400");doc.y=top+17;
 drawReportLogo(doc,{width:155,align:"left"});
 doc.fillColor("#092552").font("Helvetica-Bold").fontSize(21).text("Document verification",{width});
 doc.moveDown(.3).font("Helvetica").fontSize(10).fillColor("#55667B").text(COMPANY,{width});
 doc.moveDown(1);
 const panelTop=doc.y,boxHeight=150;
 doc.roundedRect(left,panelTop,width,boxHeight,7).strokeColor("#CFD9E5").stroke();
 doc.image(p.qr,left+12,panelTop+12,{width:115});
 const rightX=left+143,rightW=width-157;
 doc.font("Helvetica-Bold").fontSize(12).fillColor("#092552").text("Confirm authenticity",rightX,panelTop+15,{width:rightW});
 doc.font("Helvetica").fontSize(10).fillColor("#34465A").text("Scan the code to confirm that Evans issued this document. Compare the downloaded file on the verification page to detect changes.",rightX,panelTop+39,{width:rightW,lineGap:3});
 doc.font("Helvetica-Bold").fontSize(10).fillColor("#174D88").text("Open verification page",rightX,panelTop+112,{width:rightW,link:p.url,underline:true});
 doc.x=left;doc.y=panelTop+boxHeight+12;
 doc.font("Helvetica").fontSize(8).fillColor("#55667B").text(p.url,{width,link:p.url,underline:true});
}
function workbookSeal(book){
 const p=consume();if(!p)return;
 const sheet=book.addWorksheet("Evans verification");
 sheet.columns=[{width:32},{width:36},{width:32}];
 sheet.getRow(1).height=30;sheet.mergeCells("A1:C1");sheet.getCell("A1").value=COMPANY;sheet.getCell("A1").font={bold:true,color:{argb:"FFFFFFFF"},size:15};sheet.getCell("A1").alignment={vertical:"middle",horizontal:"center"};sheet.getCell("A1").fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF092552"}};
 sheet.getRow(2).height=7;sheet.mergeCells("A2:C2");sheet.getCell("A2").fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFFFC400"}};
 sheet.addImage(book.addImage({buffer:logo,extension:"png"}),{tl:{col:0,row:3},ext:{width:196,height:196/LOGO_ASPECT}});
 sheet.addImage(book.addImage({buffer:p.qr,extension:"png"}),{tl:{col:1,row:3},ext:{width:170,height:170}});
 sheet.getRow(14).height=30;sheet.mergeCells("A14:C14");sheet.getCell("A14").font={bold:true,color:{argb:"FF092552"},size:12};sheet.getCell("A14").alignment={vertical:"middle",wrapText:true};sheet.getCell("A14").value="Scan to verify issue; compare the original file to detect changes.";
 sheet.getRow(15).height=25;sheet.mergeCells("A15:C15");sheet.getCell("A15").value={text:p.url,hyperlink:p.url};sheet.getCell("A15").font={color:{argb:"FF174D88"},underline:true};
}
function docxSeal(files){
 const p=consume();if(!p)return files;
 const xml=files.find(f=>f.name==="word/document.xml"),rels=files.find(f=>f.name==="word/_rels/document.xml.rels"),types=files.find(f=>f.name==="[Content_Types].xml");
 if(!xml||!rels||!types)throw Error("Unexpected Word package");
 const drawing=(id,rel,cx,cy=cx)=>`<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Evans verification artwork"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="0" name="Evans artwork"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rel}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
 const para=(t,heading=false)=>`<w:p><w:pPr><w:spacing w:before="100" w:after="100"/></w:pPr><w:r><w:rPr><w:color w:val="${heading?"092552":"34465A"}"/><w:sz w:val="${heading?"30":"20"}"/>${heading?"<w:b/>":""}</w:rPr><w:t>${t}</w:t></w:r></w:p>`;
 xml.data=xml.data.replace("<w:body>","<w:body>"+drawing(90001,"rIdEvansLogo",1800000,1200000)).replace(/<w:sectPr[ >]/,m=>para("EVANS — DOCUMENT VERIFICATION",true)+drawing(90002,"rIdEvansQR",1500000)+para(p.url)+para("Scan to confirm the issue record and compare your original digital file.")+m);
 rels.data=rels.data.replace("</Relationships>",'<Relationship Id="rIdEvansLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/evans-logo.png"/><Relationship Id="rIdEvansQR" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/evans-qr.png"/></Relationships>');
 if(!types.data.includes('Extension="png"'))types.data=types.data.replace("</Types>",'<Default Extension="png" ContentType="image/png"/></Types>');
 files.push({name:"word/media/evans-logo.png",data:logo},{name:"word/media/evans-qr.png",data:p.qr});
 return files;
}
function csvSeal(csv){const p=consume();return p?String(csv)+"\r\n\"Evans document verification\",\""+p.url+"\"\r\n":csv;}
module.exports={COMPANY,logo,drawReportLogo,thermalLogo,proof,consume,recordReceipt,matches,middleware,pdfSeal,workbookSeal,csvSeal,docxSeal};
