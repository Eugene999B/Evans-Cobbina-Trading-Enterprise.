"use strict";
// Additive Evans-only migration. No existing payroll or trading data is rewritten.
async function ensureEvansFinanceSchema(c){
 const [[db]]=await c.query("SELECT DATABASE() name");if(db.name!=="evans_business")throw Error("Evans finance schema requires the Evans database");
 const [[role]]=await c.query("SHOW COLUMNS FROM users LIKE 'role'");
 if(role&&String(role.Type).startsWith("enum(")&&!String(role.Type).includes("'accountant'"))await c.query("ALTER TABLE users MODIFY role ENUM('admin','manager','staff','cashier','auditor','accountant') NOT NULL DEFAULT 'cashier'");
 const fields=[["monthly_salary","DECIMAL(14,2) NULL"],["ssnit_employee_pct","DECIMAL(5,2) NULL"],["ssnit_employer_pct","DECIMAL(5,2) NULL"],["recurring_deduction","DECIMAL(14,2) NULL"],["deduction_label","VARCHAR(120) NULL"],["payroll_enabled","TINYINT(1) NOT NULL DEFAULT 0"]];
 for(const [name,type] of fields){const [[r]]=await c.query("SELECT COUNT(*) n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='evans_staff_profiles' AND COLUMN_NAME=?",[name]);if(!Number(r.n))await c.query("ALTER TABLE evans_staff_profiles ADD COLUMN "+name+" "+type);}
 await c.query(`CREATE TABLE IF NOT EXISTS evans_finance_journals(
 id BIGINT AUTO_INCREMENT PRIMARY KEY, branch_id INT NOT NULL, entry_date DATE NOT NULL,
 description VARCHAR(240) NOT NULL, reference VARCHAR(100) NOT NULL, source_key VARCHAR(100) NULL,
 status ENUM('draft','posted','cancelled') NOT NULL DEFAULT 'draft', created_by INT NOT NULL,
 posted_by INT NULL, posted_at DATETIME NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 reversal_of BIGINT NULL, UNIQUE KEY unique_branch_source(branch_id,source_key), UNIQUE KEY unique_reversal(reversal_of),
 INDEX journal_branch_date(branch_id,entry_date,status)
 ) ENGINE=InnoDB`);
 await c.query(`CREATE TABLE IF NOT EXISTS evans_finance_journal_lines(
 id BIGINT AUTO_INCREMENT PRIMARY KEY, journal_id BIGINT NOT NULL, account_code VARCHAR(12) NOT NULL,
 debit DECIMAL(14,2) NOT NULL DEFAULT 0, credit DECIMAL(14,2) NOT NULL DEFAULT 0,
 memo VARCHAR(160) NULL, CONSTRAINT evans_journal_line_fk FOREIGN KEY(journal_id) REFERENCES evans_finance_journals(id)
 ) ENGINE=InnoDB`);
 await c.query(`CREATE TABLE IF NOT EXISTS evans_finance_period_locks(
 branch_id INT NOT NULL, locked_through DATE NOT NULL, locked_by INT NOT NULL, locked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(branch_id)
 ) ENGINE=InnoDB`);
 await c.query(`CREATE TABLE IF NOT EXISTS evans_payroll_runs(
 id BIGINT AUTO_INCREMENT PRIMARY KEY, branch_id INT NOT NULL, period CHAR(7) NOT NULL,
 status ENUM('draft','approved','paid') NOT NULL DEFAULT 'draft', prepared_by INT NOT NULL,
 approved_by INT NULL, approved_at DATETIME NULL, paid_by INT NULL, paid_at DATETIME NULL,
 payment_reference VARCHAR(120) NULL, payment_account VARCHAR(12) NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, UNIQUE KEY evans_run_period(branch_id,period)
 ) ENGINE=InnoDB`);
 await c.query(`CREATE TABLE IF NOT EXISTS evans_payroll_lines(
 id BIGINT AUTO_INCREMENT PRIMARY KEY, run_id BIGINT NOT NULL, user_id INT NOT NULL,
 staff_name VARCHAR(180) NOT NULL, staff_code VARCHAR(32) NOT NULL, job_title VARCHAR(120) NULL,
 base_salary DECIMAL(14,2) NOT NULL, bonus DECIMAL(14,2) NOT NULL DEFAULT 0, allowance DECIMAL(14,2) NOT NULL DEFAULT 0,
 employee_pct DECIMAL(5,2) NOT NULL DEFAULT 0, employer_pct DECIMAL(5,2) NOT NULL DEFAULT 0,
 employee_pension DECIMAL(14,2) NOT NULL, employer_pension DECIMAL(14,2) NOT NULL,
 recurring_deduction DECIMAL(14,2) NOT NULL DEFAULT 0, deduction_label VARCHAR(120) NULL,
 other_deduction DECIMAL(14,2) NOT NULL DEFAULT 0, other_label VARCHAR(120) NULL, withholding DECIMAL(14,2) NOT NULL DEFAULT 0,
 net_pay DECIMAL(14,2) NOT NULL, UNIQUE KEY evans_payroll_staff(run_id,user_id),
 CONSTRAINT evans_payroll_run_fk FOREIGN KEY(run_id) REFERENCES evans_payroll_runs(id)
 ) ENGINE=InnoDB`);
 console.log("Evans accounting and payroll schema ready.");
}
module.exports={ensureEvansFinanceSchema};
