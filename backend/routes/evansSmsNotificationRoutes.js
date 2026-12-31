"use strict";
const express=require("express");
const {pool}=require("../config/db");
const {writeAuditEvent}=require("../services/auditTrailService");
const A=require("../services/evansSmsAlerts");
const router=express.Router();
const branch=req=>req.sparePartsBranch.id;
const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res)).catch(next);
router.use((req,res,next)=>{res.set("Cache-Control","no-store");return req.user?.role==="admin"?next():res.status(403).json({message:"Only administrators can manage SMS notification rules."});});
const defaults=key=>({event_key:key,enabled:false,recipient_ids:[],daily_limit:20,send_hour:18,version:0,updated_at:null});
router.get("/",wrap(async(req,res)=>{
 const b=branch(req),[rows]=await pool.query("SELECT * FROM evans_sms_policies WHERE branch_id=?",[b]);
 const staff=A.publicDirectory(await A.directory(pool,b));
 const [history]=await pool.query(`SELECT q.id,q.event_key,q.source_key,q.recipient_name,q.phone_suffix,q.message, q.created_at,q.completed_at,
 CASE WHEN q.status IN ('accepted','delivery_unknown') AND l.status IS NOT NULL THEN l.status ELSE q.status END status
 FROM evans_sms_outbox q LEFT JOIN sms_log l ON l.id=q.log_id AND l.branch_id=q.branch_id WHERE q.branch_id=? ORDER BY q.id DESC LIMIT 100`,[b]);
 const [[counts]]=await pool.query("SELECT COUNT(*) n FROM evans_sms_outbox WHERE branch_id=? AND created_at>=UTC_DATE()",[b]);
 res.json({branch_id:b,branch_name:req.sparePartsBranch.name,provider:A.info(),rules:Object.entries(A.rules).map(([key,{group,label,description,schedule}])=>({key,group,label,description,scheduled:!!schedule})),policies:Object.keys(A.rules).map(key=>rows.find(r=>r.event_key===key)?A.normalizedPolicy(rows.find(r=>r.event_key===key)):defaults(key)),staff,history,today_count:Number(counts.n),branch_limit:150});
}));
router.put("/rules/:key",wrap(async(req,res)=>{
 const key=req.params.key,b=branch(req);
 if(!Object.hasOwn(A.rules,key))return res.status(404).json({message:"Notification rule not found."});
 let value;try{value=A.validatePolicy(req.body)}catch(e){return res.status(400).json({message:e.message})}
 const expected=Number(req.body.expected_version);if(!Number.isSafeInteger(expected)||expected<0)return res.status(400).json({message:"Refresh the settings before saving."});
 const c=await pool.getConnection();
 try{
  await c.beginTransaction();await c.query("SELECT id FROM branches WHERE id=? FOR UPDATE",[b]);
  const [[old]]=await c.query("SELECT * FROM evans_sms_policies WHERE branch_id=? AND event_key=? FOR UPDATE",[b,key]);
  if(Number(old?.version||0)!==expected){await c.rollback();return res.status(409).json({message:"This rule changed elsewhere. Refresh before saving."})}
  const directory=await A.directory(c,b),valid=new Set(directory.filter(u=>u.valid_phone).map(u=>Number(u.id)));
  if(value.recipient_ids.some(x=>!valid.has(x))){await c.rollback();return res.status(400).json({message:"A selected staff member is inactive, has no valid phone, or no longer belongs to this branch."})}
  const [[latest]]=await c.query("SELECT COALESCE(MAX(id),0) last_id FROM activity_log WHERE branch_id=?",[b]);
  const version=expected+1;
  await c.query(`INSERT INTO evans_sms_policies(branch_id,event_key,enabled,recipient_ids,daily_limit,send_hour,since_id,version,updated_by)
   VALUES(?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE enabled=VALUES(enabled),recipient_ids=VALUES(recipient_ids),daily_limit=VALUES(daily_limit),send_hour=VALUES(send_hour),since_id=VALUES(since_id),version=VALUES(version),updated_by=VALUES(updated_by)`,[b,key,value.enabled?1:0,JSON.stringify(value.recipient_ids),value.daily_limit,value.send_hour,latest.last_id,version,req.user.id]);
  await c.query("UPDATE evans_sms_outbox SET status='cancelled',completed_at=UTC_TIMESTAMP() WHERE branch_id=? AND event_key=? AND status='queued'",[b,key]);
  await writeAuditEvent({connection:c,req,branchId:b,workspaceCode:"spare_parts",action:"EVANS_SMS_POLICY_UPDATED",details:"SMS notification rule "+key+(value.enabled?" enabled.":" disabled."),metadata:{rule:key,enabled:value.enabled,recipient_ids:value.recipient_ids,daily_limit:value.daily_limit,send_hour:value.send_hour}});
  const [[saved]]=await c.query("SELECT * FROM evans_sms_policies WHERE branch_id=? AND event_key=?",[b,key]);await c.commit();
  res.json({message:"Notification settings saved.",policy:A.normalizedPolicy(saved)});
 }catch(e){await c.rollback();throw e}finally{c.release()}
}));
router.post("/pause",wrap(async(req,res)=>{
 if(req.body.confirm!==true)return res.status(400).json({message:"Confirm before pausing all branch notifications."});
 const b=branch(req),c=await pool.getConnection();try{await c.beginTransaction();
 await c.query("SELECT id FROM branches WHERE id=? FOR UPDATE",[b]);
 await c.query("UPDATE evans_sms_policies SET enabled=0,version=version+1,updated_by=? WHERE branch_id=? AND enabled=1",[req.user.id,b]);
 await c.query("UPDATE evans_sms_outbox SET status='cancelled',completed_at=UTC_TIMESTAMP() WHERE branch_id=? AND status='queued'",[b]);
 await writeAuditEvent({connection:c,req,branchId:b,action:"EVANS_SMS_POLICY_PAUSED",workspaceCode:"spare_parts",details:"All branch automatic SMS notifications paused."});
 await c.commit();res.json({message:"All automatic notifications paused for this branch."});
 }catch(e){await c.rollback();throw e}finally{c.release()}
}));
module.exports=router;
