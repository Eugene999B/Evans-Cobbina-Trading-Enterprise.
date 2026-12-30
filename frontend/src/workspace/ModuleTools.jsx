import Icon from './Icon';
export function ToolButton({icon,children,primary=false,danger=false,...props}){
 return <button type="button" className={'ev2-tool'+(primary?' ev2-tool-primary':'')+(danger?' ev2-tool-danger':'')} {...props}>{icon&&<Icon name={icon} size={17}/>}<span>{children}</span></button>;
}
export function ModuleTools({children,context,icon='pin'}){
 return <div className="ev2-module-tools">{context&&<div className="ev2-tool-context"><Icon name={icon} size={17}/><span>{context}</span></div>}<div className="ev2-tool-actions">{children}</div></div>;
}
export function MetricStrip({items,label='Summary'}){
 return <div className="ev2-metric-strip" role="group" aria-label={label}>{items.filter(Boolean).map(({label,value,detail,icon,tone},index)=><div className={'ev2-metric '+(tone?'ev2-tone-'+tone:'')} key={label||index}><div className="ev2-metric-cap">{icon&&<Icon name={icon} size={17}/>}<span>{label}</span></div><strong>{value}</strong>{detail&&<small>{detail}</small>}</div>)}</div>;
}
