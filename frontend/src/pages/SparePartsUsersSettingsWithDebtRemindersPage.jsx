import {useState} from "react";
import {Link} from "react-router";
import StaffPlanningPeriods from "../components/StaffPlanningPeriods";
import CustomerFeatureControlsPanel from "../components/CustomerFeatureControlsPanel";
import ExecutiveBusinessIntelligenceSettingsPanel from "../components/ExecutiveBusinessIntelligenceSettingsPanel";
import UsersSettingsPage from "./UsersSettingsPage";
import DebtReminderSettingsPanel from "../components/DebtReminderSettingsPanel";
import OwnershipReconciliationPanel from "../components/OwnershipReconciliationPanel";
import SalesPlanningScenario from "../components/SalesPlanningScenario";
import OwnerDebtPortfolio from "../components/OwnerDebtPortfolio";
import {useAuth} from "../context/AuthContext";
export default function Settings(){
 const {user}=useAuth(),[tab,setTab]=useState("staff");
 const owner=Number(user?.id)===1&&user?.username==="admin"&&user?.role==="admin",branch=user?.branch_id||user?.default_branch_id;
 const tabs=[["staff","Staff & accounts","Create users and assign roles"],["trading","Trading controls","Customer details and access"],["credit","Debt & reminders","Payment follow-up and reminders"],["planning","Planning & insights","Targets and financial intelligence"],...(owner?[["owner","Owner controls","Protected reconciliation"]]:[])];
 return <div className="ev-op"><section className="ev-op-intro"><div><span className="ev-op-caption">BUSINESS CONFIGURATION</span><h2>Control centre</h2><p>Manage the business by responsibility instead of searching through a single long page.</p></div><div className="ev-settings-header-actions"><Link className="ev-op-button" to="/sms-notifications">SMS notification settings</Link><Link className="ev-op-button" to="/workers">Staff directory</Link></div></section><nav className="ev-settings-nav" aria-label="Settings sections">{tabs.map(([id,title,desc])=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>setTab(id)}><strong>{title}</strong><small>{desc}</small></button>)}</nav>
 {tab==="staff"&&<><section className="ev-op-panel"><h3>Role guide</h3><div className="ev-role-grid">{[["Administrator","All normal business operations and staff administration; original-owner protection remains."],["Manager","Branch oversight, inventory, sales, expense and reporting controls."],["Cashier","Sales, receipts, customer balances and assigned cash duties."],["Auditor","Accounting, reconciliation and authorized trading review or correction."],["Staff","Assigned daily work and branch operations."]].map(([t,d])=><article key={t}><strong>{t}</strong><p>{d}</p></article>)}</div><Link to="/user-permissions">Review individual access</Link></section><UsersSettingsPage/></>}
 {tab==="trading"&&<><CustomerFeatureControlsPanel/></>}
 {tab==="credit"&&<><OwnerDebtPortfolio settings/><DebtReminderSettingsPanel userRole={user?.role} currentStoreCode={user?.branch_code||"STORE"} currentStoreName={user?.branch_name||"Selected branch"}/></>}
 {tab==="planning"&&<><ExecutiveBusinessIntelligenceSettingsPanel/><StaffPlanningPeriods user={user} branchKey={branch}/><SalesPlanningScenario key={String(branch)} branchId={branch} editable/></>}
 {tab==="owner"&&owner&&<OwnershipReconciliationPanel branchId={branch}/>}</div>
}
