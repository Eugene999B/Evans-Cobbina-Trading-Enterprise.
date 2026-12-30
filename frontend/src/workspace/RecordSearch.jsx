import {createContext,useContext,useEffect,useMemo,useRef,useState} from 'react';
import {useLocation,useNavigate} from 'react-router';
import axiosClient from '../api/axiosClient';
import Icon from './Icon';
const Context=createContext(null);
const recordPath=r=>'/'+r.page+'?record='+encodeURIComponent(r.kind+':'+r.id);
const parseRecord=search=>{const text=new URLSearchParams(search).get('record')||'';const match=/^([a-z]+):([1-9]\d{0,14})$/.exec(text);return match?{kind:match[1],id:match[2]}:null;};
export function RecordSearch({open,onClose,button,branchName,allowedPages}){
 const dialog=useRef(null),input=useRef(null),navigate=useNavigate();
 const [q,setQ]=useState(''),[type,setType]=useState('all'),[data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[retry,setRetry]=useState(0),[categoryOptions,setCategoryOptions]=useState([]);
 const term=q.trim(),allowed=useMemo(()=>new Set(allowedPages),[allowedPages]);
 const results=(data?.results||[]).filter(r=>allowed.has(r.page));
 const categories=categoryOptions;
 useEffect(()=>{const el=dialog.current;if(open&&el&&!el.open){setQ('');setType('all');setData(null);setCategoryOptions([]);setError('');el.showModal();input.current?.focus();}else if(!open&&el?.open){el.close();button.current?.focus();}},[open,button]);
 useEffect(()=>{
  setData(null);setError('');if(!open||term.length<2){setBusy(false);return;}
  const abort=new AbortController();setBusy(true);
  const timer=setTimeout(async()=>{try{const {data:response}=await axiosClient.get('/record-search',{params:{q:term,type},signal:abort.signal,timeout:18000});if(!abort.signal.aborted){setData(response);setCategoryOptions(response.categories||[]);setBusy(false);}}
  catch(e){if(!abort.signal.aborted){setError(e.response?.data?.message||'Search is temporarily unavailable. Please try again.');setBusy(false);}}},300);
  return()=>{clearTimeout(timer);abort.abort();};
 },[open,term,type,retry]);
 const go=r=>{if(!allowed.has(r.page))return;onClose();navigate(recordPath(r));};
 return <dialog ref={dialog} className="evx-command evr-search" onCancel={onClose} onClick={e=>{if(e.target===dialog.current)onClose()}}>
  <div className="evx-command-head"><Icon name="search"/><input ref={input} type="search" placeholder="Search records by name, phone, receipt…" aria-label="Search business records" value={q} maxLength={120} onChange={e=>{setData(null);setQ(e.target.value)}} onKeyDown={e=>{if(e.key==='Enter'&&results.length===1&&!busy){e.preventDefault();go(results[0])}}}/><button type="button" className="evx-icon-button" onClick={onClose} aria-label="Close search"><Icon name="close"/></button></div>
  <div className="evr-scope"><span><Icon name="pin" size={15}/>{branchName||'Selected branch'}</span><label>Category <select aria-label="Search record category" value={type} onChange={e=>{setData(null);setType(e.target.value)}}><option value="all">All records</option>{categories.map(c=><option key={c.kind} value={c.kind}>{c.label}</option>)}{type!=='all'&&!categories.some(c=>c.kind===type)&&<option value={type}>{type}</option>}</select></label></div>
  <div className="evx-command-results evr-results" aria-live="polite">
   {term.length<2?<div className="evr-empty"><Icon name="search" size={27}/><strong>Search your business records</strong><p>Enter a product, customer, receipt number, expense, supplier, or other record. Results respect your branch and access rights.</p></div>:busy?<div className="evr-empty" role="status">Searching records…</div>:error?<div className="evr-empty" role="alert"><strong>{error}</strong><button type="button" className="ev2-tool" onClick={()=>setRetry(v=>v+1)}>Try again</button></div>:data&&<>
    {data.unavailable?.length>0&&<p className="evr-warning" role="status">Some record categories could not be searched. Try again or choose a specific category.</p>}
    {results.length===0?<div className="evr-empty"><strong>No matching accessible records</strong><p>Try another name, phone number, product code, date or receipt reference.</p></div>:<><small>{results.length} matching records{type==='all'?' · Up to 8 per category':' · Up to 30'}</small>{[...new Set(results.map(r=>r.category))].map(category=><section className="evr-group" key={category}><h3>{category}</h3>{results.filter(r=>r.category===category).map(r=><button type="button" key={r.kind+':'+r.id} onClick={()=>go(r)}><span className="evx-result-icon"><Icon name={r.icon}/></span><span><strong>{r.title}</strong><small>{r.subtitle||category+' #'+r.id}</small></span><Icon name="arrow" size={17}/></button>)}</section>)}</>}
   </>}
  </div>
 </dialog>;
}
export function RecordDestination({page,children}){
 const location=useLocation(),navigate=useNavigate(),selection=useMemo(()=>parseRecord(location.search),[location.search]);
 const [state,setState]=useState({key:'',record:null,error:''});
 const key=selection?selection.kind+':'+selection.id:'';
 const record=state.key===key&&state.record?.page===page?state.record:null;
 const error=state.key===key?(state.error||(state.record&&state.record.page!==page?'This record belongs to a different module.':'')):'';
 useEffect(()=>{
  if(!selection)return;
  const controller=new AbortController();setState({key,record:null,error:''});
  axiosClient.get('/record-search/'+selection.kind+'/'+selection.id,{signal:controller.signal}).then(({data})=>{if(!controller.signal.aborted)setState({key,record:data.record,error:''});}).catch(e=>{if(!controller.signal.aborted)setState({key,record:null,error:e.response?.data?.message||'The record could not be opened.'});});
  return()=>controller.abort();
 },[key,page]);
 useEffect(()=>{if(key){window.scrollTo({top:0,behavior:"instant"});}},[key]);
 const close=()=>{const params=new URLSearchParams(location.search);params.delete('record');navigate({pathname:location.pathname,search:params.toString()},{replace:true});};
 return <Context.Provider value={record}>{selection&&<section className="evr-focus" aria-label="Selected search record">
  <header><div className="evr-focus-icon"><Icon name={record?.icon||'search'} size={22}/></div><div><small>{record?.category||'Search result'}</small><h2>{record?.title|| (error?'Record unavailable':'Opening record…')}</h2></div><button type="button" onClick={close} className="evx-icon-button" aria-label="Dismiss selected record"><Icon name="close"/></button></header>
  {error?<p role="alert" className="evr-warning">{error}</p>:record?<><div className="evr-details">{record.fields.map(({label,value})=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div><div className="evr-focus-foot">Record #{record.id} · Current branch</div></>:<p role="status">Loading the selected record securely…</p>}
 </section>}{children}</Context.Provider>;
}
export function useSelectedRecord(){return useContext(Context);}
export function useRecordOpen(kind,callback){
 const record=useSelectedRecord(),ref=useRef(callback),handled=useRef('');
 ref.current=callback;
 const key=record?.kind===kind?record.kind+':'+record.id:'';
 useEffect(()=>{if(!key){handled.current='';return;}if(handled.current===key)return;handled.current=key;ref.current(record);},[key]);
}
