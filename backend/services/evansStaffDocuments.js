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
 // Original corporate security-inspired artwork, not a government credential.
 const waves=(dark=false)=>{doc.save().rect(0,0,243,153).clip();for(let i=0;i<23;i++){doc.strokeColor(dark?"#3865A0":"#AFCAE4").lineWidth(.30).opacity(dark?.65:.65).moveTo(-15,39+i*4).bezierCurveTo(61,2+i*4,115,115-i*2,260,24+i*4).stroke();}doc.restore();};
 doc.rect(0,0,243,153).fill("#F5F8FC");waves();doc.save().opacity(.1).image(logo,88,47,{fit:[150,99]});doc.restore();
 doc.rect(0,0,243,37).fill(navy);doc.polygon([0,37],[243,37],[243,29],[178,29],[155,37]).fill(gold);
 doc.roundedRect(9,6,47,29,3).fill("#FFFFFF");doc.image(logo,10,7,{fit:[45,27]});
 txt("EVANS COBBINA",63,8,169,11,true,"#FFFFFF");txt("TRADING ENTERPRISE",63,21,169,7,true,"#F6C339");
 doc.roundedRect(8,45,75,91,4).fill("#D7E3F1");photo(10,47,71,87);doc.roundedRect(8,45,75,91,4).lineWidth(.8).strokeColor("#859BB8").stroke();
 txt("EMPLOYEE IDENTITY CARD",92,45,143,6.8,true,navy);txt(u.full_name,92,57,143,13,true,navy,"left",28);
 txt(u.job_title||u.role,92,87,143,8.5,true,ink,"left",13);
 txt("STAFF NO.",92,105,53,6,true,muted);txt(u.staff_id,92,113,144,13,true,navy);
 txt(branch(u),92,128,143,7,false,ink,"left",9);
 doc.rect(0,142,243,11).fill(navy);txt("COMPANY PERSONNEL  •  AUTHORIZED STAFF",5,144,233,6.5,true,"#FFFFFF","center",8);
 doc.addPage();doc.rect(0,0,243,153).fill(navy);waves(true);doc.save().opacity(.12).image(logo,110,39,{fit:[135,100]});doc.restore();doc.rect(0,0,243,4).fill(gold);
 txt("EVANS  /  STAFF CREDENTIAL",10,11,223,10,true,"#FFFFFF");txt("DIGITAL ISSUE VERIFICATION",10,24,223,6.5,true,gold);
 doc.roundedRect(10,39,88,88,4).fill("#FFFFFF");doc.image(qr,13,42,{width:82});
 txt(u.staff_id,109,42,124,12,true,gold);txt("Scan to confirm issuance. This card identifies company staff only.",109,59,124,8,false,"#FFFFFF","left",40);
 txt("ISSUED",109,104,124,6,true,gold);txt(new Date().toISOString().slice(0,10),109,113,124,8,true,"#FFFFFF");
 doc.rect(0,135,243,18).fill("#071A3C");txt("Return lost cards to Evans management.",8,140,227,7,false,"#FFFFFF","center",9);
 }else{
 const W=523;doc.rect(0,0,595,12).fill(navy);doc.polygon([0,12],[595,12],[595,20],[405,20]).fill(gold);doc.save().opacity(.055).image(logo,105,330,{fit:[385,260]});doc.restore();doc.rect(36,36,W,5).fill(gold);doc.image(logo,36,52,{fit:[135,90]});txt("EVANS COBBINA\nTRADING ENTERPRISE",230,58,329,15,true,navy,"right");txt(appointment?"HUMAN RESOURCES / DRAFT":"PERSONNEL RECORD / CONFIDENTIAL",230,98,329,9,true,muted,"right");doc.strokeColor("#D4DEEA").moveTo(36,150).lineTo(559,150).stroke();
 txt(appointment?"Appointment letter":"Staff profile & registration",36,165,W,25,true,navy);txt("Staff ID: "+u.staff_id+"    •    "+branch(u),36,200,W,11,false,muted);
 if(appointment){
 txt("DRAFT — FOR MANAGEMENT REVIEW AND SIGNATURE",36,225,W,10,true,navy);txt("Date: "+u.appointment_date,36,252,W,11);
 txt("Dear "+u.full_name+",",36,283,W,12,true);txt("Evans Cobbina Trading Enterprise proposes your appointment as "+u.job_title+". The recorded employment details for this personnel appointment are:",36,317,W,11);
 let y=377;for(const [k,v] of [["Position",u.job_title],["Department",u.department],["Employment type",u.employment_type],["Start date",u.employment_start],["Work location",branch(u)]]){txt(k,36,y,145,10,true,muted);txt(v,185,y,374,11,true);y+=31;}
 txt(Number(u.payroll_enabled)?"Recorded monthly base salary: GHS "+Number(u.monthly_salary).toFixed(2)+". Working hours, duties, deductions and all other terms require management review and approval. This unsigned draft is not a binding employment agreement.":"Compensation, working hours, duties and other employment terms must be agreed separately and approved by management. This unsigned draft is not a binding employment agreement.",36,550,W,10);
 doc.strokeColor("#75869B").moveTo(36,645).lineTo(252,645).moveTo(310,645).lineTo(559,645).stroke();txt("Authorized management signature",36,651,216,9,false,muted);txt("Employee acknowledgement",310,651,249,9,false,muted);
 }else{
 photo(446,224,100,125);txt(u.full_name,36,229,395,18,true);txt(u.job_title||u.role,36,260,395,11,false,muted);
 let y=298;const rows=[["Account / role",u.username+" / "+u.role],["Phone",u.phone],["Email",u.email],["Department",u.department],["Employment type",u.employment_type],["Employment start",u.employment_start],["Appointment date",u.appointment_date],["Date of birth",u.date_of_birth],["Address",u.address],["Emergency contact",u.emergency_contact_name],["Emergency phone",u.emergency_contact_phone]];
 for(const [k,v] of rows){const w=y<352?245:358;if(y>=362)doc.roundedRect(36,y-5,W,27,3).fillOpacity(.65).fill("#F0F4F9").fillOpacity(1);txt(k,42,y,149,9,true,muted);txt(v,190,y,w,10,false,ink,"left",25);y+=32;}
 }
 doc.strokeColor("#D4DEEA").moveTo(36,700).lineTo(559,700).stroke();doc.image(qr,36,713,{width:80});txt("VERIFY THIS DOCUMENT",130,719,429,10,true,navy);txt("Scan to confirm issue by Evans. "+(appointment?"Verification confirms issuance, not approval or signature.":"Personal information — share only with authorized recipients."),130,739,429,10,false,muted);txt("Evans Cobbina Trading Enterprise",130,776,429,9,true,navy);
 }
 doc.end();
 });
}
module.exports={staffDocument};
