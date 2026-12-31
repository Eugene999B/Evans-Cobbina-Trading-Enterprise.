import {lazy,Suspense} from "react";
import {BrowserRouter,Routes,Route,Navigate,Link,NavLink,Outlet,useLocation} from "react-router";
import {AuthProvider,useAuth} from "./context/AuthContext";
import {WorkspaceContextProvider} from "./context/WorkspaceContext";
import RoleRoute from "./components/RoleRoute";
import PermissionRoute from "./components/PermissionRoute";
import PageErrorBoundary from "./components/PageErrorBoundary";
import EvansHome,{Brand} from "./EvansHome";
import EvansLogin from "./EvansLogin";
import ChangePassword from "./EvansPasswordChange";
import EvansVerify from "./EvansVerify";
import EvansWorkspace from "./workspace/EvansWorkspace";
import {getSparePartsPageByPath} from "./security/sparePartsPageAccess";
import "./workspace/operationsUpgrade.css";
const Bank=lazy(()=>import("./pages/BankDepositsPage"));
const MoMo=()=> <Bank kind="momo"/>;
const all=["admin","manager","cashier","auditor","staff"], ops=["admin","manager","auditor","staff"], audit=["admin","manager","auditor"], management=["admin","manager"];
const pages=[
 ["products","Inventory",all,lazy(()=>import("./pages/ProductsPage"))],
 ["new-sale","Record sale",all,lazy(()=>import("./pages/NewSalePage"))],
 ["sales-history","Sales history",all,lazy(()=>import("./pages/SalesHistoryPage"))],
 ["purchases","Purchases",ops,lazy(()=>import("./pages/PurchasesPage"))],
 ["returns","Returns",all,lazy(()=>import("./pages/ReturnsPage"))],
 ["low-stock","Stock alerts",ops,lazy(()=>import("./pages/LowStockPage"))],
 ["stock-transfers","Branch transfers",audit,lazy(()=>import("./pages/StockTransfersPage"))],
 ["stock-count","Stock counts",audit,lazy(()=>import("./pages/SparePartsBlindCountPage"))],
 ["debts","Customer balances",all,lazy(()=>import("./pages/DebtsPage"))],
 ["expenses","Expenses",all,lazy(()=>import("./pages/ExpensesPage"))],
 ["daily-closing","Daily closing",all,lazy(()=>import("./pages/DailyClosingPage"))],
 ["reports","Reports",audit,lazy(()=>import("./pages/ReportsPage"))],
 ["audit-accounting","Accounting",audit,lazy(()=>import("./pages/AuditAccountingPage"))],
 ["customer-statement","Customer statements",audit,lazy(()=>import("./pages/CustomerStatementPage"))],
 ["users-settings","Staff settings",["admin"],lazy(()=>import("./pages/SparePartsUsersSettingsWithDebtRemindersPage"))],
 ["sms","Messaging",management,lazy(()=>import("./pages/SmsPage"))],
 ["catalogue-settings","Product Showcase",["admin"],lazy(()=>import("./pages/EvansCatalogueSettings"))],
 ["sms-notifications","SMS Notifications",["admin"],lazy(()=>import("./pages/EvansSmsNotificationsPage"))],
 ["user-permissions","Staff permissions",null,lazy(()=>import("./pages/UserPermissionManagerPage")),"users.permissions.manage"],
 ["activity-log","Audit trail",null,lazy(()=>import("./pages/ActivityLogPage")),"audit.view"],
 ["workers","Staff profiles",["admin"],lazy(()=>import("./pages/EvansStaffDirectory"))],
 ["bank-deposits","Bank registers",[...all,"accountant"],Bank],
 ["momo-accounts","Mobile money registers",[...all,"accountant"],MoMo],
 ["advanced-accounting-intelligence","Accounting intelligence",["admin","manager","auditor","accountant"],lazy(()=>import("./pages/EvansAccountingPage"))],
 ["branch-comparison","Branch comparison",["admin","manager","auditor","accountant"],lazy(()=>import("./pages/EvansBranchComparisonPage"))],
 ["business-reports","Business report",["admin","manager","auditor","accountant"],lazy(()=>import("./pages/EvansBusinessReportPage"))],
 ["payroll","Payroll",["admin","accountant"],lazy(()=>import("./pages/EvansPayrollPage"))],
 ["stock-planning","Stock readiness",ops,lazy(()=>import("./pages/EvansStockPlanning"))],
 ["backup","Backups",null,lazy(()=>import("./pages/BackupPage")),"backup.download"]
];
const PublicCatalogue=lazy(()=>import("./pages/EvansPublicCatalogue"));
const Security=lazy(()=>import("./pages/EvansAccountSecurityPage"));
const TradeApprovals=lazy(()=>import("./components/OperationalApprovalLauncher"));
const Dashboard=lazy(()=>import("./pages/DashboardPage"));

