"use strict";
// Initial schema only: no restoration, live customer repairs, or default account.
const fs = require("node:fs");
const path = require("node:path");
const mysql = require("mysql2/promise");
const crypto = require("node:crypto");
const storage = require("../services/objectStorageService");
const { executeSqlScript } = require("./sqlScriptRunner");
const { auditProductionSchemaReadiness } = require("../services/productionSchemaReadinessService");
const { pool } = require("../config/db");
const {seedEvansDemo}=require("./evansDemoSeed");
const {ensureEvansOperationsSchema}=require("./evansOperationsSchema");
const { provisionFirstAdmin } = require("./evansFirstAdmin");
const { runEvansReleaseAudit } = require("./evansReleaseAudit");
const { applyAndVerify: applyBlindCountSchema } = require("./runBlindCountPrivacyMigration");
const { runOperationalApprovalCentreStartup } = require("./runOperationalApprovalCentreStartup");

const project = "19f299f3-2987-4a59-9548-48b99e7a269d";
const expectedDb = "evans_business";
const marker = "evans_fresh_baseline_v1";
const migrations = [
  "20260716_release2_final_security_backup_workers_executive.sql",
  "20260716_release2a1_one_active_session.sql",
  "20260716_release2a2_account_lock_otp.sql",
  "20260716_release2d_worker_profile_expansion.sql",
  "20260716_release2f_worker_print_pack.sql",
  "20260716_release3_group_command_configuration.sql",
  "20260716_release3_owner_mfa_security.sql",
  "20260717_release3b_mining_operations_control.sql",
  "20260717_release3c_hire_commercial_completion.sql",
  "20260718_release3d_notifications_group_alerts.sql",
  "20260718_release3e_shared_reports_documents_roles_audit.sql",
  "20260718_release3fa_authentication_sessions_ux.sql",
  "20260718_release3fc_user_permissions_security_messages.sql",
  "20260718_release3fc2_category_isolation_guides_receipts_workers.sql",
  "20260718_release3fc3_mobile_id_expense_funding.sql",
  "20260718_release3fd2_worker_identity_cards.sql",
  "20260719_worker_hr_letters.sql",
  "20260719_standalone_employment_documents_signature.sql",
  "20260722_command_gate_passkeys.sql",
  "20260722_equipment_sales_installments_foundation.sql",
  "20260722_retire_spare_parts_installments.sql",
  "20260725_phase1_financial_control_hardening.sql",
  "20260725_post_phase1_audit_signoff_readiness.sql"
].map(name => "migrations/" + name);
const files = ["schema.sql", ...migrations, "seed_reference_data.sql"];
const root = path.resolve(__dirname,"../../database");
function assertTarget(env=process.env) {
  if (env.EVANS_RAILWAY_ONLY !== "true" || env.RAILWAY_PROJECT_ID !== project ||
      env.DB_NAME !== expectedDb || !/^[a-z0-9-]+\.railway\.internal$/i.test(env.DB_HOST || "") ||
      env.DB_SSL !== "true") throw Error("Refusing schema bootstrap outside the isolated Evans Railway database.");
}
async function verifyStorage() {
  if (!storage.status().enabled || !storage.status().configured) throw Error("Evans Railway object storage is not configured.");
  const key = "infrastructure-verification/" + crypto.randomUUID();
  const bytes = crypto.randomBytes(32);
  let uploaded = false;
  try {
    await storage.uploadObject({key,buffer:bytes,contentType:"application/octet-stream"});
    uploaded = true;
    const stored = await storage.getObject(key);
    if (!stored.buffer.equals(bytes)) throw Error("Evans object storage read-back mismatch.");
  } finally { if (uploaded) await storage.deleteObject(key); }
  console.log("Evans Railway object storage write, read and cleanup verified.");
}
async function configureTrade(c) {
  const version="evans_trade_branches_v1";
  const [[existing]]=await c.query("SELECT COUNT(*) AS n FROM evans_bootstrap_progress WHERE filename=?",[version]);
  if(existing.n) return;
  await c.beginTransaction();
  try {
    const [branches]=await c.query("SELECT id,code,branch_code,name FROM branches FOR UPDATE");
    if(branches.some(b=>!["TAKYIKROM","BESEASE"].includes(String(b.code).toUpperCase()))) throw Error("Unexpected existing branch; refusing destructive changes.");
    const [units]=await c.query("SELECT id FROM business_units WHERE code='spare_parts' FOR UPDATE");
    if(units.length!==1)throw Error("Evans trading unit is missing.");
    await c.query("UPDATE business_units SET name='Evans Trade & Stock', description='Trading, inventory and branch operations', is_enabled=1 WHERE code='spare_parts'");
    await c.query("UPDATE business_units SET is_enabled=0 WHERE code<>'spare_parts'");
    for(const name of ["Takyikrom","Besease"]){
      const code=name.toUpperCase();
      await c.query("INSERT INTO branches (code,branch_code,name,location,is_active) VALUES (?,?,?,?,1) ON DUPLICATE KEY UPDATE name=VALUES(name),is_active=1",[code,code,name,name]);
      await c.query("INSERT INTO business_locations (business_unit_id, code, name, location_type, address,is_active) VALUES (?,?,?,'store',?,1) ON DUPLICATE KEY UPDATE name=VALUES(name),is_active=1",[units[0].id,code,name,name]);
    }
    await c.query("INSERT INTO evans_bootstrap_progress(filename) VALUES (?)",[version]);
    await c.commit();
    console.log("Evans Trade & Stock: Takyikrom and Besease configured; other business units disabled.");
  } catch(error) { await c.rollback(); throw error; }
}

