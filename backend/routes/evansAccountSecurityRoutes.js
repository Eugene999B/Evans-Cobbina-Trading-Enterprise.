"use strict";
const express=require("express"),bcrypt=require("bcryptjs");
const {pool}=require("../config/db");
const {requireAuth}=require("../middleware/authMiddleware");
const {isOriginalSystemAdministrator}=require("../security/systemAdminIdentity");
const router=express.Router();
function failure(statusCode,message){return Object.assign(new Error(message),{statusCode})}
async function confirmPassword(db,actor,password){
 if(typeof password!=="string"||!password||Buffer.byteLength(password,"utf8")>72) throw failure(400,"Enter your current password.");
 const [[u]]=await db.query("SELECT id,username,role,password_hash,is_active FROM users WHERE id=? FOR UPDATE",[actor.id]);
 if(!u||!Number(u.is_active)||!await bcrypt.compare(password,u.password_hash))throw failure(403,"Your current password is incorrect.");
 return u;
}
router.use(requireAuth,(req,res,next)=>{res.set("Cache-Control","no-store");next()});
router.get("/",async(req,res,next)=>{try{
 const [[account]]=await pool.query("SELECT username,full_name,role,password_changed_at,failed_login_attempts,last_failed_login_at,is_login_locked,must_change_password FROM users WHERE id=?",[req.user.id]);
 const [rows]=await pool.query("SELECT s.id,(s.session_id=?) current_session,s.device_label,s.browser_name,s.os_name,s.created_at,s.last_seen_at,s.expires_at,s.revoked_at,(s.revoked_at IS NULL AND s.expires_at>UTC_TIMESTAMP()) active,b.name branch_name FROM auth_sessions s LEFT JOIN branches b ON b.id=s.branch_id WHERE s.user_id=? ORDER BY current_session DESC,active DESC,s.last_seen_at DESC LIMIT 40",[req.user.session_id,req.user.id]);
 res.json({account,sessions:rows});
}catch(e){next(e)}});
const attempts=new Map();
function limit(req,res,next){const now=Date.now(),id=req.user.id;for(const [k,v] of attempts)if(now-v.start>=600000)attempts.delete(k);const v=attempts.get(id)||{start:now,n:0};if(++v.n>6)return res.status(429).json({message:"Too many security requests. Wait ten minutes and try again."});attempts.set(id,v);next()}
async function transaction(fn){const c=await pool.getConnection();try{await c.beginTransaction();const value=await fn(c);await c.commit();return value}catch(e){await c.rollback();throw e}finally{c.release()}}
router.post("/sessions/revoke",limit,async(req,res,next)=>{try{
 const id=req.body.session_id;if(id!==null&&(!Number.isSafeInteger(id)||id<1))throw failure(400,"Select a session or all other sessions.");
 const count=await transaction(async c=>{await confirmPassword(c,req.user,req.body.current_password);const [result]=await c.query("UPDATE auth_sessions SET revoked_at=UTC_TIMESTAMP(),revocation_reason='user_revoked' WHERE user_id=? AND session_id<>? AND revoked_at IS NULL AND expires_at>UTC_TIMESTAMP()"+(id===null?"":" AND id=?"),[req.user.id,req.user.session_id,...(id===null?[]:[id])]);if(result.affectedRows)await c.query("INSERT INTO activity_log(branch_id,user_id,action,details) VALUES (?,?,?,?)",[req.user.branch_id||req.user.default_branch_id||null,req.user.id,"EVANS_SESSION_REVOKED","Revoked "+result.affectedRows+" other session(s)"]);return result.affectedRows});
 res.json({message:count?count+" other session(s) signed out.":"No matching active sessions remain.",revoked:count});
}catch(e){next(e)}});
router.post("/staff/:id/unlock",limit,async(req,res,next)=>{try{
 const id=Number(req.params.id),reason=typeof req.body.reason==="string"?req.body.reason.trim():"";if(!Number.isSafeInteger(id)||id<1||id===Number(req.user.id)||reason.length<8||reason.length>500)throw failure(400,"Choose another staff member and provide a reason of 8–500 characters.");
 await transaction(async c=>{const actor=await confirmPassword(c,req.user,req.body.current_password);if(!isOriginalSystemAdministrator(actor))throw failure(403,"Only the original system administrator may unlock staff accounts.");const [[target]]=await c.query("SELECT id,username,role,is_active FROM users WHERE id=? FOR UPDATE",[id]);if(!target||!Number(target.is_active)||isOriginalSystemAdministrator(target))throw failure(409,"This account is not eligible for unlock.");await c.query("UPDATE users SET failed_login_attempts=0,locked_until=NULL,is_login_locked=0,login_locked_at=NULL,login_lock_reason=NULL,last_failed_login_at=NULL,last_failed_login_ip=NULL,token_version=token_version+1 WHERE id=?",[id]);await c.query("UPDATE auth_sessions SET revoked_at=UTC_TIMESTAMP(),revocation_reason='administrator_unlock' WHERE user_id=? AND revoked_at IS NULL",[id]);await c.query("INSERT INTO activity_log(branch_id,user_id,action,details) VALUES (?,?,?,?)",[req.user.branch_id||req.user.default_branch_id||null,req.user.id,"EVANS_STAFF_UNLOCK","Unlocked EVS-"+String(id).padStart(6,"0")+": "+reason]);});
 res.json({status:"success",message:"Account unlocked. Previous sessions were signed out; the staff member can use their existing password."});
}catch(e){next(e)}});
module.exports=router;