function Safe({children}){return <PageErrorBoundary><Suspense fallback={<p className="ev-loading" role="status">Loading your trading workspace…</p>}>{children}</Suspense></PageErrorBoundary>}
function pageAllowed(auth,path){if(auth.role==="accountant"&&["advanced-accounting-intelligence","business-reports","payroll"].includes(path))return true;const page=getSparePartsPageByPath(path==="workspace"?"/":path==="stock-planning"?"/products":"/"+path);return auth.role==="admin"||!page||auth.hasPermission(page.permission)&&(!page.gate||auth.hasPermission(page.gate));}
function PageGuard({path,children}){const auth=useAuth();return pageAllowed(auth,path)?children:<section className="ev-op-panel"><h2>Access restricted</h2><p>Your current role or page permissions do not allow this workspace. Ask an administrator to review your access.</p><Link to="/account-security">Account security</Link></section>}
function Shell(){
 const auth=useAuth(),location=useLocation();
 if(auth.loading)return <p className="ev-loading" role="status">Restoring your session…</p>;
 if(!auth.isLoggedIn||auth.workspaceCode!=="spare_parts"||!auth.branchId)return <Navigate to="/login" replace/>;
 if(auth.mustChangePassword&&location.pathname!=="/change-password")return <Navigate to="/change-password" replace/>;
 if(location.pathname==="/change-password")return <Safe><Outlet/></Safe>;
 const visible=pages.filter(p=>pageAllowed(auth,p[0])&&(p[2]?.includes(auth.role)||(!p[2]&&auth.hasPermission(p[4]))));
 return <EvansWorkspace key={String(auth.user?.id??auth.user?.username)+':'+auth.branchId} auth={auth} visible={visible} approvals={<Safe><TradeApprovals key={auth.branchId}/></Safe>}><Safe><Outlet/></Safe></EvansWorkspace>;
}
function Overview(){const auth=useAuth();if(auth.role==="accountant")return <Navigate to="/advanced-accounting-intelligence" replace/>;if(auth.role==="auditor")return <Navigate to="/audit-accounting" replace/>;return <PageGuard path="workspace"><Dashboard/></PageGuard>}
export default function EvansApp(){return <AuthProvider><WorkspaceContextProvider><BrowserRouter><Routes><Route path="/" element={<EvansHome/>}/><Route path="/shop" element={<Safe><PublicCatalogue/></Safe>}/><Route path="/verify/:token?" element={<EvansVerify/>}/><Route path="/login" element={<EvansLogin/>}/><Route element={<Shell/>}><Route path="/workspace" element={<Overview/>}/>{pages.map(([path,name,roles,Page,permission])=><Route key={path} path={"/"+path} element={<PageGuard path={path}>{roles?<RoleRoute allowedRoles={roles}><Page/></RoleRoute>:<PermissionRoute permissions={[permission]}><Page/></PermissionRoute>}</PageGuard>}/>)}<Route path="/account-security" element={<Security/>}/><Route path="/change-password" element={<ChangePassword/>}/></Route><Route path="*" element={<div className="ev-not-found"><Brand/><h1>Page not available</h1><p>This address is not part of Evans Trade & Stock.</p><Link to="/">Return to homepage</Link></div>}/></Routes></BrowserRouter></WorkspaceContextProvider></AuthProvider>}
