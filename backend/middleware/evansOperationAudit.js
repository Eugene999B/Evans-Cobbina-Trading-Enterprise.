"use strict";
const {writeAuditEvent}=require("../services/auditTrailService");
// Complements transaction-specific audit evidence. Log authenticated changes and
// sensitive document access, without recording bodies, credentials or search terms.
function evansOperationAudit(req,res,next){
 const method=String(req.method||"").toUpperCase(),path=String(req.originalUrl||"").split("?")[0];
 const write=["POST","PUT","PATCH","DELETE"].includes(method);
 const sensitive=method==="GET"&&/^\/api\/(receipts\/|exports\/|daily-closing\/(?:export|report)|reports\/branch-comparison)/.test(path);
 if((!write&&!sensitive)||path==="/api/auth/refresh")return next();
 res.on("finish",()=>{
  if(!req.user?.id||res.statusCode===404)return;
  const root=path.split("/")[2]||"operation";
  const outcome=res.statusCode>=400?"blocked":"success";
  // No query string, dynamic token or request body. Keep actor, route template, result.
  const safePath=path.split("/").slice(0,5).map((part,i)=>i>2&&!/^[a-z][a-z-]{0,35}$/.test(part)&&!/^\d{1,8}$/.test(part)?":record":part).join("/");
  writeAuditEvent({req,workspaceCode:"spare_parts",action:write?"EVANS_STAFF_OPERATION":"EVANS_DOCUMENT_ACCESS",details:method+" "+safePath+" · HTTP "+res.statusCode,entityType:root,actionType:"staff_operation."+root,outcome,severity:outcome==="blocked"?"notice":"info",metadata:{method,status:res.statusCode}}).catch(e=>console.warn("Evans staff operation audit unavailable:",e.code||e.name));
 });
 next();
}
module.exports={evansOperationAudit};