async function configureVerification(c) {
  await c.query("UPDATE settings s JOIN branches b ON b.id=s.branch_id SET s.business_name='Evans Cobbina Trading Enterprise',s.business_address=CASE WHEN s.business_address='Dunkwa Police Barrier' THEN b.location ELSE s.business_address END,s.business_phone=CASE WHEN s.business_phone='0249469080 / 0249995510' THEN NULL ELSE s.business_phone END,s.owner_phone=CASE WHEN s.owner_phone='0543421127' THEN NULL ELSE s.owner_phone END WHERE b.code IN ('TAKYIKROM','BESEASE')");

  await c.query(`CREATE TABLE IF NOT EXISTS evans_document_issues (
    token_hash CHAR(64) PRIMARY KEY, file_sha256 CHAR(64) NOT NULL,
    document_kind VARCHAR(72) NOT NULL, filename VARCHAR(240) NOT NULL,
    branch_id BIGINT NULL, issued_by BIGINT NULL, sale_id BIGINT NULL,
    receipt_reference VARCHAR(120) NULL, receipt_total DECIMAL(18,2) NULL,
    branch_name VARCHAR(120) NULL, issued_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX (sale_id), INDEX (issued_at)
  ) ENGINE=InnoDB`);
}

async function ensureTradingReadiness(c) {
  assertTarget();
  const [[db]]=await c.query("SELECT DATABASE() AS name");
  if(db.name!==expectedDb)throw Error("Trading readiness refused outside Evans.");
  const version="evans_trade_readiness_20261229_v2";
  const [[done]]=await c.query("SELECT COUNT(*) AS n FROM evans_bootstrap_progress WHERE filename=?",[version]);
  if(done.n)return;
  // The release's Railway volume backup has been verified. Both existing
  // migration helpers only create tables or add missing columns and indexes.
  await applyBlindCountSchema(c,expectedDb);
  await runOperationalApprovalCentreStartup();
  // Apply the existing create-only customer feature-controls migration. Its
  // per-branch upsert preserves any previously configured controls.
  const featureFile="migrations/20260828_customer_feature_controls.sql";
  await executeSqlScript(c,fs.readFileSync(path.join(root,featureFile),"utf8"),featureFile);
  const [[setting]]=await c.query("SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='settings' AND COLUMN_NAME='user_settings_system_admin_only'");
  if(!setting.n){
    const settingsFile="migrations/20260901_spare_parts_user_settings_access_control.sql";
    await executeSqlScript(c,fs.readFileSync(path.join(root,settingsFile),"utf8"),settingsFile);
  }
  const [[controls]]=await c.query("SELECT COUNT(*) AS n FROM customer_feature_controls f JOIN branches b ON b.id=f.branch_id WHERE b.is_active=1");
  if(Number(controls.n)!==2)throw Error("Evans customer feature controls missing for a branch.");
  await c.query("INSERT INTO evans_bootstrap_progress(filename) VALUES (?)",[version]);
  console.log("Evans trading schema verified: stock count, operational approvals and customer feature controls.");
}

