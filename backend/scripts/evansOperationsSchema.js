"use strict";
async function ensureEvansOperationsSchema(c){
 const [[db]]=await c.query("SELECT DATABASE() AS name");
 if(db.name!=="evans_business")throw Error("Evans operation schema requires the Evans database.");
 const columns=[["stock_unit","VARCHAR(12) NOT NULL DEFAULT 'piece'"],["pack_label","VARCHAR(12) NULL"],["pack_size","INT NOT NULL DEFAULT 1"]];
 for(const [name,ddl] of columns){
  const [[r]]=await c.query("SELECT COUNT(*) n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='products' AND COLUMN_NAME=?",[name]);
  if(!Number(r.n))await c.query("ALTER TABLE products ADD COLUMN "+name+" "+ddl);
 }
 await c.query(`CREATE TABLE IF NOT EXISTS evans_staff_profiles(
 user_id INT PRIMARY KEY, job_title VARCHAR(120) NULL, department VARCHAR(100) NULL,
 employment_start DATE NULL, notes VARCHAR(500) NULL, updated_by INT NULL,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 CONSTRAINT fk_evans_staff_profile_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
 ) ENGINE=InnoDB`);
 const profileColumns=[["employment_type","VARCHAR(40) NULL"],["appointment_date","DATE NULL"],["email","VARCHAR(180) NULL"],["address","VARCHAR(240) NULL"],["date_of_birth","DATE NULL"],["emergency_contact_name","VARCHAR(120) NULL"],["emergency_contact_phone","VARCHAR(40) NULL"],["photo","MEDIUMBLOB NULL"]];
 for(const [name,ddl] of profileColumns){
 const [[r]]=await c.query("SELECT COUNT(*) n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='evans_staff_profiles' AND COLUMN_NAME=?",[name]);
 if(!Number(r.n))await c.query("ALTER TABLE evans_staff_profiles ADD COLUMN "+name+" "+ddl);
 }
 // Additive settlement evidence; prior return rows remain unchanged.
 for(const [table,name,ddl] of [
  ["sales","exchange_credit","DECIMAL(12,2) NOT NULL DEFAULT 0"],
  ["returns","exchange_credit","DECIMAL(12,2) NOT NULL DEFAULT 0"],
  ["returns","exchange_sale_id","INT NULL"],
  ["returns","settlement_outcome","VARCHAR(20) NULL"],
  ["returns","stock_disposition","VARCHAR(20) NOT NULL DEFAULT 'restock'"],
  ["returns","return_value","DECIMAL(12,2) NULL"],
  ["returns","debt_reduction","DECIMAL(12,2) NULL"],
  ["returns","funding_source","VARCHAR(32) NOT NULL DEFAULT 'today_closing'"],
  ["returns","funding_reference","VARCHAR(180) NULL"],
  ["returns","additional_payment_reference","VARCHAR(180) NULL"]
 ]){const [[r]]=await c.query("SELECT COUNT(*) n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?",[table,name]);if(!Number(r.n))await c.query("ALTER TABLE "+table+" ADD COLUMN "+name+" "+ddl);}
 await require("./evansFinanceSchema").ensureEvansFinanceSchema(c);
 await require("./evansSmsSchema").ensureEvansSmsSchema(c);
 for(const [table,name,ddl] of [["evans_document_issues","staff_user_id","INT NULL"],["evans_payroll_runs","payment_date","DATE NULL"]]){
 const [[r]]=await c.query("SELECT COUNT(*) n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?",[table,name]);if(!Number(r.n))await c.query("ALTER TABLE "+table+" ADD COLUMN "+name+" "+ddl);
 }
 // Backfill only exact historic Evans employee card filenames.
 await c.query("UPDATE evans_document_issues i JOIN users u ON i.filename=CONCAT('EVS-',LPAD(u.id,6,'0'),'-ID-card.pdf') SET i.staff_user_id=u.id WHERE i.document_kind='staff identity card' AND i.staff_user_id IS NULL");
 await c.query("UPDATE auth_sessions SET revoked_at=UTC_TIMESTAMP(),revocation_reason='password_only_cutover' WHERE revoked_at IS NULL AND login_method IN ('authenticator','passkey','google','recovery_code','sms')");

 console.log("Evans stock unit and staff profile schema ready.");
}
module.exports={ensureEvansOperationsSchema};
