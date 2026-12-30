"use strict";
const PDFDocument=require("pdfkit"),path=require("path");
const logo=path.join(__dirname,"../assets/evans-official-logo.png"),navy="#092552",gold="#F6C339",ink="#1A2F49",muted="#536579";
const branch=u=>Number(u.can_access_all_branches)?"Takyikrom & Besease":u.branch_name||"Not assigned";
const value=v=>String(v||"Not recorded");
function staffDocument(u,kind,qr){
 return new Promise((resolve,reject)=>{
 const card=kind==="card",appointment=kind==="appointment";
 const doc=new PDFDocument({size:card?[243,153]:"A4",margin:card?0:36,autoFirstPage:true,info:{Title:card?"Evans staff identity":appointment?"Evans appointment letter draft":"Evans staff profile",Author:"Evans Cobbina Trading Enterprise"}});
 const chunks=[];doc.on("data",b=>chunks.push(b));doc.on("end",()=>resolve(Buffer.concat(chunks)));doc.on("error",reject);
 const txt=(t,x,y,w,size=10,b=false,color=ink,align="left",height)=>doc.font(b?"Helvetica-Bold":"Helvetica").fontSize(size).fillColor(color).text(value(t),x,y,{width:w,align,...(height?{height,ellipsis:true}:{})});
 const photo=(x,y,w,h)=>{doc.roundedRect(x,y,w,h,5).fill("#E8EEF5");if(u.photo){try{doc.save().roundedRect(x,y,w,h,5).clip().image(u.photo,x,y,{cover:[w,h],align:"center",valign:"center"}).restore();return}catch(e){doc.restore()}}txt(String(u.full_name||"E").replace(/\[DEMO\]/g,"").trim().split(/\s+/).slice(0,2).map(w=>w[0]).join("").toUpperCase(),x,y+h/2-10,w,20,true,navy,"center");};
 if(card){
 doc.rect(0,0,243,153).fill("#fff");doc.rect(0,0,243,7).fill(gold);doc.image(logo,10,12,{fit:[66,44]});txt("STAFF IDENTITY",84,17,150,10,true,navy);txt(branch(u),84,31,146,7,false,muted);
 photo(10,57,61,76);txt("EMPLOYEE NAME",83,59,150,6,true,muted);txt(u.full_name,83,69,151,13,true,navy,"left",31);txt(u.job_title||u.role,83,101,151,8,false,ink,"left",12);txt(u.staff_id,83,115,154,12,true,navy);doc.rect(0,140,243,13).fill(navy);txt("EVANS  •  AUTHORIZED STAFF",8,143,226,7,true,"#FFFFFF","center",8);
 doc.addPage();doc.rect(0,0,243,153).fill(navy);doc.rect(0,0,243,5).fill(gold);txt("VERIFY STAFF ID",12,13,219,10,true,"#FFFFFF");doc.roundedRect(12,30,90,90,4).fill("#FFFFFF");doc.image(qr,16,34,{width:82});txt(u.staff_id,113,35,120,12,true,gold);txt("Scan to confirm this card was issued by Evans. Report lost cards to management.",113,54,120,8,false,"#FFFFFF","left",56);txt("Issued "+new Date().toISOString().slice(0,10),113,112,120,7,false,"#FFFFFF");txt("Property of Evans Cobbina Trading Enterprise",12,137,219,7,false,"#FFFFFF","center",10);
 }else{
 const W=523;doc.rect(36,36,W,5).fill(gold);doc.image(logo,36,52,{fit:[135,90]});txt("EVANS COBBINA\nTRADING ENTERPRISE",230,58,329,15,true,navy,"right");txt(appointment?"HUMAN RESOURCES / DRAFT":"PERSONNEL RECORD / CONFIDENTIAL",230,98,329,9,true,muted,"right");doc.strokeColor("#D4DEEA").moveTo(36,150).lineTo(559,150).stroke();
 txt(appointment?"Appointment letter":"Staff profile & registration",36,165,W,25,true,navy);txt("Staff ID: "+u.staff_id+"    •    "+branch(u),36,200,W,11,false,muted);
 if(appointment){
 txt("DRAFT — FOR MANAGEMENT REVIEW AND SIGNATURE",36,225,W,10,true,navy);txt("Date: "+u.appointment_date,36,252,W,11);
 txt("Dear "+u.full_name+",",36,283,W,12,true);txt("Evans Cobbina Trading Enterprise proposes your appointment as "+u.job_title+". The recorded employment details for this personnel appointment are:",36,317,W,11);
 let y=377;for(const [k,v] of [["Position",u.job_title],["Department",u.department],["Employment type",u.employment_type],["Start date",u.employment_start],["Work location",branch(u)]]){txt(k,36,y,145,10,true,muted);txt(v,185,y,374,11,true);y+=31;}
 txt("Compensation, working hours, duties and other employment terms must be agreed separately and approved by management. This unsigned draft is not a binding employment agreement.",36,550,W,10);
 doc.strokeColor("#75869B").moveTo(36,645).lineTo(252,645).moveTo(310,645).lineTo(559,645).stroke();txt("Authorized management signature",36,651,216,9,false,muted);txt("Employee acknowledgement",310,651,249,9,false,muted);
 }else{
 photo(446,224,100,125);txt(u.full_name,36,229,395,18,true);txt(u.job_title||u.role,36,260,395,11,false,muted);
 let y=298;const rows=[["Account / role",u.username+" / "+u.role],["Phone",u.phone],["Email",u.email],["Department",u.department],["Employment type",u.employment_type],["Employment start",u.employment_start],["Appointment date",u.appointment_date],["Date of birth",u.date_of_birth],["Address",u.address],["Emergency contact",u.emergency_contact_name],["Emergency phone",u.emergency_contact_phone]];
 for(const [k,v] of rows){const w=y<352?245:358;txt(k,36,y,155,9,true,muted);txt(v,190,y,w,10,false,ink,"left",30);y+=32;}
 }
 doc.strokeColor("#D4DEEA").moveTo(36,700).lineTo(559,700).stroke();doc.image(qr,36,713,{width:80});txt("VERIFY THIS DOCUMENT",130,719,429,10,true,navy);txt("Scan to confirm issue by Evans. "+(appointment?"Verification confirms issuance, not approval or signature.":"Personal information — share only with authorized recipients."),130,739,429,10,false,muted);txt("Evans Cobbina Trading Enterprise",130,776,429,9,true,navy);
 }
 doc.end();
 });
}
module.exports={staffDocument};