async function main() {
  assertTarget();
  const c=await mysql.createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT||3306),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:expectedDb,ssl:{rejectUnauthorized:false},multipleStatements:true});
  try {
    const [[selected]]=await c.query("SELECT DATABASE() AS name");
    if(selected.name!==expectedDb)throw Error("Unexpected database selected.");
    const [[lock]]=await c.query("SELECT GET_LOCK('evans_initial_schema_v1',30) AS acquired");
    if(lock.acquired!==1)throw Error("Unable to lock Evans schema initialization.");
    const [[{total}]]=await c.query("SELECT COUNT(*) AS total FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()");
    const [[{present}]]=await c.query("SELECT COUNT(*) AS present FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='evans_bootstrap_progress'");
    if(total>0&&!present)throw Error("Refusing an existing database without Evans bootstrap evidence.");
    if(!present)await c.query("CREATE TABLE evans_bootstrap_progress (filename VARCHAR(255) PRIMARY KEY, completed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)");
    const [completed]=await c.query("SELECT filename FROM evans_bootstrap_progress");
    const done=new Set(completed.map(x=>x.filename));
    if(done.has(marker)){console.log("Evans schema already initialized; no migration or seed replay.");await configureTrade(c);await configureVerification(c);await verifyStorage();await provisionFirstAdmin(c);await require("./evansAdminPhone").attachAdminPhone(c);await ensureTradingReadiness(c);await ensureEvansOperationsSchema(c);await require("../services/evansCatalogue").ensureCatalogueSchema(c);await runEvansReleaseAudit(c);await seedEvansDemo(c);return;}
    // Resuming an incomplete bootstrap is allowed only while the new business DB contains no user records.
    const [[{users}]]=await c.query("SELECT COUNT(*) AS users FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users'");
    if(users){const [[row]]=await c.query("SELECT COUNT(*) AS n FROM users");if(row.n>0)throw Error("Refusing to replay bootstrap with existing users.");}
    for(const file of files) {
      if(done.has(file))continue;
      let sql=fs.readFileSync(path.join(root,file),"utf8");
      if(file==="schema.sql")sql=sql.replace(/^CREATE TABLE (?!IF NOT EXISTS)/gm,"CREATE TABLE IF NOT EXISTS ");
      if(/(^|\n)\s*(?:DROP\s+(?:DATABASE|SCHEMA|TABLE)|TRUNCATE\s+TABLE|USE\s+[\x60\w])/i.test(sql))throw Error("Unsafe bootstrap SQL in "+file);
      console.log("Evans initial schema: "+file);
      await executeSqlScript(c,sql,file);
      await c.query("INSERT INTO evans_bootstrap_progress (filename) VALUES (?)",[file]);
    }
    const audit=await auditProductionSchemaReadiness({connection:c,env:process.env});
    if(audit.errors.length)throw Error(audit.errors.join("; "));
    await c.query("INSERT INTO evans_bootstrap_progress(filename) VALUES (?)",[marker]);
    console.log("Evans baseline passed strict schema readiness; "+audit.checked_tables.length+" tables checked.");
    await configureTrade(c);await configureVerification(c);
    await verifyStorage();
    await provisionFirstAdmin(c);await require("./evansAdminPhone").attachAdminPhone(c);
    await ensureTradingReadiness(c);
    await ensureEvansOperationsSchema(c);await require("../services/evansCatalogue").ensureCatalogueSchema(c);
    await runEvansReleaseAudit(c);
    await seedEvansDemo(c);
  } finally { try{await c.query("SELECT RELEASE_LOCK('evans_initial_schema_v1')");}catch{} await c.end(); }
}
main().catch(error=>{console.error("Evans schema bootstrap stopped:",error.message);process.exitCode=1;}).finally(()=>pool.end().catch(()=>{}));
