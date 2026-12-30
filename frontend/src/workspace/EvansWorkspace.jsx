import {ThemeToggle,ThemeOptions} from "./Theme";
import {useEffect,useMemo,useRef,useState} from 'react';
import {NavLink,Link,useLocation,useNavigate} from 'react-router';
import {groups,pageInfo,matchPages,rememberPage} from './catalog';
import Icon from './Icon';
import './workspace.css';
import './workspaceV2.css';

const logo='/images/business/evans-trading-logo.webp';
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
function write(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch{/* private browser */}}
function usePreference(key,initial){
 const [value,setValue]=useState(()=>read(key,initial));
 useEffect(()=>{write(key,value)},[key,value]);
 return [value,setValue];
}
function NavItem({page,onClick}){return <NavLink to={'/'+page.id} end className="evx-nav-link" title={page.label} onClick={onClick}><Icon name={page.icon}/><span>{page.label}</span></NavLink>}
function SectionJump({content,page}){
 const [sections,setSections]=useState([]);
 useEffect(()=>{
   const root=content.current;if(!root)return;
   let timer;
   const update=()=>{const seen=new Set();setSections([...root.querySelectorAll('h2,h3')].filter(el=>{const text=el.textContent.trim();if(!text||!el.getClientRects().length||el.closest('[role="dialog"],dialog,.modal-backdrop,.approval-overlay')||seen.has(text))return false;seen.add(text);return true}).slice(0,18).map((el,i)=>({el,label:el.textContent.trim(),id:String(i)})))};
   const observer=new MutationObserver(()=>{clearTimeout(timer);timer=setTimeout(update,150)});
   observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden','style','open']});update();
   return()=>{clearTimeout(timer);observer.disconnect()};
 },[content,page]);
 if(sections.length<2)return null;
 return <label className="evx-jump"><Icon name="file" size={16}/><select aria-label="Jump to a page section" value="" onChange={e=>{const section=sections.find(s=>s.id===e.target.value);if(section){section.el.setAttribute("tabindex","-1");section.el.focus({preventScroll:true});section.el.scrollIntoView({behavior:"instant",block:"start"})}}}><option value="">Jump to section</option>{sections.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}</select></label>;
}
export default function EvansWorkspace({auth,visible,children,approvals}){
 const location=useLocation(),navigate=useNavigate(),content=useRef(null),searchInput=useRef(null),searchButton=useRef(null),dialog=useRef(null),mobileMenu=useRef(null),closeDrawer=useRef(null);
 const allowed=useMemo(()=>['workspace',...visible.map(p=>p[0]),'account-security'].filter(id=>id!=='workspace'||auth.role!=='auditor').map(pageInfo),[visible,auth.role]);
 const current=allowed.find(p=>'/'+p.id===location.pathname)||pageInfo('workspace');
 const scope='evx:'+String(auth.user?.id??auth.user?.username??'staff')+':'+auth.branchId;
 const [collapsed,setCollapsed]=usePreference(scope+':rail',false);
 const [favorites,setFavorites]=usePreference(scope+':pins',[]);
 const [recent,setRecent]=usePreference(scope+':recent',[]);
 const [compact,setCompact]=usePreference(scope+':density',false);
 const [drawer,setDrawer]=useState(false),[command,setCommand]=useState(false),[query,setQuery]=useState(''),[profile,setProfile]=useState(false);
 const favoriteIds=Array.isArray(favorites)?favorites:[],recentIds=Array.isArray(recent)?recent:[];
 const allowedIds=allowed.map(p=>p.id);
 const pinned=allowed.filter(p=>favoriteIds.includes(p.id));
 const matched=matchPages(allowed,query);
 const resultPages=query.trim()?matched:[...recentIds.map(id=>allowed.find(p=>p.id===id)).filter(Boolean),...allowed.filter(p=>!recentIds.includes(p.id))];
 useEffect(()=>{setDrawer(false);setCommand(false);setProfile(false);if(allowedIds.includes(current.id))setRecent(old=>rememberPage(Array.isArray(old)?old:[],current.id,allowedIds));},[location.pathname]);
 useEffect(()=>{
   const handler=e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setQuery('');setCommand(v=>!v)}if(e.key==='Escape'){setCommand(false);setDrawer(false);setProfile(false)}};
   window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler);
 },[]);
 useEffect(()=>{const el=dialog.current;if(command&&el&&!el.open){el.showModal();searchInput.current?.focus()}else if(!command&&el?.open){el.close();searchButton.current?.focus()}},[command]);
 useEffect(()=>{if(!drawer)return;const previous=document.body.style.overflow;document.body.style.overflow="hidden";closeDrawer.current?.focus();const resize=()=>{if(window.innerWidth>1000)setDrawer(false)};window.addEventListener("resize",resize);return()=>{document.body.style.overflow=previous;window.removeEventListener("resize",resize);mobileMenu.current?.focus()}},[drawer]);
 const openSearch=()=>{setQuery('');setDrawer(false);setCommand(true)};
 const pin=()=>setFavorites(old=>{const list=Array.isArray(old)?old:[];return list.includes(current.id)?list.filter(x=>x!==current.id):[...list,current.id]});
 const displayName=auth.user?.full_name||auth.user?.username||'Staff';
 const mobileIds=(auth.role==='auditor'?['audit-accounting','reports','products']:['workspace','new-sale','products','sales-history']).map(id=>allowed.find(p=>p.id===id)).filter(Boolean);
 const related=current.related.map(id=>allowed.find(p=>p.id===id)).filter(Boolean);
 return <div className={'evx-work'+(collapsed?' evx-rail':'')+(compact?' evx-compact':'')} data-evx-page={current.id}>
   <a className="evx-skip" href="#evx-content">Skip to main content</a>
   <aside className={'evx-side'+(drawer?' evx-side-open':'')} aria-label="Workspace menu">
     <div className="evx-brand"><Link to="/workspace" aria-label="Evans overview"><img src={logo} alt="Evans Trading Enterprise"/></Link><div><strong>EVANS</strong><small>TRADE &amp; STOCK</small></div><button ref={closeDrawer} className="evx-drawer-close evx-icon-button" onClick={()=>setDrawer(false)} aria-label="Close menu"><Icon name="close"/></button></div>
     <div className="evx-branch"><Icon name="pin"/><div><small>ACTIVE BRANCH</small><strong>{auth.branchName||'Selected branch'}</strong></div></div>
     <button className="evx-side-search" onClick={openSearch}><Icon name="search"/><span>Find a page</span><kbd>Ctrl K</kbd></button>
     <nav className="evx-navigation" aria-label="Main pages">
       {pinned.length>0&&<div className="evx-group"><h2>Starred</h2>{pinned.map(p=><NavItem key={p.id} page={p}/>)}</div>}
       {groups.map(([title,ids])=>{const pages=ids.map(id=>allowed.find(p=>p.id===id)).filter(Boolean);return pages.length>0&&<div className="evx-group" key={title}><h2>{title}</h2>{pages.map(p=><NavItem key={p.id} page={p}/>)}</div>})}
     </nav>
     <div className="evx-side-bottom"><button className="evx-collapse" onClick={()=>setCollapsed(v=>!v)} title={collapsed?'Expand sidebar':'Collapse sidebar'}><Icon name="collapse"/><span>Collapse menu</span></button><button onClick={async()=>{await auth.logout();window.location.assign('/login')}} className="evx-signout"><Icon name="logout"/><span>Sign out</span></button></div>
   </aside>
   {drawer&&<button className="evx-scrim" aria-label="Close menu" onClick={()=>setDrawer(false)}/>}
   <main className="evx-main" inert={drawer}>
    <header className="evx-top">
      <div className="evx-top-left"><button ref={mobileMenu} className="evx-mobile-menu evx-icon-button" aria-label="Open navigation" aria-expanded={drawer} onClick={()=>setDrawer(true)}><Icon name="menu"/></button><span className="evx-top-context"><b>Trade &amp; Stock</b><span>/</span>{current.group}</span><span className="evx-mobile-brand">EVANS <small>{auth.branchName}</small></span></div>
      <div className="evx-top-actions"><ThemeToggle/><button ref={searchButton} className="evx-top-search" title="Search pages (Ctrl+K)" onClick={openSearch}><Icon name="search" size={18}/><span>Quick find</span><kbd>⌘ / Ctrl K</kbd></button><button className="evx-icon-button evx-density" title={compact?'Comfortable view':'Compact view'} aria-label={compact?'Comfortable view':'Compact view'} aria-pressed={compact} onClick={()=>setCompact(v=>!v)}><Icon name="settings" size={19}/></button><div className="evx-profile-wrap"><button className="evx-profile" aria-expanded={profile} onClick={()=>setProfile(v=>!v)}><span className="evx-avatar">{displayName.trim().slice(0,2).toUpperCase()}</span><span className="evx-profile-text"><strong>{displayName}</strong><small>{auth.role}</small></span><Icon name="down" size={15}/></button>{profile&&<div className="evx-profile-menu"><ThemeOptions/><Link to="/account-security"><Icon name="lock" size={17}/>Account security</Link><Link to="/change-password"><Icon name="shield" size={17}/>Change password</Link><button onClick={()=>setCompact(v=>!v)}><Icon name="settings" size={17}/>{compact?'Comfortable view':'Compact view'}</button><button onClick={async()=>{await auth.logout();window.location.assign('/login')}}><Icon name="logout" size={17}/>Sign out</button></div>}</div></div>
    </header>
    <div id="evx-content" className="evx-content" tabIndex={-1}>
     {current.id!=='workspace'&&<div className="evx-module-heading"><div className="evx-module-icon"><Icon name={current.icon} size={25}/></div><div className="evx-module-title"><h1>{current.label}</h1><p>{current.description}</p></div><button title={favoriteIds.includes(current.id)?'Remove from starred':'Star this page'} aria-label={favoriteIds.includes(current.id)?'Remove from starred':'Star this page'} aria-pressed={favoriteIds.includes(current.id)} className={'evx-star evx-icon-button'+(favoriteIds.includes(current.id)?' evx-starred':'')} onClick={pin}><Icon name="star"/></button></div>}
     {current.id!=='workspace'&&<div className="evx-context-bar"><div>{related.map(p=><Link key={p.id} to={'/'+p.id}><Icon name={p.icon} size={16}/>{p.label}<Icon name="arrow" size={13}/></Link>)}</div><SectionJump content={content} page={current.id}/></div>}
     <div className="evx-module" ref={content}>{children}</div>
     <footer className="evx-foot"><span>Evans Cobbina Trading Enterprise</span><span>{auth.branchName} · Trade &amp; Stock</span></footer>
    </div>{approvals}
   </main>
   <nav className="evx-bottom" aria-label="Mobile quick navigation" inert={drawer}>{mobileIds.map(p=><NavLink key={p.id} to={'/'+p.id} end><Icon name={p.icon} size={22}/><span>{({workspace:'Home','new-sale':'Sell',products:'Stock','sales-history':'Sales','audit-accounting':'Finance',reports:'Reports'})[p.id]||p.label}</span></NavLink>)}<button aria-expanded={drawer} onClick={()=>setDrawer(true)}><Icon name="menu" size={22}/><span>More</span></button></nav>
   <dialog ref={dialog} className="evx-command" onCancel={()=>setCommand(false)} onClick={e=>{if(e.target===dialog.current)setCommand(false)}}><div className="evx-command-head"><Icon name="search"/><input ref={searchInput} placeholder="Find inventory, receipts, reports…" aria-label="Search workspace pages" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&resultPages.length){navigate('/'+resultPages[0].id);setCommand(false)}}}/><button className="evx-icon-button" onClick={()=>setCommand(false)} aria-label="Close search"><Icon name="close"/></button></div><div className="evx-command-results"><small>{query.trim()?'Matching pages':'Recent and available pages'}</small>{resultPages.length?resultPages.map(p=><button key={p.id} onClick={()=>{navigate('/'+p.id);setCommand(false)}}><span className="evx-result-icon"><Icon name={p.icon}/></span><span><strong>{p.label}</strong><small>{p.description}</small></span><Icon name="arrow" size={17}/></button>):<p>No matching pages. Try a different search.</p>}</div></dialog>
 </div>
}
