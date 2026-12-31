"use strict";
const {getSmsConfig}=require("./smsService");
let cached=null,inflight=null;
// Fixed first-party URL: no API credentials in URL, logs, or browser response.
async function checkArkeselConnection({config=getSmsConfig(),fetchImpl=global.fetch,now=Date.now()}={}){
 if(!config.enabled||config.provider!=="arkesel"||config.senderId!=="ECobbinaTrd"||!config.arkeselApiKey)return {state:"not_configured",checked_at:null};
 if(cached&&now-cached.time<60000)return cached.result;
 if(inflight)return inflight;
 inflight=(async()=>{
  let result;try{
   const r=await fetchImpl("https://sms.arkesel.com/api/v2/clients/balance-details",{headers:{"api-key":config.arkeselApiKey,accept:"application/json"},signal:AbortSignal.timeout(6000),redirect:"error"});
   const data=await r.json().catch(()=>null);
   const status=String(data?.status||"").toLowerCase();
   const verified=r.ok&&data&&typeof data==="object"&&!["error","failed","failure","false"].includes(status)&&data.success!==false;
   result={state:verified?"verified":[401,403].includes(r.status)?"access_denied":"unverified",http_status:r.status,checked_at:new Date().toISOString()};
  }catch{result={state:"unreachable",checked_at:new Date().toISOString()}}
  cached={time:Date.now(),result};return result;
 })();
 try{return await inflight}finally{inflight=null}
}
module.exports={checkArkeselConnection};
