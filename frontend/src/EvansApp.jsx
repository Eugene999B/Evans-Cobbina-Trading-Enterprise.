import {lazy,Suspense} from "react";
import {BrowserRouter,Routes,Route,Navigate,Link,NavLink,Outlet} from "react-router";
import {AuthProvider,useAuth} from "./context/AuthContext";
import {WorkspaceContextProvider} from "./context/WorkspaceContext";
import RoleRoute from "./components/RoleRoute";
import PermissionRoute from "./components/PermissionRoute";
import PageErrorBoundary from "./components/PageErrorBoundary";
import EvansHome,{Brand} from "./EvansHome";
import EvansLogin from "./EvansLogin";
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
 ["user-permissions","Staff permissions",null,lazy(()=>import("./pages/UserPermissionManagerPage")),"users.permissions.manage"],
 ["activity-log","Audit trail",null,lazy(()=>import("./pages/ActivityLogPage")),"audit.view"],
 ["backup","Backups",null,lazy(()=>import("./pages/BackupPage")),"backup.download"]
];
const Security=lazy(()=>import("./pages/StaffAccountSecurityPage"));
const Dashboard=lazy(()=>import("./pages/DashboardPage"));
const ChangePassword=lazy(()=>import("./pages/ChangePasswordPage"));
function Safe({children}){return <PageErrorBoundary><Suspense fallback={<p className="ev-loading" role="status">Loading your trading workspace…</p>}>{children}</Suspense></PageErrorBoundary>}
function Shell(){const auth=useAuth();if(auth.loading)return <p className="ev-loading" role="status">Restoring your session…</p>;if(!auth.isLoggedIn||auth.workspaceCode!=="spare_parts"||!auth.branchId)return <Navigate to="/login" replace/>;if(auth.mustChangePassword&&!["/account-security","/change-password"].includes(window.location.pathname))return <Navigate to="/account-security" replace/>;return <div className="ev-work"><aside className="ev-sidebar"><Brand/><h2>Trade & Stock</h2><div className="ev-active-branch"><span>Current branch</span><strong>{auth.branchName}</strong></div><nav aria-label="Workspace navigation"><NavLink to="/workspace">Overview</NavLink>{pages.filter(p=>p[2]?.includes(auth.role)||(!p[2]&&auth.hasPermission(p[4]))).map(p=><NavLink key={p[0]} to={"/"+p[0]}>{p[1]}</NavLink>)}</nav><Link to="/account-security">Account security</Link><button onClick={async()=>{await auth.logout();window.location.assign("/login")}}>Sign out</button></aside><main className="ev-work-content"><header className="ev-work-header"><span>Evans Trade & Stock / {auth.branchName}</span><strong>{auth.user?.full_name||auth.user?.username}</strong></header><Safe><Outlet/></Safe></main></div>}
function Overview(){const auth=useAuth();if(auth.role==="auditor")return <Navigate to="/audit-accounting" replace/>;return <Dashboard/>}
export default function EvansApp(){return <AuthProvider><WorkspaceContextProvider><BrowserRouter><Routes><Route path="/" element={<EvansHome/>}/><Route path="/shop" element={<Navigate to="/#supplies" replace/>}/><Route path="/login" element={<EvansLogin/>}/><Route element={<Shell/>}><Route path="/workspace" element={<Overview/>}/>{pages.map(([path,name,roles,Page,permission])=><Route key={path} path={"/"+path} element={roles?<RoleRoute allowedRoles={roles}><Page/></RoleRoute>:<PermissionRoute permissions={[permission]}><Page/></PermissionRoute>}/>)}<Route path="/account-security" element={<Security/>}/><Route path="/change-password" element={<ChangePassword/>}/></Route><Route path="*" element={<div className="ev-not-found"><Brand/><h1>Page not available</h1><p>This address is not part of Evans Trade & Stock.</p><Link to="/">Return to homepage</Link></div>}/></Routes></BrowserRouter></WorkspaceContextProvider></AuthProvider>}
