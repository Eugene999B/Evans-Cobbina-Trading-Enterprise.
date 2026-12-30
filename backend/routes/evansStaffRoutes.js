"use strict";
const express=require("express"),crypto=require("node:crypto"),fs=require("node:fs"),path=require("node:path"),PDFDocument=require("pdfkit"),QRCode=require("qrcode");
const {pool}=require("../config/db");
const {requireAuth}=require("../middleware/authMiddleware");
const {requireRole}=require("../middleware/roleMiddleware");
const {isOriginalSystemAdministrator}=require("../security/systemAdminIdentity");
const router=express.Router();
const logo=fs.readFileSync(path.join(__dirname,"../assets/evans-official-logo.png"));
const ID=id=>"EVS-"+String(id).padStart(6,"0");
const scope="(u.primary_workspace_code='spare_parts' OR (u.role='admin' AND u.category_assignment_status='system_admin'))";
const sql=`SELECT u.id,u.full_name,u.username,u.role,u.phone,u.is_active,u.can_access_all_branches,u.created_at,b.name branch_name,p.job_title,p.department,DATE_FORMAT(p.employment_start,'%Y-%m-%d') employment_start,p.notes FROM users u LEFT JOIN branches b ON b.id=u.default_branch_id LEFT JOIN evans_staff_profiles p ON p.user_id=u.id WHERE ${scope}`;
router.use(requireAuth,requireRole("admin"));
router.get("/",async(req,res,next)=>{try{const [rows]=await pool.query(sql+" ORDER BY u.full_name,u.id");res.json({staff:rows.map(u=>({...u,staff_id:ID(u.id)}))});}catch(e){next(e)}});
router.put("/:id",async(req,res,next)=>{
 const id=Number(req.params.id);if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({message:"Select a valid staff record."});
 const text=(v,n)=>String(v??"").trim().slice(0,n)||null;
 const start=req.body.employment_start||null;if(start&&!/^\d{4}-\d{2}-\d{2}$/.test(start))return res.status(400).json({message:"Choose a valid employment start date."});
 const c=await pool.getConnection();try{await c.beginTransaction();
 const [[u]]=await c.query(sql+" AND u.id=? FOR UPDATE",[id]);if(!u){await c.rollback();return res.status(404).json({message:"Staff record not found."})}
 if(isOriginalSystemAdministrator(u)&&!isOriginalSystemAdministrator(req.user)){await c.rollback();return res.status(403).json({message:"The original administrator profile is protected."})}
 await c.query("INSERT INTO evans_staff_profiles(user_id,job_title,department,employment_start,notes,updated_by) VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE job_title=VALUES(job_title),department=VALUES(department),employment_start=VALUES(employment_start),notes=VALUES(notes),updated_by=VALUES(updated_by)",[id,text(req.body.job_title,120),text(req.body.department,100),start,text(req.body.notes,500),req.user.id]);
 await c.query("INSERT INTO activity_log(branch_id,user_id,action,details) VALUES (?,?,?,?)",[req.user.branch_id||req.user.default_branch_id,req.user.id,"EVANS_STAFF_PROFILE_UPDATED","Updated staff profile "+ID(id)]);
 await c.commit();res.json({message:"Staff profile saved."});}catch(e){await c.rollback();next(e)}finally{c.release()}
});
router.get("/:id/document/:kind",async(req,res,next)=>{try{
 const id=Number(req.params.id),kind=req.params.kind;
 if(!Number.isSafeInteger(id)||id<1||!["card","registration"].includes(kind))return res.status(400).json({message:"Choose a staff ID card or registration record."});
 const [[u]]=await pool.query(sql+" AND u.id=?",[id]);if(!u)return res.status(404).json({message:"Staff record not found."});
 if(!Number(u.is_active))return res.status(409).json({message:"This staff account is disabled. Reactivate it before issuing a new ID document."});
 const token=crypto.randomBytes(24).toString("base64url"),origin=new URL(process.env.FRONTEND_URL||process.env.EVANS_PUBLIC_ORIGIN);
 if(origin.protocol!=="https:"||origin.hostname.includes("chalin03"))throw Error("Evans verification origin invalid");
 const qr=await QRCode.toBuffer(origin.origin+"/verify/"+token,{margin:4,width:300,errorCorrectionLevel:"M"});
 const card=kind==="card",doc=new PDFDocument({size:card?[243,153]:"A4",margin:card?10:45,info:{Title:card?"Evans Staff ID":"Evans Staff Registration",Author:"Evans Cobbina Trading Enterprise"}});
 const chunks=[];const finished=new Promise((resolve,reject)=>{doc.on("data",c=>chunks.push(c));doc.on("end",()=>resolve(Buffer.concat(chunks)));doc.on("error",reject)});
 if(card){
  doc.rect(0,0,243,153).fill("#092552");doc.rect(0,0,243,5).fill("#ffc400");doc.rect(10,12,77,52).fill("#fff");doc.image(logo,12,14,{fit:[73,48]});
  doc.fillColor("#ffcf24").font("Helvetica-Bold").fontSize(8).text("STAFF IDENTITY",97,15,{width:135});doc.fillColor("#fff").fontSize(13).text(u.full_name,97,29,{width:136,ellipsis:true,height:32});
  doc.fontSize(9).font("Helvetica").text(ID(id),97,65,{width:136});doc.text(String(u.role).toUpperCase()+" · "+(u.can_access_all_branches?"Both branches":u.branch_name||"Assigned branch"),97,82,{width:136,height:25,ellipsis:true});
  doc.rect(10,77,67,67).fill("#fff");doc.image(qr,10,77,{width:67});doc.fillColor("#fff").fontSize(7).text("Scan to verify issue",88,113,{width:143});doc.fillColor("#ffcf24").text("EVANS TRADING ENTERPRISE",88,132,{width:145});
 }else{
  doc.rect(45,45,505,5).fill("#ffc400");doc.image(logo,45,65,{fit:[150,100]});doc.fillColor("#092552").font("Helvetica-Bold").fontSize(24).text("Staff registration record",45,190,{width:505});doc.font("Helvetica").fontSize(11).fillColor("#43546a").text("Evans Cobbina Trading Enterprise · Internal staff record",45,230);
  let y=270;for(const [k,v] of [["Staff ID",ID(id)],["Name",u.full_name],["Account role",u.role],["Branch",u.can_access_all_branches?"Both branches":u.branch_name],["Job title",u.job_title],["Department",u.department],["Employment start",u.employment_start?String(u.employment_start).slice(0,10):null]]){doc.font("Helvetica-Bold").fillColor("#092552").text(k,45,y,{width:155});doc.font("Helvetica").fillColor("#253b55").text(v||"Not recorded",205,y,{width:345});y+=32;}
  doc.image(qr,45,515,{width:100});doc.fontSize(10).text("Scan to verify that Evans issued this record. This is an account registration record, not an employment contract.",160,535,{width:380});
 }
 doc.end();const file=await finished,filename=ID(id)+(card?"-ID-card.pdf":"-registration.pdf");
 await pool.query("INSERT INTO evans_document_issues(token_hash,file_sha256,document_kind,filename,branch_id,issued_by,branch_name) VALUES (?,?,?,?,?,?,?)",[crypto.createHash("sha256").update(token).digest("hex"),crypto.createHash("sha256").update(file).digest("hex"),card?"staff identity card":"staff registration record",filename,req.user.branch_id||req.user.default_branch_id,req.user.id,u.can_access_all_branches?"Both branches":u.branch_name]);
 res.set({"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="'+filename+'"',"Cache-Control":"no-store"}).send(file);
 }catch(e){next(e)}});
module.exports=router;
