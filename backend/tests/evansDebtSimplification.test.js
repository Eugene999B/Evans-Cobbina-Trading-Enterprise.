"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {allowed} = require("../middleware/evansTradeBoundary");
const credit = require("../services/customerCreditTransactionService");
const root=path.join(__dirname,"../..");
const read=file=>fs.readFileSync(path.join(root,file),"utf8");

test("Evans removes credit-limit approvals, settings and account merging at the API boundary",()=>{
  for(const endpoint of ["/debts/customers","/debts/customers/customer-2","/debts/history","/debt-customers/feature-controls","/debt-customers/directory","/debt-customers/customer/2/identity","/sales","/customer-statements","/debt-reminders"])assert.equal(allowed(endpoint),true,endpoint);
  for(const endpoint of ["/sales/credit-approvals","/sales/credit-approvals/2/review","/sales/CREDIT-APPROVALS/2/recovery","/settings/customer-credit","/settings/customer-credit/customers/2","/debt-customers/merge","/debt-customers/merge-preview/","/debt-customers/MERGE-ACCOUNTS","/debt-customers/%6derge","/customer-merge-recovery"])assert.equal(allowed(endpoint),false,endpoint);
});
test("Evans credit approvals cannot be re-enabled by old environment flags",()=>{
  const flags={CHALIN03_CREDIT_PREVIEW:"true",CHALIN03_CREDIT_ENFORCEMENT_PREVIEW:"true"};
  assert.equal(credit.enabled({...flags,EVANS_RAILWAY_ONLY:"true"}),false);
  assert.equal(credit.enabled(flags),true);
});
test("direct credit approval service calls cannot write records in Evans",async()=>{
  const prior=process.env.EVANS_RAILWAY_ONLY;process.env.EVANS_RAILWAY_ONLY="true";
  try{await assert.rejects(credit.prepareCreditSale({query(){throw new Error("Unexpected query")}},{}),{code:"CREDIT_APPROVAL_REMOVED"});}
  finally{if(prior===undefined)delete process.env.EVANS_RAILWAY_ONLY;else process.env.EVANS_RAILWAY_ONLY=prior;}
});
test("active screens use ordinary credit checkout and debt payment procedures without the removed UI",()=>{
  for(const file of ["DebtsPage","LegacyDebtsPage","CustomerStatementPage","NewSalePage","AuditUnlockRequestsPage","SparePartsUsersSettingsWithDebtRemindersPage"]){
    assert.doesNotMatch(read("frontend/src/pages/"+file+".jsx"),/CustomerCreditProfile|CustomerCreditSettingsPanel|CustomerCreditApprovalPanel|CreditRequestRecoveryPanel|TopDebtDeskTools|CustomerDebtConsolidationPanel|CustomerMergeEmergencyPanel|credit_profiles|credit_profile|DebtCardCredit|Resolve duplicates|Open merge workspace/);
  }
  assert.match(read("frontend/src/pages/NewSalePage.jsx"),/axiosClient.post\("\/sales",salePayload\)/);
  assert.match(read("frontend/src/pages/LegacyDebtsPage.jsx"),/Print statement/);
  assert.match(read("frontend/src/pages/DebtsPage.jsx"),/DebtHistoryPanel/);
  assert.doesNotMatch(read("frontend/src/components/CustomerFeatureControlsPanel.jsx"),/customer_merge_enabled|Customer merging/);
});
