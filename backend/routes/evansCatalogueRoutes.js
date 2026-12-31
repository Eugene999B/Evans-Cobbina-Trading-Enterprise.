"use strict";
const express=require("express");
const {rateLimit}=require("express-rate-limit");
const {pool}=require("../config/db");
const {writeAuditEvent}=require("../services/auditTrailService");
const {BRANCHES,canPublish,publicProduct,publicJoin}=require("../services/evansCatalogue");
const publicRouter=express.Router(), staffRouter=express.Router();
const readLimit=rateLimit({windowMs:60000,limit:1500,standardHeaders:true,legacyHeaders:false});
const wrap=fn=>async(req,res)=>{try{res.set("Cache-Control","no-store");await fn(req,res);}catch(e){console.error("Evans catalogue:",e.code||e.message);res.status(503).json({message:"Catalogue temporarily unavailable. Please try again."});}};
const isId=value=>/^\d{1,10}$/.test(String(value))&&Number(value)>0&&Number(value)<=2147483647;
publicRouter.use(readLimit);
publicRouter.get("/",wrap(async(req,res)=>{
  const branch=String(req.query.branch||"").toUpperCase(),category=String(req.query.category||"").slice(0,100),q=String(req.query.q||"").trim().slice(0,100);
  if(branch&&!BRANCHES.includes(branch))return res.status(400).json({message:"Choose a listed branch."});
  const page=Math.max(1,Math.min(10000,Number.parseInt(req.query.page,10)||1)),limit=24;
  let where=publicJoin; const args=[];
  if(branch){where+=" AND b.code=?";args.push(branch);}
  if(category){where+=" AND COALESCE(NULLIF(p.category,''),'Other supplies')=?";args.push(category);}
  if(q){where+=" AND (p.name LIKE ? OR p.size LIKE ? OR p.category LIKE ? OR c.description LIKE ?)";args.push(...Array(4).fill("%"+q+"%"));}
  const order=req.query.sort==="new"?"c.updated_at DESC,p.id DESC":req.query.sort==="za"?"p.name DESC,p.id DESC":"p.name ASC,p.id ASC";
  const [[total]]=await pool.query("SELECT COUNT(*) AS total "+where,args);
  const [items]=await pool.query(`SELECT p.id,p.name,p.category,p.size,p.stock_unit,c.description,b.name AS branch_name,b.code AS branch_code,
    (p.quantity>0) AS available,COALESCE(s.show_prices,0) AS show_prices,
    CASE WHEN s.show_prices=1 THEN p.selling_price ELSE NULL END AS selling_price
    ${where} ORDER BY ${order} LIMIT ? OFFSET ?`,[...args,limit,(page-1)*limit]);
  const [categories]=await pool.query(`SELECT DISTINCT COALESCE(NULLIF(p.category,''),'Other supplies') AS category ${publicJoin} ORDER BY category`);
  const [branches]=await pool.query("SELECT b.name,b.code FROM branches b LEFT JOIN evans_catalogue_settings s ON s.branch_id=b.id WHERE b.is_active=1 AND b.code IN ('TAKYIKROM','BESEASE') AND COALESCE(s.enabled,1)=1 ORDER BY b.name");
  res.json({items:items.map(publicProduct),total:Number(total.total),page,pageSize:limit,categories:categories.map(r=>r.category),branches});
}));
publicRouter.get("/photo/:id",wrap(async(req,res)=>{
  if(!isId(req.params.id))return res.sendStatus(404);
  const [[row]]=await pool.query("SELECT c.photo "+publicJoin+" AND p.id=? LIMIT 1",[req.params.id]);
  if(!row?.photo)return res.sendStatus(404);
  res.type("image/webp").set("X-Content-Type-Options","nosniff").send(row.photo);
}));
staffRouter.use((req,res,next)=>canPublish(req.user)?next():res.status(403).json({message:"Catalogue controls require a branch administrator or manager."}));
staffRouter.get("/product/:id",wrap(async(req,res)=>{
  if(!isId(req.params.id))return res.sendStatus(404);
  const [[row]]=await pool.query(`SELECT p.id,c.published,c.description,c.photo FROM products p LEFT JOIN evans_catalogue_products c ON c.product_id=p.id AND c.branch_id=p.branch_id WHERE p.id=? AND p.branch_id=? AND p.is_active=1`,[req.params.id,req.user.branch_id]);
  if(!row)return res.status(404).json({message:"Product not found in this branch."});
  res.json({published:Boolean(row.published),description:row.description||"",photo:row.photo?"data:image/webp;base64,"+row.photo.toString("base64"):null});
}));
function adminOnly(req,res,next){return req.user?.role==="admin"?next():res.status(403).json({message:"Only administrators can change public catalogue settings."});}
staffRouter.get("/settings",adminOnly,wrap(async(req,res)=>{
  const branchId=req.user.branch_id;
  const [[settings]]=await pool.query("SELECT COALESCE(s.enabled,1) AS enabled,COALESCE(s.show_prices,0) AS show_prices FROM branches b LEFT JOIN evans_catalogue_settings s ON s.branch_id=b.id WHERE b.id=?",[branchId]);
  const [[counts]]=await pool.query(`SELECT COUNT(*) AS total,COALESCE(SUM(c.published=1 AND c.photo IS NOT NULL),0) AS published,COALESCE(SUM(c.photo IS NOT NULL),0) AS photos FROM products p LEFT JOIN evans_catalogue_products c ON c.product_id=p.id AND c.branch_id=p.branch_id WHERE p.branch_id=? AND p.is_active=1`,[branchId]);
  res.json({enabled:Boolean(settings.enabled),showPrices:Boolean(settings.show_prices),total:Number(counts.total),published:Number(counts.published),photos:Number(counts.photos)});
}));
staffRouter.put("/settings",adminOnly,wrap(async(req,res)=>{
  const {enabled,showPrices}=req.body||{};
  if(typeof enabled!=="boolean"||typeof showPrices!=="boolean")return res.status(400).json({message:"Invalid catalogue settings."});
  const branchId=req.user.branch_id,connection=await pool.getConnection();
  try{
    await connection.beginTransaction();
    await connection.query("INSERT INTO evans_catalogue_settings (branch_id,enabled,show_prices,updated_by) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE enabled=VALUES(enabled),show_prices=VALUES(show_prices),updated_by=VALUES(updated_by)",[branchId,enabled,showPrices,req.user.id]);
    await writeAuditEvent({connection,req,branchId,userId:req.user.id,action:"EVANS_CATALOGUE_SETTINGS",details:"Public catalogue: "+(enabled?"enabled":"paused")+"; selling prices: "+(showPrices?"visible":"hidden"),workspaceCode:"spare_parts",entityType:"catalogue",entityId:String(branchId),outcome:"success",severity:"notice"});
    await connection.commit();
    res.json({enabled,showPrices,message:"Catalogue settings saved for your branch."});
  }catch(e){await connection.rollback();throw e;}finally{connection.release();}
}));
module.exports={publicRouter,staffRouter};
