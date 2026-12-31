"use strict";
// Additive only; the bootstrap holds the Evans schema lock.
async function ensureEvansSmsSchema(c){
 const [[db]]=await c.query("SELECT DATABASE() name");if(db.name!=="evans_business")throw Error("Evans SMS schema requires the Evans database.");
 await c.query(`CREATE TABLE IF NOT EXISTS evans_sms_policies(
 branch_id INT NOT NULL,event_key VARCHAR(48) NOT NULL,enabled TINYINT NOT NULL DEFAULT 0,
 recipient_ids JSON NOT NULL,daily_limit SMALLINT NOT NULL DEFAULT 20,send_hour TINYINT NOT NULL DEFAULT 18,
 since_id BIGINT NOT NULL DEFAULT 0,version BIGINT NOT NULL DEFAULT 1,updated_by INT NOT NULL,
 updated_at TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),PRIMARY KEY(branch_id,event_key)
 ) ENGINE=InnoDB`);
 await c.query(`CREATE TABLE IF NOT EXISTS evans_sms_seen(
 branch_id INT NOT NULL,event_key VARCHAR(48) NOT NULL,source_key VARCHAR(100) NOT NULL,
 observed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(branch_id,event_key,source_key)
 ) ENGINE=InnoDB`);
 await c.query(`CREATE TABLE IF NOT EXISTS evans_sms_outbox(
 id BIGINT AUTO_INCREMENT PRIMARY KEY,branch_id INT NOT NULL,event_key VARCHAR(48) NOT NULL,source_key VARCHAR(100) NOT NULL,
 recipient_id INT NOT NULL,phone_hash CHAR(64) NOT NULL,phone_suffix CHAR(4) NOT NULL,recipient_name VARCHAR(180) NOT NULL,
 policy_version BIGINT NOT NULL,message VARCHAR(480) NOT NULL,status VARCHAR(24) NOT NULL DEFAULT 'queued',
 log_id BIGINT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,attempted_at DATETIME NULL,completed_at DATETIME NULL,
 UNIQUE KEY evans_sms_unique(branch_id,event_key,source_key,phone_hash),INDEX evans_sms_pending(status,created_at),INDEX evans_sms_history(branch_id,created_at)
 ) ENGINE=InnoDB`);
 console.log("Evans notification policy and dispatch schema ready.");
}
module.exports={ensureEvansSmsSchema};
