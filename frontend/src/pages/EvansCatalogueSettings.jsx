import {useEffect,useState} from "react";
import {Link} from "react-router";
import axiosClient from "../api/axiosClient";
import {useAuth} from "../context/AuthContext";
import "../workspace/catalogueControls.css";
export default function EvansCatalogueSettings(){
 const {branchName,branchId}=useAuth(),[data,setData]=useState(null),[draft,setDraft]=useState(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState("");
 async function load(){setError("");try{const {data:d}=await axiosClient.get("/settings/catalogue/settings");setData(d);setDraft({enabled:d.enabled,showPrices:d.showPrices});}catch(e){setError(e.response?.data?.message||"Could not load catalogue settings.");}}
 useEffect(()=>{load();},[branchId]);
 const dirty=data&&draft&&(data.enabled!==draft.enabled||data.showPrices!==draft.showPrices);
 async function save(){
  setBusy(true);setError("");setNotice("");
  try{const {data:d}=await axiosClient.put("/settings/catalogue/settings",draft);setData(v=>({...v,enabled:d.enabled,showPrices:d.showPrices}));setDraft({enabled:d.enabled,showPrices:d.showPrices});setNotice(d.message);}
  catch(e){setError(e.response?.data?.message||"Could not save settings.");}finally{setBusy(false);}
 }
 return <main className="ev-cat-settings"><section className="ev-cat-admin-hero"><div><small>{branchName} · Website settings</small><h1>Product showcase</h1><p>Manage what customers can discover about your branch online, independently of your internal inventory.</p></div><Link to="/shop" target="_blank" rel="noopener">Visit public catalogue ↗</Link></section>
 {error&&<div role="alert" className="ev-cat-status ev-cat-alert">{error} {!data&&<button type="button" onClick={load}>Retry</button>}</div>}
 {!data&&!error&&<p role="status">Loading catalogue settings…</p>}
 {data&&draft&&<><div className="ev-cat-metrics"><div><strong>{data.total}</strong><small>Active branch products</small></div><div><strong>{data.photos}</strong><small>Products with photos</small></div><div><strong>{data.enabled?data.published:0}</strong><small>Visible to the public</small></div></div>
 <section className="ev-cat-admin-card"><h2>Public visibility</h2><p>These settings apply to {branchName} only. Other branches retain their own settings.</p>
 <label className="ev-cat-switch-row"><span><strong>Enable branch catalogue</strong><small>Pause all public products from this branch without deleting any listing or photo.</small></span><input type="checkbox" checked={draft.enabled} disabled={busy} onChange={e=>setDraft(v=>({...v,enabled:e.target.checked}))}/></label>
 <label className="ev-cat-switch-row"><span><strong>Display selling prices</strong><small>When off, the public API does not return prices. Customers are directed to enquire at the branch.</small></span><input type="checkbox" checked={draft.showPrices} disabled={busy} onChange={e=>setDraft(v=>({...v,showPrices:e.target.checked}))}/></label>
 {draft.showPrices&&!data.showPrices&&<p className="ev-cat-status ev-cat-alert">Your ordinary selling prices will become public for all published products in this branch when saved.</p>}
 {notice&&<p className="ev-cat-status" role="status">{notice}</p>}
 <div className="ev-cat-controls"><small>{dirty?"Unsaved changes":"Settings are up to date"}</small><div><button className="ev-cat-secondary" disabled={!dirty||busy} onClick={()=>setDraft({enabled:data.enabled,showPrices:data.showPrices})}>Discard</button>{" "}<button className="ev-cat-primary" disabled={!dirty||busy} onClick={save}>{busy?"Saving…":"Save settings"}</button></div></div></section>
 <section className="ev-cat-admin-card"><h2>Manage catalogue products</h2><p>Go to Products, create or edit an item, upload its real photo and switch on public visibility. Existing stock stays private until you publish it. No stock quantities, cost prices, supplier or customer details are shared.</p><Link to="/products">Open branch inventory →</Link></section></>}
 </main>;
}
