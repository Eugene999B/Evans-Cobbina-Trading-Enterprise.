import {lazy,Suspense,useEffect,useState} from "react";
import {BrowserRouter,Routes,Route,Navigate,Link,NavLink,Outlet,useLocation} from "react-router";
import {AuthProvider,useAuth} from "./context/AuthContext";
import {WorkspaceContextProvider} from "./context/WorkspaceContext";
import RoleRoute from "./components/RoleRoute";
import PermissionRoute from "./components/PermissionRoute";
import PageErrorBoundary from "./components/PageErrorBoundary";
import EvansHome,{Brand,Pin,Lock,Arrow} from "./EvansHome";
import EvansLogin from "./EvansLogin";
import ChangePassword from "./EvansPasswordChange";
import EvansVerify from "./EvansVerify";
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
const TradeApprovals=lazy(()=>import("./components/OperationalApprovalLauncher"));
const Dashboard=lazy(()=>import("./pages/DashboardPage"));

function Safe({children}){return <PageErrorBoundary><Suspense fallback={<p className="ev-loading" role="status">Loading your trading workspace…</p>}>{children}</Suspense></PageErrorBoundary>}
const groups=[
 ["Trading",["new-sale","sales-history","returns","debts","customer-statement"]],
 ["Stock",["products","purchases","low-stock","stock-transfers","stock-count"]],
 ["Finance & reporting",["expenses","daily-closing","reports","audit-accounting"]],
 ["Administration",["users-settings","sms","user-permissions","activity-log","backup"]]
];
function Shell(){
 const auth=useAuth(),location=useLocation(),[menu,setMenu]=useState(false);
 useEffect(()=>setMenu(false),[location.pathname]);
 if(auth.loading)return <p className="ev-loading" role="status">Restoring your session…</p>;
 if(!auth.isLoggedIn||auth.workspaceCode!=="spare_parts"||!auth.branchId)return <Navigate to="/login" replace/>;
 if(auth.mustChangePassword&&location.pathname!=="/change-password")return <Navigate to="/change-password" replace/>;
 if(location.pathname==="/change-password")return <Safe><Outlet/></Safe>;
 const visible=pages.filter(p=>p[2]?.includes(auth.role)||(!p[2]&&auth.hasPermission(p[4])));
 const current=pages.find(p=>"/"+p[0]===location.pathname)?.[1]||(location.pathname==="/account-security"?"Account security":location.pathname==="/change-password"?"Change password":"Overview");
 const displayName=auth.user?.full_name||auth.user?.username||"Staff";
 return <div className="ev-work"><aside className={"ev-sidebar "+(menu?"ev-sidebar-open":"")}><div className="ev-sidebar-top"><Brand/><button className="ev-sidebar-close" type="button" aria-label="Close workspace menu" onClick={()=>setMenu(false)}>×</button></div><h2>Trade & Stock</h2><div className="ev-active-branch"><Pin/><div><span>Current branch</span><strong>{auth.branchName}</strong></div></div><nav aria-label="Workspace navigation"><NavLink to="/workspace"><span className="ev-nav-dot"/>Overview</NavLink>{groups.map(([title,keys])=>{const items=keys.map(key=>visible.find(p=>p[0]===key)).filter(Boolean);return items.length?<div className="ev-nav-group" key={title}><h3>{title}</h3>{items.map(p=><NavLink key={p[0]} to={"/"+p[0]}><span className="ev-nav-dot"/>{p[1]}</NavLink>)}</div>:null})}</nav><div className="ev-sidebar-footer"><Link to="/account-security"><Lock/> Account security</Link><button onClick={async()=>{await auth.logout();window.location.assign("/login")}}>Sign out <Arrow direction="up"/></button></div></aside>{menu&&<button className="ev-menu-backdrop" aria-label="Close workspace menu" onClick={()=>setMenu(false)}/>}<main className="ev-work-content"><header className="ev-work-header"><div className="ev-work-heading"><button type="button" className="ev-work-menu" onClick={()=>setMenu(true)} aria-label="Open workspace menu" aria-expanded={menu}>☰</button><div><span>Trade & Stock / {auth.branchName}</span><h1>{current}</h1></div></div><div className="ev-profile"><span className="ev-avatar" aria-hidden="true">{displayName.trim().slice(0,1).toUpperCase()}</span><div><strong>{displayName}</strong><small>{auth.role}</small></div></div></header><div className="ev-work-body"><Safe><Outlet/></Safe></div><Safe><TradeApprovals key={auth.branchId}/></Safe></main></div>
}
function Overview(){const auth=useAuth();if(auth.role==="auditor")return <Navigate to="/audit-accounting" replace/>;return <Dashboard/>}
export default function EvansApp(){return <AuthProvider><WorkspaceContextProvider><BrowserRouter><Routes><Route path="/" element={<EvansHome/>}/><Route path="/shop" element={<Navigate to="/#supplies" replace/>}/><Route path="/verify/:token?" element={<EvansVerify/>}/><Route path="/login" element={<EvansLogin/>}/><Route element={<Shell/>}><Route path="/workspace" element={<Overview/>}/>{pages.map(([path,name,roles,Page,permission])=><Route key={path} path={"/"+path} element={roles?<RoleRoute allowedRoles={roles}><Page/></RoleRoute>:<PermissionRoute permissions={[permission]}><Page/></PermissionRoute>}/>)}<Route path="/account-security" element={<Security/>}/><Route path="/change-password" element={<ChangePassword/>}/></Route><Route path="*" element={<div className="ev-not-found"><Brand/><h1>Page not available</h1><p>This address is not part of Evans Trade & Stock.</p><Link to="/">Return to homepage</Link></div>}/></Routes></BrowserRouter></WorkspaceContextProvider></AuthProvider>}
