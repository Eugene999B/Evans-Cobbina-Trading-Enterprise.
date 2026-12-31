// Credentials are only sent to the exact configured API origin. This also
// accommodates development without trusting an arbitrary absolute URL.
const STAFF_ORIGINS=new Set(["https://evans-frontend-production.up.railway.app","https://evanscobbinatradingenterprise.com","https://www.evanscobbinatradingenterprise.com"]);
const EVANS_API_ORIGINS=new Set([...STAFF_ORIGINS,"https://api.evanscobbinatradingenterprise.com"]);
export function staffCookieCredentials(target,pageOrigin=globalThis.location?.origin){
 try{return STAFF_ORIGINS.has(pageOrigin)&&new URL(target,pageOrigin).origin===pageOrigin;}catch{return false;}
}
export function trustedApiTarget(target,base,pageOrigin=globalThis.location?.origin||"http://localhost:5173"){
 const allowed=new URL(base,pageOrigin),url=new URL(target,allowed.href.endsWith("/")?allowed.href:allowed.href+"/");
 if(STAFF_ORIGINS.has(pageOrigin)&&(allowed.origin!==pageOrigin||url.origin!==pageOrigin||!(allowed.pathname==="/api"||allowed.pathname.startsWith("/api/"))||(/^https?:\/\//i.test(String(target))&&!(url.pathname==="/api"||url.pathname.startsWith("/api/")))))throw new Error("Only the Evans API is available in this portal.");
 if(!["http:","https:"].includes(url.protocol)||url.username||url.password||url.origin!==allowed.origin)throw new Error("Unapproved API destination");
 return url;
}
export function financeCredentialTarget(source,base,pageOrigin=globalThis.location?.origin||"http://localhost:5173"){
 const value=String(source||"").trim();
 const official=STAFF_ORIGINS.has(pageOrigin);
 const apiBase=official?pageOrigin+"/api":base;
 const allowed=new URL(apiBase,pageOrigin);
 let url;
 if(/^https?:\/\//i.test(value)){
  url=new URL(value);
  if(official&&EVANS_API_ORIGINS.has(url.origin)&&!url.username&&!url.password&&!url.hash&&url.pathname.startsWith("/api/"))url=new URL(url.pathname+url.search,pageOrigin);
 }else{
  const relative=value.replace(/^\/api(?=\/)/,"").replace(/^\//,"");
  url=new URL(relative,allowed.href.replace(/\/$/,"")+"/");
 }
 if(url.username||url.password||url.origin!==allowed.origin||!url.pathname.startsWith(allowed.pathname.replace(/\/$/,"")+"/")||url.hash)throw new Error("Unapproved protected image destination");
 return url.href;
}
