import {dateRange} from './dashboardData';
export default function DateRangeShortcuts({onChange,from,to,automatic=false}) {
 return <div className="evx-date-shortcuts"><span>Quick date range</span><div className="evx-filter-chips" role="group" aria-label="Quick date range">{[['today','Today'],['week','Last 7 days'],['month','This month'],['previous','Last month'],['all','All dates']].map(([id,label])=>{const range=dateRange(id);return <button key={id} type="button" aria-pressed={from===range.from&&to===range.to} onClick={()=>onChange(range)}>{label}</button>})}</div><small>{automatic?"Filters refresh automatically.":"Choose a range, then apply the existing filters."}</small></div>
}
