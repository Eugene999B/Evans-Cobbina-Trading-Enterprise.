"use strict";
const PDFDocument=require("pdfkit"),path=require("path");
const logo=path.join(__dirname,"../assets/evans-official-logo.png"),navy="#092552",gold="#F6C339",ink="#1A2F49",muted="#536579";
const branch=u=>Number(u.can_access_all_branches)?"Takyikrom & Besease":u.branch_name||"Not assigned";
const value=v=>String(v??"Not recorded");
function staffDocument(u,kind,qr){
 return new Promise((resolve,reject)=>{
 const card=kind==="card",appointment=kind==="appointment";
 const doc=new PDFDocument({size:card?[243,153]:"A4",margin:card?0:36,autoFirstPage:true,info:{Title:card?"Evans staff identity":appointment?"Evans appointment letter draft":"Evans staff profile",Author:"Evans Cobbina Trading Enterprise"}});
 const chunks=[];doc.on("data",b=>chunks.push(b));doc.on("end",()=>resolve(Buffer.concat(chunks)));doc.on("error",reject);
 const txt=(t,x,y,w,size=10,b=false,color=ink,align="left",height)=>doc.font(b?"Helvetica-Bold":"Helvetica").fontSize(size).fillColor(color).text(value(t),x,y,{width:w,align,...(height?{height,ellipsis:true}:{})});
 const photo=(x,y,w,h)=>{doc.roundedRect(x,y,w,h,5).fill("#E8EEF5");if(u.photo){try{doc.save().roundedRect(x,y,w,h,5).clip().image(u.photo,x,y,{cover:[w,h],align:"center",valign:"center"}).restore();return}catch(e){doc.restore()}}txt(String(u.full_name||"E").replace(/\[DEMO\]/g,"").trim().split(/\s+/).slice(0,2).map(w=>w[0]).join("").toUpperCase(),x,y+h/2-10,w,20,true,navy,"center");};
 if(card){
 // Original Evans corporate credential. Physical CR80, front and back.
 const W=243,H=153,white="#FFFFFF",deep="#071B3F",steel="#D2E2EF";
 const pattern=(dark)=>{doc.save().rect(0,0,W,H).clip();for(let i=0;i<32;i++){const x=i*9-30;doc.strokeColor(dark?"#305488":"#DBE8F1").lineWidth(.32).moveTo(x,0).bezierCurveTo(x+75,40,x-40,100,x+65,153).stroke();}doc.restore()};
 const fit=(t,x,y,w,size,min,b,color,h=16)=>{const v=value(t);doc.font(b?"Helvetica-Bold":"Helvetica");while(size>min&&(doc.fontSize(size).heightOfString(v,{width:w})>h))size-=.35;txt(v,x,y,w,size,b,color,"left",h)};
 const bands=()=>{doc.polygon([0,0],[243,0],[243,4],[54,4],[37,10],[0,10]).fill(gold);doc.rect(0,150,W,3).fill(gold);};
 const main=doc.linearGradient(0,0,W,H).stop(0,"#FCFDFE").stop(1,"#DBE9F4");doc.rect(0,0,W,H).fill(main);pattern(false);
 const side=doc.linearGradient(0,0,92,H).stop(0,"#071D41").stop(.8,"#1A4678").stop(1,"#0B244D");doc.polygon([0,0],[99,0],[85,153],[0,153]).fill(side);bands();
 doc.save().opacity(.085).image(logo,103,39,{fit:[134,91],align:"center",valign:"center"});doc.restore();
 doc.roundedRect(10,16,70,84,5).fill("#FFF");photo(12,18,66,80);doc.roundedRect(10,16,70,84,5).strokeColor(gold).lineWidth(1).stroke();
 if(!u.photo)txt("PHOTO NOT ON FILE",12,86,66,5.5,true,navy,"center",8);
 txt("STAFF NUMBER",10,108,72,5.7,true,"#E7CF8B");fit(u.staff_id,10,117,75,11,8,true,white,13);
 txt("PERSONNEL ACCESS",10,137,73,5.6,true,white);
 doc.image(logo,105,9,{fit:[47,31]});txt("EVANS COBBINA",157,13,80,7.7,true,deep);txt("TRADING ENTERPRISE",157,23,82,6.2,true,deep);
 doc.strokeColor("#ADC3D8").lineWidth(.45).moveTo(103,43).lineTo(234,43).stroke();
 txt("EMPLOYEE IDENTITY CARD",103,48,131,6.4,true,"#416183");
 fit(u.full_name,103,59,132,15,8.4,true,deep,33);
 txt("POSITION",103,94,129,5.7,true,"#45627C");fit(u.job_title||u.role,103,103,131,9,6.8,true,deep,14);
 txt("WORK LOCATION",103,120,131,5.7,true,"#45627C");fit(branch(u),103,128,131,9,6.8,true,deep,14);
 doc.addPage();
 const back=doc.linearGradient(0,0,W,H).stop(0,"#0B244D").stop(1,"#153C6E");doc.rect(0,0,W,H).fill(back);pattern(true);bands();
 doc.save().opacity(.065).image(logo,110,35,{fit:[128,87]});doc.restore();
 fit("EVANS COBBINA TRADING ENTERPRISE",11,12,221,9.6,8,true,white,13);
 txt("EMPLOYEE IDENTIFICATION",11,26,221,6.6,true,"#EFD17B");
 doc.strokeColor("#D8B763").lineWidth(.55).moveTo(11,35).lineTo(232,35).stroke();
 doc.roundedRect(11,41,87,87,5).fill(white);doc.image(qr,13,43,{width:83});
 txt("SCAN TO VERIFY",11,132,87,6.8,true,"#F3D57C","center",9);
 txt("STAFF NUMBER",109,44,123,6.4,true,"#F3D57C");
 fit(u.staff_id,109,55,123,15,9.5,true,white,20);
 doc.strokeColor("#7897B7").lineWidth(.45).moveTo(109,81).lineTo(232,81).stroke();
 txt("DATE ISSUED",109,88,123,6.4,true,"#F3D57C");
 const issued=new Intl.DateTimeFormat("en-GB",{day:"2-digit",month:"short",year:"numeric",timeZone:"Africa/Accra"}).format(new Date());
 fit(issued,109,99,123,11,8,true,white,14);
 txt("If found, return to Evans management.",109,128,123,6.7,false,"#E0ECFA","left",17);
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
