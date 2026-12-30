import {dateRange} from './dashboardData';
const options=[['today','Today'],['yesterday','Yesterday'],['week','7 days'],['month','This month'],['previous','Last month'],['year','This year'],['all','All dates']];
export function DateFields({from,to,onChange}) {
 return <div className="ev-date-fields"><label>From date<input aria-label="From date" type="date" value={from} max={to||undefined} onChange={e=>onChange({from:e.target.value,to})}/></label><label>To date<input aria-label="To date" type="date" value={to} min={from||undefined} onChange={e=>onChange({from,to:e.target.value})}/></label></div>
}
export default function DateRangeShortcuts({onChange,from,to,automatic=false}) {
 return <div className="ev-date-toolbar"><div className="ev-date-heading"><strong>Period</strong><span>{from||to?[from||'Beginning',to||'Present'].join(' — '):'All dates'}</span></div><div className="ev-date-pills" role="group" aria-label="Date range">{options.map(([id,label])=>{const range=dateRange(id);return <button key={id} type="button" aria-pressed={from===range.from&&to===range.to} onClick={()=>onChange(range)}>{label}</button>})}</div>{automatic&&<small>Results update when a period is selected.</small>}</div>
}
