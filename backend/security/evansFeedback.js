"use strict";
// Status messages are written by the application. Do not expose raw exception
// text, credentials, connection strings or SQL statements to a browser.
const secretPattern=/\b(?:ER_[A-Z_]+|SQLSTATE|mysql|sequelize|syntax error|stack trace|connection string|access denied for user|duplicate entry|password_hash|secret_key|refresh_token|access_token|bearer\s+[\w.-]+)\b|(?:mysql|postgres(?:ql)?):\/\/|\b(?:select|insert|update|delete)\s+.{0,120}\s+(?:from|into|set|where)\s+|\b(?:password|token|secret|api[_ -]?key)\s*[:=]\s*\S+/i;
const DEFAULTS={400:"Check the information you entered and try again.",401:"Your sign-in could not be verified. Sign in again.",403:"You do not have access to this action. Ask an administrator if you need access.",404:"This record could not be found. Refresh the list and check your selected branch.",409:"This action conflicts with an existing record. Refresh the record before trying again.",410:"This request has expired. Start again.",422:"Check the values entered and try again.",423:"Your account is locked. Contact an administrator to regain access.",429:"Too many attempts. Wait a few minutes and try again.",503:"The service is temporarily unavailable. Please try again shortly."};
function publicFeedback(status,payload={},method="GET",path=""){
 const code=String(payload.code||"");
 if(path.split("?")[0].endsWith("/auth/login")&&(status===401||status===403)&&(!code||code==="LOGIN_FAILED"))return "Incorrect username, staff ID, phone number or password. Check your details and try again."+(Number.isInteger(payload.attempts_remaining)&&payload.attempts_remaining>0?" "+payload.attempts_remaining+" attempt(s) remaining.":"");
 if(code==="TOKEN_REVOKED"||code==="AUTHENTICATION_REQUIRED")return "Your session has ended or is invalid. Please sign in again.";
 if(status>=500){
  if(code==="AUTH_VERIFICATION_UNAVAILABLE")return "Secure sign-in is temporarily unavailable. Please try again shortly.";
  if(method==="GET"||method==="HEAD")return DEFAULTS[503];
  return "We could not confirm whether this action was saved. Refresh the relevant records before retrying. If it persists, contact an administrator with the reference below.";
 }
 const msg=typeof payload.message==="string"?payload.message.trim():"";
 if(msg&&!/\b(?:TypeError|ReferenceError|SyntaxError|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|jwt malformed|invalid signature|unexpected token|cannot read properties)\b|\/(?:app|workspace|node_modules)\/|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\./i.test(msg)&&!secretPattern.test(msg)&&msg.length<=500&&!/[\r\n]/.test(msg)&&msg!=="The request could not be completed safely.")return msg;
 return DEFAULTS[status]||"We could not complete this action. Check the details and try again.";
}
module.exports={publicFeedback,secretPattern};
