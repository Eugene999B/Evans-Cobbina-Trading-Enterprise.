import {inputOptions,baseQuantity,unitsLabel} from "./stockUnits";
export default function UnitQuantity({product,value,onChange,mode,setMode,label="Quantity",zero=false}){
 const options=inputOptions(product),option=options.find(o=>o.key===mode)||options[0],converted=baseQuantity(product,value,mode);
 return <div className="evu-field"><label>{label}</label><div className="evu-input"><input type="number" min={zero?"0":option.key==="measure"?"0.001":"1"} step={option.key==="measure"?"any":"1"} value={value} onChange={e=>onChange(e.target.value)} aria-label={label}/>{options.length>1?<select aria-label={label+" unit"} value={option.key} onChange={e=>{setMode(e.target.value);onChange("")}}>{options.map(o=><option key={o.key} value={o.key}>{o.label}</option>)}</select>:<span>{option.label}</span>}</div>{option.key!=="base"&&value!==""&&<small>{converted===null?"Enter a quantity that converts to whole base units.":"Stock movement: "+converted+" "+unitsLabel(product)}</small>}</div>
}
