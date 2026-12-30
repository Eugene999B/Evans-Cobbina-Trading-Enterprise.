// Native colour tokens for inherited CSS and React style objects. The
// original light colour is the fallback; dark colours are intentional
// semantic surfaces, not a blanket inversion of images or content.
const hex=/^#([\da-f]{3}|[\da-f]{6})$/i;
function rgb(value){
 const text=String(value).trim().toLowerCase();
 if(text==='white')return [255,255,255];if(text==='black')return [0,0,0];
 const m=text.match(hex);if(!m)return null;
 const digits=m[1].length===3?m[1].split('').map(c=>c+c).join(''):m[1];
 return [0,2,4].map(i=>parseInt(digits.slice(i,i+2),16));
}
function profile(value){
 const c=rgb(value);if(!c)return null;
 const [r,g,b]=c,max=Math.max(...c),min=Math.min(...c);
 const l=(.2126*r+.7152*g+.0722*b)/255,chroma=(max-min)/255;
 let hue='neutral';if(chroma>.09){if(r>g*1.17&&r>b*1.12)hue='danger';else if(r>g*.94&&g>b*1.12)hue='gold';else if(g>r*1.11&&g>b*.92)hue='green';else if(b>r*1.08)hue='blue';}
 return {l,chroma,hue};
}
const wrap=(name,original)=>'var(--ev-adapt-'+name+', '+original+')';
function accentBackground(background){
 const p=profile(background);
 return p&&p.l>.42&&p.chroma>.40;
}
function darkBackground(background){
 const p=profile(background);return p&&p.l<.30;
}
const tokenRE=/#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})(?![\da-f])/gi;
function colorToken(original,kind,background){
 if(original.startsWith('#')&&(original.length===9||original.length===5))return original; // alpha overlays retain opacity
 const p=profile(original);if(!p)return original;
 if(kind==='text'){
  if(accentBackground(background)||darkBackground(background))return original;
  if(p.l>.76)return original;
  if(p.l<.36)return wrap(p.hue==='danger'?'danger-text':p.hue==='green'?'success-text':p.hue==='gold'?'gold-text':p.hue==='blue'?'link':'ink',original);
  if(p.hue==='danger')return wrap('danger-text',original);
  if(p.hue==='green')return wrap('success-text',original);
  if(p.hue==='gold')return wrap('gold-text',original);
  if(p.hue==='blue')return wrap('link',original);
  return wrap('muted',original);
 }
 if(kind==='border'){
  if(p.l>.55&&p.chroma<.5)return wrap('border',original);
  return original;
 }
 if(kind==='background'){
  if(p.l>.70&&p.chroma<.34){
   return wrap(p.hue==='gold'?'gold-surface':p.hue==='danger'?'danger-surface':p.hue==='green'?'success-surface':p.hue==='blue'?'blue-surface':p.l>.94?'surface':'raised',original);
  }
  if(p.l<.20&&p.chroma<.3)return wrap('deep',original);
  return original;
 }
 return original;
}
export function themedValue(property,value,background=''){
 if(typeof value!=='string'||value.includes('var(')||value.includes('url('))return value;
 const prop=property.replace(/[A-Z]/g,m=>'-'+m.toLowerCase());
 let kind;
 if(['color','caret-color','text-decoration-color'].includes(prop))kind='text';
 else if(prop==='background'||prop==='background-color'||prop==='background-image')kind='background';
 else if(prop.startsWith('border')||prop==='outline-color')kind='border';
 else return value;
 if(/^(white|black)$/i.test(value.trim()))return colorToken(value.trim(),kind,background);
 return value.replace(tokenRE,c=>colorToken(c,kind,background));
}
export function themedStyle(style){
 if(!style||typeof style!=='object'||Array.isArray(style))return style;
 const bg=style.backgroundColor||style.background||'';
 const entries=Object.entries(style).map(([k,v])=>[k,typeof v==='object'&&v!==null?themedStyle(v):themedValue(k,v,bg)]);
 return entries.every(([k,v])=>style[k]===v)?style:Object.fromEntries(entries);
}
export function themedStyleMap(styles){
 return Object.fromEntries(Object.entries(styles).map(([k,v])=>[k,typeof v==='function'?(...args)=>themedStyle(v(...args)):themedStyle(v)]));
}
