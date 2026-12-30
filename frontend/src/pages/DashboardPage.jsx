import {useEffect,useMemo,useState} from 'react';
import {Link} from 'react-router';
import axiosClient from '../api/axiosClient';
import {useAuth} from '../context/AuthContext';
import Icon from '../workspace/Icon';
import {money,count,stockMetrics,receiptSample,paymentMix,dailySeries} from '../workspace/dashboardData';
import '../workspace/dashboard.css';

const periods=[['today','Today'],['week','Last 7 days'],['month','Month to date'],['all','All time']];
const colors=['#164782','#e4a700','#148278','#8264be','#c96b32','#8296ac'];
const dateFormat=new Intl.DateTimeFormat('en-GH',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Africa/Accra'});
const timeFormat=new Intl.DateTimeFormat('en-GH',{hour:'2-digit',minute:'2-digit',timeZone:'Africa/Accra'});
function timestamp(value){const d=new Date(value);return Number.isNaN(d.getTime())?'—':new Intl.DateTimeFormat('en-GH',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Africa/Accra'}).format(d)}
function Panel({title,detail,action,children,className=''}){return <section className={'evx-dash-panel '+className}><div className="evx-panel-head"><div><h2>{title}</h2>{detail&&<p>{detail}</p>}</div>{action}</div>{children}</section>}
function Stat({label,value,detail,icon,tone='blue',to}){const body=<><div className="evx-stat-top"><span>{label}</span><span className={'evx-stat-symbol '+tone}><Icon name={icon}/></span></div><strong>{value}</strong><small>{detail}</small></>;return to?<Link className="evx-stat" to={to}>{body}</Link>:<div className="evx-stat">{body}</div>}
function Chart({days}){
 if(!days||days.some(d=>d.value===null))return <div className="evx-dash-empty">Sales trend is unavailable. Refresh to try again.</div>;
 const high=Math.max(0,...days.map(d=>d.value)),low=Math.min(0,...days.map(d=>d.value)),range=Math.max(high-low,1),base=high/range*100;
 return <div className="evx-chart" role="img" aria-label={days.map(d=>d.label+' '+money(d.value)).join(', ')}><div className="evx-chart-axis"><span>{money(high)}</span><span>{money((high+low)/2)}</span><span>{money(low)}</span></div><div className="evx-chart-body"><div className="evx-chart-grid"/><div className="evx-zero-line" style={{top:base+'%'}}/>{days.map((d,i)=><div className="evx-bar-col" key={d.key}><div className="evx-bar-track"><div title={d.key+': '+money(d.value)} className={'evx-bar '+(d.value<0?'negative':i===days.length-1?'today':'')} style={{top:(d.value>=0?((high-d.value)/range*100):base)+'%',height:Math.max(d.value===0?0:1,Math.abs(d.value)/range*100)+'%'}}/></div><span>{d.label}</span></div>)}</div></div>;
}
export default function DashboardPage(){
 const {user,role,branchId,branchName,branchCode}=useAuth();
 const canManage=['admin','manager'].includes(role);
 const stockAccess=['admin','manager','staff','auditor'].includes(role);
 const [snapshot,setSnapshot]=useState({}),[refresh,setRefresh]=useState(0),[busy,setBusy]=useState(true),[period,setPeriod]=useState('today'),[updated,setUpdated]=useState(null);
 useEffect(()=>{
  let alive=true;const controller=new AbortController();setBusy(true);setSnapshot({});setUpdated(null);
  const requests=[['products','/products'],['sales','/sales',{dashboard_periods:'1'}],['debts','/debts/summary'],...(canManage?[['finance','/reports/summary']]:[])];
  Promise.allSettled(requests.map(([,url,params])=>axiosClient.get(url,{signal:controller.signal,params}))).then(results=>{
   if(!alive)return;
   const data={};results.forEach((r,i)=>{data[requests[i][0]]=r.status==='fulfilled'?r.value.data:null});
   setSnapshot(data);setUpdated(new Date());setBusy(false);
  });
  return()=>{alive=false;controller.abort()};
 },[branchId,role,refresh,canManage]);
 const stock=useMemo(()=>stockMetrics(snapshot.products?.products),[snapshot.products]);
 const recent=useMemo(()=>receiptSample(snapshot.sales?.sales),[snapshot.sales]);
 const mix=useMemo(()=>paymentMix(recent),[recent]);
 const net=snapshot.sales?.net_periods;
 const days=useMemo(()=>dailySeries(net),[net]);
 const debt=snapshot.debts?.summary??snapshot.debts;
 const finance=canManage?snapshot.finance?.summary:null;
 const unavailable=Object.values(snapshot).filter(x=>x===null).length;
 const name=user?.full_name||user?.username||'Staff';
 const amount=busy?'Loading…':money(net?.[period]);
 const total=recent?.length??0;
 const actions=[['new-sale','cart','Record a sale','Start a new basket'],['products','box','Find stock','Search products and quantities'],['sales-history','receipt','Transaction register','Review sales and receipts'],['debts','wallet','Customer accounts','Track outstanding balances'],['daily-closing','check','Close the day','Review settlement records'],...(stockAccess?[['purchases','truck','Receive stock','Record supplier purchases']]:[]),...(canManage?[['reports','chart','Performance studio','Review detailed reporting']]:[])];
 return <div className="evx-dashboard">
  <section className="evx-welcome"><div className="evx-welcome-content"><div className="evx-date"><Icon name="clock" size={15}/>{dateFormat.format(new Date())}</div><h1>Operations overview</h1><p>Welcome, {name}. Monitor today's trade and stock at <b>{branchName||branchCode}</b>.</p><div className="evx-welcome-actions"><Link to="/new-sale"><Icon name="plus"/>Record sale</Link><button onClick={()=>setRefresh(n=>n+1)} disabled={busy}><Icon name="refresh" size={17}/>{busy?'Refreshing…':'Refresh overview'}</button></div></div><div className="evx-welcome-brand"><img src="/images/business/evans-trading-logo.webp" alt="Evans Trading Enterprise"/></div></section>
  <div className="evx-dashboard-status" role="status"><span><Icon name="pin" size={15}/> {branchName||branchCode} · Branch figures</span><span>{busy?'Loading branch data…':updated?'Last checked '+timeFormat.format(updated):''}{unavailable>0?' · '+unavailable+' data source(s) unavailable':''}</span></div>
  <div className="evx-stats">
   <Stat label="Net sales today" value={busy?'…':money(net?.today)} detail="Sales less recorded refunds" icon="receipt" to="/sales-history"/>
   <Stat label="Month to date" value={busy?'…':money(net?.month)} detail="Branch net sales" icon="chart" tone="teal" to={canManage?'/reports':'/sales-history'}/>
   <Stat label="Products in catalogue" value={busy?'…':count(stock?.total)} detail={stock?'Recorded product lines':'Inventory data unavailable'} icon="box" to="/products"/>
   <Stat label="Outstanding balance" value={busy?'…':money(debt?.outstanding_balance??debt?.total_outstanding_balance)} detail="Customer receivables" icon="wallet" tone="gold" to="/debts"/>
  </div>
  <div className="evx-dash-grid evx-dash-grid-primary">
   <Panel title="Sales performance" detail="Unrestricted branch totals · after recorded refunds" className="evx-performance" action={<Link to="/sales-history" className="evx-panel-link">View register <Icon name="arrow" size={15}/></Link>}>
    <div className="evx-periods" role="group" aria-label="Sales period">{periods.map(([id,label])=><button key={id} type="button" aria-pressed={period===id} onClick={()=>setPeriod(id)}>{label}</button>)}</div>
    <div className="evx-performance-total"><small>{periods.find(p=>p[0]===period)?.[1]} · net sales</small><strong>{amount}</strong></div>
    <div className="evx-chart-caption"><b>Seven-day activity</b><span>GHS · recorded sale and refund dates</span></div><Chart days={days}/>
   </Panel>
   <Panel title="Stock attention" detail="Actionable replenishment signals" action={<Link className="evx-panel-link" to={stockAccess?'/low-stock':'/products'}>View stock <Icon name="arrow" size={15}/></Link>}>
    <div className="evx-stock-numbers"><div><span className="evx-status-dot red"/><strong>{count(stock?.empty)}</strong><small>Out of stock</small></div><div><span className="evx-status-dot amber"/><strong>{stock?count(stock.low-stock.empty):'—'}</strong><small>At/below threshold</small></div></div>
    <div className="evx-alerts">{busy?<p className="evx-dash-empty">Loading stock…</p>:!stock?<p className="evx-dash-empty">Stock data unavailable.</p>:stock.alerts.length===0?<p className="evx-dash-empty">{stock.total===0?'No products recorded yet.':'No known products at or below their stock threshold.'}</p>:stock.alerts.slice(0,5).map(p=><Link to="/products" key={p.id} className="evx-alert-row"><span className="evx-alert-symbol"><Icon name="box" size={18}/></span><div><b>{p.name||'Unnamed product'}</b><small>{p.category||'Uncategorised'}</small></div><strong className={Number(p.quantity)<=0?'evx-empty-stock':''}>{count(p.quantity)} left</strong></Link>)}</div>
   </Panel>
  </div>
  <Panel title="Quick actions" detail="Jump directly into the work you need to do." className="evx-quick-panel"><div className="evx-quick-grid">{actions.map(([id,icon,title,detail])=><Link key={id} to={'/'+id}><span><Icon name={icon}/></span><div><b>{title}</b><small>{detail}</small></div><Icon name="arrow" size={16}/></Link>)}</div></Panel>
  <div className="evx-dash-grid">
   <Panel title="Recent completed receipts" detail="Latest records returned by the sales register" action={<Link className="evx-panel-link" to="/sales-history">All receipts <Icon name="arrow" size={15}/></Link>}>
    {!recent?<p className="evx-dash-empty">{busy?'Loading receipts…':'Receipt records unavailable.'}</p>:recent.length===0?<p className="evx-dash-empty">No completed receipts recorded.</p>:<div className="evx-recent-list">{recent.slice(0,6).map(s=><Link key={s.id} to="/sales-history"><span className="evx-receipt-symbol"><Icon name="receipt" size={19}/></span><div><b>{s.receipt_number||'Sale #'+s.id}</b><small>{s.customer_name||'Walk-in customer'} · {timestamp(s.created_at||s.sale_date)}</small></div><strong>{money(s.net_sales_after_refunds??s.total)}<small>{s.payment_type||'Payment unspecified'}</small></strong></Link>)}</div>}
   </Panel>
   <Panel title="Receipt payment types" detail="Count of recent completed receipts, not total cash collected">
    {!mix?<p className="evx-dash-empty">Payment breakdown unavailable.</p>:total===0?<p className="evx-dash-empty">No completed receipts available.</p>:<><div className="evx-mix-bar" role="img" aria-label={mix.map(m=>m.label+': '+m.value).join(', ')}>{mix.map((m,i)=>m.value>0&&<span key={m.label} style={{width:(m.value/total*100)+'%',background:colors[i]}} title={m.label+': '+m.value}/>)}</div><div className="evx-mix-total"><strong>{count(total)}</strong><small>completed receipts in sample</small></div><div className="evx-mix-legend">{mix.map((m,i)=><div key={m.label}><span style={{background:colors[i]}}/><b>{m.label}</b><strong>{count(m.value)}</strong></div>)}</div></>}
   </Panel>
  </div>
  {canManage&&<Panel title="Management financial snapshot" detail="Official branch report aggregates · all time" action={<Link className="evx-panel-link" to="/reports">Open reports <Icon name="arrow" size={15}/></Link>}><div className="evx-finance-grid">{[['Net merchandise sales',finance?.net_merchandise_sales],['Net sales after refunds',finance?.net_sales_after_refunds??finance?.total_sales_amount],['Discounts',finance?.total_discount_amount],['Refunds',finance?.total_refunds],['Net profit',finance?.net_profit]].map(([label,v])=><div key={label}><small>{label}</small><strong>{busy?'…':money(v)}</strong></div>)}</div></Panel>}
 </div>
}
