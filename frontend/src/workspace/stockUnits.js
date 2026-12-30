export const UNITS=[["piece","Piece / each"],["pair","Pair"],["bag","Bag"],["roll","Roll"],["cm","Centimetre · cut by length"],["mm","Millimetre · precise cut"],["m","Metre · whole"],["g","Gram · cut / weigh"],["kg","Kilogram · whole"],["ml","Millilitre · measured"],["l","Litre · whole"]];
export const unit=p=>p?.stock_unit||"piece";
export function unitsLabel(p){return unit(p)==="piece"?"pcs":unit(p)}
export function stockLabel(p,n=p?.quantity){const count=Number(n||0),size=Number(p?.pack_size||1);return count.toLocaleString("en-GH")+" "+unitsLabel(p)+(p?.pack_label&&size>1?" · "+Math.floor(count/size)+" "+p.pack_label+(count%size?" + "+count%size+" loose":""):"")}
export function inputOptions(p){const base=unit(p),opts=[{key:"base",label:base==="piece"?"Pieces":base,factor:1}];
 if(p?.pack_label&&Number(p.pack_size)>1)opts.push({key:"pack",label:p.pack_label+" ("+p.pack_size+" "+unitsLabel(p)+")",factor:Number(p.pack_size)});
 const measure={cm:["m",100],mm:["m",1000],g:["kg",1000],ml:["litres",1000]}[base];
 if(measure)opts.push({key:"measure",label:measure[0],factor:measure[1]});
 return opts;}
export function baseQuantity(p,value,key="base"){if(value===""||value===null||value===undefined)return null;const option=inputOptions(p).find(o=>o.key===key)||inputOptions(p)[0],result=Number(value)*option.factor;return Number.isFinite(result)&&Math.abs(result-Math.round(result))<1e-7&&Math.round(result)>=0&&Math.round(result)<=2147483647?Math.round(result):null;}
