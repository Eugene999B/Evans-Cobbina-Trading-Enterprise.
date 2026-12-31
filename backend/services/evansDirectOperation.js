"use strict";
// Only the server-authenticated global role, not a workspace role, request
// field or an approval's synthetic execution identity, can use this path.
function isDirectManagement(req,env=process.env){
 return env.EVANS_RAILWAY_ONLY==="true" && !req.approvalExecution && !req.storeClaim &&
  ["admin","manager"].includes(req.user?.role) && Number.isSafeInteger(Number(req.user?.id)) &&
  Number(req.user.id)>0 && Number.isSafeInteger(Number(req.user?.branch_id)) && Number(req.user.branch_id)>0;
}
async function directActor(connection,req,branchId){
 const fail=()=>({error:"Your management account no longer has permission for this branch."});
 if(!isDirectManagement(req)||Number(req.user.branch_id)!==Number(branchId))return fail();
 const [[actor]]=await connection.query("SELECT id,full_name,username,role,is_active,is_login_locked,default_branch_id,can_access_all_branches FROM users WHERE id=? FOR UPDATE",[req.user.id]);
 if(!actor||actor.role!==req.user.role||!Number(actor.is_active)||Number(actor.is_login_locked))return fail();
 if(!require("../security/systemAdminIdentity").isOriginalSystemAdministrator(actor)){
  const [[access]]=await connection.query("SELECT can_access FROM user_branch_access WHERE user_id=? AND branch_id=? LIMIT 1 FOR UPDATE",[actor.id,branchId]);
  if(!require("../security/evansBranchSession").hasBranchAccess(actor,branchId,access?.can_access))return fail();
 }
 return {approver:{id:Number(actor.id),full_name:actor.full_name,username:actor.username,role:actor.role},mode:"direct"};
}
function modeLabel(direct){return direct?"direct management action (no independent approval)":"independently approved action";}
module.exports={isDirectManagement,directActor,modeLabel};
