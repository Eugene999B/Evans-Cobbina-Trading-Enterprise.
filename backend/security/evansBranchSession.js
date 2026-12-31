"use strict";
const BRANCH_CODES = new Set(["TAKYIKROM", "BESEASE"]);
function branchId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
function isEvansBranch(branch) {
  return Boolean(branch && Number(branch.is_active ?? 1) === 1 &&
    BRANCH_CODES.has(String(branch.branch_code || branch.code || "").trim().toUpperCase()));
}
function hasBranchAccess(user, id, explicitAccess) {
  return Number(user.can_access_all_branches) === 1 ||
    (explicitAccess !== undefined ? Number(explicitAccess) === 1 : branchId(user.default_branch_id) === branchId(id));
}
function validateEvansBranchSession(claims, session, headers = {}) {
  const id = branchId(session?.branch_id);
  if (!id || branchId(claims?.branch_id) !== id || claims?.workspace_code !== "spare_parts" || session?.workspace_code !== "spare_parts")
    return {ok:false,status:401,code:"SESSION_REVOKED",message:"Your Evans branch session is invalid. Please sign in again."};
  for (const key of ["x-evans-branch-id","x-chalin03-branch-id","x-branch-id"]) {
    if (headers[key] !== undefined && branchId(headers[key]) !== id)
      return {ok:false,status:409,code:"BRANCH_CONTEXT_MISMATCH",message:"This tab is connected to a different branch. Refresh and sign in to the correct branch before continuing."};
  }
  return {ok:true,branchId:id};
}
function transferStageAllowed(selected,transfer,stage){
 const id=branchId(selected);
 if(!id)return false;
 if(["approve","dispatch","reject"].includes(stage))return id===branchId(transfer?.from_branch_id);
 if(stage==="receive")return id===branchId(transfer?.to_branch_id);
 return id===branchId(transfer?.from_branch_id)||id===branchId(transfer?.to_branch_id);
}
module.exports={branchId,isEvansBranch,hasBranchAccess,validateEvansBranchSession,transferStageAllowed};
