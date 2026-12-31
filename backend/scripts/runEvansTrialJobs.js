"use strict";
const {assertTrialWorker,validateTrialWorker,runTrialJobs,makeTrialJobs}=require("../services/evansTrialJobs");
async function main(args=process.argv.slice(2)){
 const validateOnly=args.length===1&&args[0]==="--validate-only";
 if(args.length&&!validateOnly)throw Error("Unsupported Evans trial worker arguments");
 assertTrialWorker(process.env,{validateOnly}); // Check scope before loading database or SMS modules.
 const {pool}=require("../config/db");
 try{if(validateOnly){console.log("Evans trial worker validation:",JSON.stringify(await validateTrialWorker({pool})));return;}const jobs=makeTrialJobs({alerts:require("../services/evansSmsAlerts"),queue:require("../services/teamSmsQueueService"),delivery:require("../services/smsDeliveryStatusService"),debt:require("../services/debtReminderService")});
 const result=await runTrialJobs({pool,jobs});console.log("Evans scheduled trial job results:",JSON.stringify(result));if(Object.values(result.outcomes||{}).some(status=>status==="failed"||status==="deferred"))process.exitCode=1;
 }finally{await pool.end();}
}
if(require.main===module)main().catch(error=>{console.error("Evans trial worker stopped:",error?.code||error?.name||"error");process.exitCode=1;});
module.exports={main};
