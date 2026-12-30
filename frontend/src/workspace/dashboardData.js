export const numeric = value => value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
export const money = value => numeric(value)===null?'Unavailable':new Intl.NumberFormat('en-GH',{style:'currency',currency:'GHS',maximumFractionDigits:2}).format(Number(value));
export const count = value => numeric(value)===null?'—':new Intl.NumberFormat('en-GH').format(Number(value));
export function stockMetrics(products){
 if(!Array.isArray(products))return null;
 const known=products.filter(p=>numeric(p.quantity)!==null);
 const low=known.filter(p=>numeric(p.low_stock_threshold)!==null&&Number(p.quantity)<=Number(p.low_stock_threshold));
 const empty=known.filter(p=>Number(p.quantity)<=0);
 const alerts=[...new Map([...empty,...low].map(p=>[p.id,p])).values()].sort((a,b)=>Number(a.quantity)-Number(b.quantity));
 return {total:products.length,known:known.length,empty:empty.length,low:alerts.length,alerts};
}
export function receiptSample(sales){
 if(!Array.isArray(sales))return null;
 return sales.filter(s=>Number(s.is_voided||0)!==1&&String(s.sale_status||'completed').toLowerCase()==='completed');
}
export function paymentMix(sales){
 if(!Array.isArray(sales))return null;
 const result={Cash:0,'Mobile money':0,Bank:0,Credit:0,Mixed:0,Other:0};
 for(const sale of sales){
  const s=String(sale.payment_type??'').toLowerCase();
  const label=s.includes('mixed')?'Mixed':s.includes('credit')?'Credit':s.includes('momo')||s.includes('mobile')?'Mobile money':s.includes('bank')?'Bank':s.includes('cash')?'Cash':'Other';
  result[label]++;
 }
 return Object.entries(result).map(([label,value])=>({label,value}));
}
export function dailySeries(periods,now=new Date()){
 if(!periods?.by_day||typeof periods.by_day!=='object')return null;
 const today=now.toISOString().slice(0,10);
 const start=Date.parse(today+'T00:00:00Z');
 return Array.from({length:7},(_,i)=>{const day=new Date(start-(6-i)*86400000);const key=day.toISOString().slice(0,10);return {key,label:day.toLocaleDateString('en-GH',{weekday:'short',timeZone:'Africa/Accra'}),value:numeric(periods.by_day[key]??0)}});
}
export function inventoryView(products,query,filter,order){
 const q=query.trim().toLowerCase();
 const items=products.filter(p=>[p.name,p.size,p.category,p.barcode].join(' ').toLowerCase().includes(q)).filter(p=>{
  const qty=numeric(p.quantity),threshold=numeric(p.low_stock_threshold);
  return filter==='out'?qty!==null&&qty<=0:filter==='low'?qty!==null&&qty>0&&threshold!==null&&qty<=threshold:filter==='available'?qty!==null&&qty>0:true;
 });
 if(order==='name')items.sort((a,b)=>String(a.name||'').localeCompare(String(b.name||'')));
 if(order==='quantity')items.sort((a,b)=>(numeric(a.quantity)??Infinity)-(numeric(b.quantity)??Infinity));
 if(order==='category')items.sort((a,b)=>String(a.category||'').localeCompare(String(b.category||''))||String(a.name||'').localeCompare(String(b.name||'')));
 return items;
}
export function dateRange(period, now=new Date()){
 const today=now.toISOString().slice(0,10),day=Date.parse(today+'T00:00:00Z');
 const date=offset=>new Date(day+offset*86400000).toISOString().slice(0,10);
 switch(period){
 case 'today':return {from:today,to:today};
 case 'yesterday':return {from:date(-1),to:date(-1)};
 case 'year':return {from:today.slice(0,4)+'-01-01',to:today};
 case 'week':return {from:date(-6),to:today};
 case 'month':return {from:today.slice(0,7)+'-01',to:today};
 case 'previous':{const end=new Date(Date.parse(today.slice(0,7)+'-01T00:00:00Z')-86400000).toISOString().slice(0,10);return {from:end.slice(0,7)+'-01',to:end};}
 default:return {from:'',to:''};
 }
}
