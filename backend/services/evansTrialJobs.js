"use strict";
const {isEvansTrialMode}=require("./evansTrialMode");
const LOCK="evans:trial-scheduler-v1", PREFIX="evans_trial_scheduler_", DATABASE="evans_business", FIFTEEN_MIN=900000;
const dueSlot=(time,interval)=>Math.floor(time/interval)*interval;
const jobInterval=(value,minimum,maximum=Number.MAX_SAFE_INTEGER)=>Math.min(maximum,Math.max(minimum,Number.isFinite(Number(value))&&Number(value)>0?Math.ceil(Number(value)/FIFTEEN_MIN)*FIFTEEN_MIN:minimum));
function assertTrialWorker(env=process.env,{validateOnly=false}={}){if((validateOnly?env.EVANS_RAILWAY_ONLY!=="true":!isEvansTrialMode(env))||env.NODE_ENV!=="production"||env.DB_NAME!==DATABASE)throw Error("Evans trial worker guard rejected configuration");}
// Validation is read-only, takes/releases the same advisory lock, and never loads SMS modules.
async function validateTrialWorker({pool,env=process.env}){
 assertTrialWorker(env,{validateOnly:true});const connection=await pool.getConnection();let held=false;
 try{const [[identity]]=await connection.query("SELECT DATABASE() AS database_name");if(identity?.database_name!==DATABASE)throw Error("Evans trial worker database mismatch");
  const [[lock]]=await connection.query("SELECT GET_LOCK(?,0) AS acquired",[LOCK]);held=Number(lock?.acquired)===1;if(!held)throw Error("Evans trial worker validation lock unavailable");
  await connection.query("SELECT setting_key,setting_group,setting_label,setting_description,value_type,value_text,is_sensitive,is_editable,updated_at FROM group_configuration LIMIT 0");
  for(const table of ["evans_sms_policies","evans_sms_seen","evans_sms_outbox","sms_log","activity_log","branches","users","daily_closings","products","debts","sales"])await connection.query(`SELECT 1 FROM ${table} LIMIT 0`);
  return {validated:true,database:DATABASE,requiredTables:12};
 }finally{if(held)await connection.query("SELECT RELEASE_LOCK(?)",[LOCK]).catch(()=>{});connection.release();}
}
async function readMarker(connection,name){const [[row]]=await connection.query("SELECT value_text FROM group_configuration WHERE setting_key=?",[PREFIX+name]);if(!row)return null;try{return JSON.parse(row.value_text)}catch{return null}}
async function writeMarker(connection,name,value){await connection.query(`INSERT INTO group_configuration(setting_key,setting_group,setting_label,setting_description,value_type,value_text,is_sensitive,is_editable) VALUES (?,'evans_internal','Evans trial scheduler state','Internal successful job marker','text',?,1,0) ON DUPLICATE KEY UPDATE value_text=VALUES(value_text),updated_at=UTC_TIMESTAMP()`,[PREFIX+name,JSON.stringify(value)]);}
async function runTrialJobs({pool,jobs,env=process.env,now=Date.now,logger=console,budgetMs=720000}){
 assertTrialWorker(env);const startedAt=now(),deadlineMs=startedAt+budgetMs;const connection=await pool.getConnection();let held=false;const outcomes={};
 try{
  const [[identity]]=await connection.query("SELECT DATABASE() AS database_name");if(identity?.database_name!==DATABASE)throw Error("Evans trial worker database mismatch");
  const [[lock]]=await connection.query("SELECT GET_LOCK(?,0) AS acquired",[LOCK]);held=Number(lock?.acquired)===1;if(!held)return {skipped:true,reason:"overlap"};
  for(const job of jobs){
   if(now()>=deadlineMs){outcomes[job.name]="deferred";continue;}
   if(job.enabled===false){outcomes[job.name]="disabled";continue;}
   try{const slot=dueSlot(startedAt,job.interval),previous=await readMarker(connection,job.name);if(previous?.slot===slot&&previous?.interval===job.interval){outcomes[job.name]="not_due";continue;}
    const result=await job.run({deadlineMs});if(result?.error||result?.failed||result?.lockBusy||result?.skipped===true){outcomes[job.name]=result?.skipped||result?.lockBusy?"skipped":"failed";continue;}
    await writeMarker(connection,job.name,{slot,interval:job.interval,completedAt:new Date(now()).toISOString()});outcomes[job.name]="completed";
   }catch(error){outcomes[job.name]="failed";logger.warn(`Evans trial job ${job.name} failed: ${error?.code||error?.name||"error"}`);}
  }return {skipped:false,outcomes};
 }finally{if(held)await connection.query("SELECT RELEASE_LOCK(?)",[LOCK]).catch(()=>{});connection.release();}
}
function makeTrialJobs({alerts,queue,delivery,debt,env=process.env,now=Date.now}){const config=delivery.getSmsDeliverySyncConfig();return [
 {name:"alerts",interval:FIFTEEN_MIN,run:({deadlineMs})=>alerts.tick({strict:true,maxBatches:30,budgetMs:Math.max(1,Math.min(300000,deadlineMs-now()))})},
 {name:"delivery",interval:jobInterval(config.deliveryPollIntervalMs,1800000,3600000),enabled:delivery.isAutomaticDeliveryReady(config),run:()=>delivery.syncSmsDeliveryStatuses({config})},
 {name:"debt",interval:jobInterval(Number(env.DEBT_REMINDER_INTERVAL_MINUTES||360)*60000,21600000),enabled:!['0','false','no','off'].includes(String(env.DEBT_REMINDER_SCHEDULER_ENABLED||'true').trim().toLowerCase()),run:()=>debt.runDebtReminderSync({source:"automatic"})},
 {name:"campaigns",interval:FIFTEEN_MIN,run:({deadlineMs})=>queue.drainTeamSmsQueue({maxWaves:90,deadlineMs})}
 ];}
module.exports={assertTrialWorker,validateTrialWorker,runTrialJobs,makeTrialJobs,readMarker,dueSlot,jobInterval,FIFTEEN_MIN};
