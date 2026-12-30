"use strict";
const express=require("express"),crypto=require("node:crypto"),fs=require("node:fs"),path=require("node:path"),PDFDocument=require("pdfkit"),QRCode=require("qrcode");
const {pool}=require("../config/db");
const {requireAuth}=require("../middleware/authMiddleware");
const {requireRole}=require("../middleware/roleMiddleware");
const {isOriginalSystemAdministrator}=require("../security/systemAdminIdentity");
const router=express.Router();
const {saveProfile,parseProfile}=require("../services/evansStaffProfile");
const {staffDocument}=require("../services/evansStaffDocuments");
const logo=fs.readFileSync(path.join(__dirname,"../assets/evans-official-logo.png"));
const ID=id=>"EVS-"+String(id).padStart(6,"0");
const scope="(u.primary_workspace_code='spare_parts' OR (u.role='admin' AND u.category_assignment_status='system_admin'))";
const sql=`SELECT u.id,u.full_name,u.username,u.role,u.phone,u.is_active,u.can_access_all_branches,u.default_branch_id,u.created_at,b.name branch_name,p.job_title,p.department,DATE_FORMAT(p.employment_start,'%Y-%m-%d') employment_start,p.notes,p.monthly_salary,p.ssnit_employee_pct,p.ssnit_employer_pct,p.recurring_deduction,p.deduction_label,p.payroll_enabled,p.employment_type,DATE_FORMAT(p.appointment_date,'%Y-%m-%d') appointment_date,p.email,p.address,DATE_FORMAT(p.date_of_birth,'%Y-%m-%d') date_of_birth,p.emergency_contact_name,p.emergency_contact_phone,(p.photo IS NOT NULL) has_photo FROM users u LEFT JOIN branches b ON b.id=u.default_branch_id LEFT JOIN evans_staff_profiles p ON p.user_id=u.id WHERE ${scope}`;
router.use(requireAuth,requireRole("admin"));
router.get("/",async(req,res,next)=>{try{const [rows]=await pool.query(sql+" ORDER BY u.full_name,u.id");res.json({staff:rows.map(u=>({...u,staff_id:ID(u.id)}))});}catch(e){next(e)}});
router.get("/:id",async(req,res,next)=>{try{
 const id=Number(req.params.id);if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({message:"Select a valid staff record."});
 const [[u]]=await pool.query(sql+" AND u.id=?",[id]);if(!u)return res.status(404).json({message:"Staff record not found."});
 const [[p]]=await pool.query("SELECT photo FROM evans_staff_profiles WHERE user_id=?",[id]);
 res.set("Cache-Control","no-store").json({staff:{...u,staff_id:ID(id),photo:p?.photo?"data:image/jpeg;base64,"+p.photo.toString("base64"):null}});
 }catch(e){next(e)}});
router.put("/:id",async(req,res,next)=>{
 const id=Number(req.params.id);if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({message:"Select a valid staff record."});
 try{parseProfile(req.body)}catch(e){return res.status(400).json({message:e.message})}
 const c=await pool.getConnection();try{await c.beginTransaction();
 const [[u]]=await c.query(sql+" AND u.id=? FOR UPDATE",[id]);if(!u){await c.rollback();return res.status(404).json({message:"Staff record not found."})}
 if(isOriginalSystemAdministrator(u)&&!isOriginalSystemAdministrator(req.user)){await c.rollback();return res.status(403).json({message:"The original administrator profile is protected."})}
 await saveProfile(c,id,req.body,req.user.id);
 await c.query("INSERT INTO activity_log(branch_id,user_id,action,details) VALUES (?,?,?,?)",[req.user.branch_id||req.user.default_branch_id,req.user.id,"EVANS_STAFF_PROFILE_UPDATED","Updated staff profile "+ID(id)]);
 await c.commit();res.json({message:"Staff profile saved."});}catch(e){await c.rollback();next(e)}finally{c.release()}
});
router.get("/:id/document/:kind",async(req,res,next)=>{try{
 const id=Number(req.params.id),kind=req.params.kind;
 if(!Number.isSafeInteger(id)||id<1||!["card","registration","appointment"].includes(kind))return res.status(400).json({message:"Choose a staff ID card, profile or appointment letter."});
 const [[u]]=await pool.query(sql+" AND u.id=?",[id]);if(!u)return res.status(404).json({message:"Staff record not found."});
 if(!Number(u.is_active))return res.status(409).json({message:"This staff account is disabled. Reactivate it before issuing a new ID document."});
 const token=crypto.randomBytes(24).toString("base64url"),origin=new URL(process.env.FRONTEND_URL||process.env.EVANS_PUBLIC_ORIGIN);
 if(origin.protocol!=="https:"||origin.hostname.includes("chalin03"))throw Error("Evans verification origin invalid");
 const qr=await QRCode.toBuffer(origin.origin+"/verify/"+token,{margin:4,width:300,errorCorrectionLevel:"M"});
 const [[profile]]=await pool.query("SELECT photo FROM evans_staff_profiles WHERE user_id=?",[id]);
 if(kind==="appointment"&&(!u.job_title||!u.employment_start||!u.appointment_date||!u.employment_type))return res.status(422).json({message:"Set job title, employment type, appointment date and employment start before drafting a letter."});
 const file=await staffDocument({...u,staff_id:ID(id),photo:profile?.photo},kind,qr),filename=ID(id)+"-"+(kind==="card"?"ID-card":kind==="appointment"?"appointment-draft":"staff-profile")+".pdf";
 await pool.query("INSERT INTO evans_document_issues(token_hash,file_sha256,document_kind,filename,branch_id,issued_by,branch_name,staff_user_id) VALUES (?,?,?,?,?,?,?,?)",[crypto.createHash("sha256").update(token).digest("hex"),crypto.createHash("sha256").update(file).digest("hex"),kind==="card"?"staff identity card":kind==="appointment"?"staff appointment letter draft":"staff profile",filename,req.user.branch_id||req.user.default_branch_id,req.user.id,u.can_access_all_branches?"Both branches":u.branch_name,kind==="card"?u.id:null]);
 res.set({"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="'+filename+'"',"Cache-Control":"no-store"}).send(file);
 }catch(e){next(e)}});
module.exports=router;
