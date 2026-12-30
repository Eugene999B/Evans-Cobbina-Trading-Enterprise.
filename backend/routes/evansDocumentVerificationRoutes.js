"use strict";
const express=require("express");
const crypto=require("node:crypto");
const rateLimit=require("express-rate-limit");
const {pool}=require("../config/db");
const router=express.Router();
router.get("/:token",rateLimit({windowMs:60000,limit:60,standardHeaders:true,legacyHeaders:false}),async(req,res)=>{
 res.set("Cache-Control","no-store");
 if(!/^[A-Za-z0-9_-]{32}$/.test(req.params.token))return res.status(404).json({status:"not-found"});
 try{
  const [[d]]=await pool.query("SELECT i.document_kind,i.filename,i.file_sha256,i.issued_at,i.receipt_reference,i.receipt_total,i.branch_name,i.sale_id,s.is_voided,s.sale_status,s.receipt_number,s.total,i.staff_user_id,u.is_active staff_active FROM evans_document_issues i LEFT JOIN sales s ON s.id=i.sale_id LEFT JOIN users u ON u.id=i.staff_user_id WHERE i.token_hash=? LIMIT 1",[crypto.createHash("sha256").update(req.params.token).digest("hex")]);
  if(!d)return res.status(404).json({status:"not-found"});
  const voided=d.sale_id&&(Number(d.is_voided)===1||["voided","cancelled"].includes(d.sale_status));
  const changed=d.sale_id&&(!d.receipt_number||String(d.receipt_number)!==String(d.receipt_reference)||Number(d.total)!==Number(d.receipt_total));
  return res.json({status:d.staff_user_id&&!Number(d.staff_active)?"inactive":voided?"voided":changed?"changed":"issued",kind:d.document_kind,filename:d.filename,issued_at:d.issued_at,sha256:d.file_sha256,receipt:d.receipt_reference||null,total:d.receipt_total||null,branch:d.branch_name||null});
 }catch(e){console.error("Evans verification unavailable:",e.code||e.name);return res.status(503).json({status:"unavailable"});}
});
module.exports=router;
