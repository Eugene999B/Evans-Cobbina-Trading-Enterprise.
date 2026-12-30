import {themedStyleMap} from "./themeColors.js";
// Surface recipes are intentionally limited to presentation attributes. No
// permission checks, data contracts, form state or workflow logic is changed.
const variants={
 products:{accent:'#19716f',hero:'#0b3457'},'new-sale':{accent:'#ffca1b',hero:'#092552'},
 'sales-history':{accent:'#70a8e8',hero:'#123b66'},'stock-transfers':{accent:'#63c1ba',hero:'#103c50'},
 reports:{accent:'#ffca1b',hero:'#132f5e'},'audit-accounting':{accent:'#9bb8ed',hero:'#233d64'},sms:{accent:'#ffca1b',hero:'#15466b'}
};
const panels=['formPanel','insightPanel','productPanel','panelLarge','panel','controlPanel','filterPanel','healthPanel','moneyFlowPanel','tablePanel','lowStockPanel','transferBuilder','actionDock','flowPanel','periodPanel','exportPanel','signOffPanel','composerPanel','testPanel','summaryPanel','rulesPanel','historyPanel'];
const cards=['summaryCard','productCard','saleCard','commandCard','metricCard','kpiCard','transferCard','scoreCard','paymentCard','templateCard','itemCard','logCard'];
export function workspaceStyles(raw,variant){
 const {accent,hero}=variants[variant]||variants.products,styles={...raw};
 const merge=(key,change)=>{if(raw[key])styles[key]={...raw[key],...change}};
 merge('page',{maxWidth:'none',paddingBottom:'16px'});
 merge('hero',{background:hero,borderRadius:'11px',borderTop:'4px solid '+accent,boxShadow:'none',padding:'22px',marginBottom:'15px'});
 merge('heroMobile',{padding:'16px',borderRadius:'10px'});
 ['heroGlowOne','heroGlowTwo','heroPattern','signalOne','signalTwo'].forEach(k=>merge(k,{display:'none'}));
 merge('heroTitle',{fontFamily:'var(--ev-display, system-ui)',fontSize:'clamp(25px,3vw,37px)',fontWeight:800,letterSpacing:'-0.02em'});
 merge('heroTitleMobile',{fontSize:'25px',lineHeight:1.1});
 merge('heroSubtitle',{fontSize:'13px',lineHeight:1.5});
 merge('eyebrow',{fontSize:'10px',color:'#ffda66',letterSpacing:'.09em'});
 merge('eyebrowDark',{fontSize:'10px',color:'#45617e',letterSpacing:'.06em'});
 merge('heroMetrics',{gap:'9px',marginTop:'17px',gridTemplateColumns:'repeat(auto-fit,minmax(min(132px,100%),1fr))'});
 merge('heroMetric',{background:'#ffffff12',border:'1px solid #ffffff25',borderRadius:'8px',padding:'12px',boxShadow:'none'});
 merge('storeNotice',{borderRadius:'8px',boxShadow:'none',padding:'11px 13px'});
 for(const k of panels)merge(k,{background:'#fff',border:'1px solid #dbe4ee',borderRadius:'11px',boxShadow:'0 2px 5px #16375b07',minWidth:0});
 for(const k of cards)merge(k,{border:'1px solid #dbe4ee',borderRadius:'9px',boxShadow:'none',minWidth:0});
 for(const k of ['panelTitle','sectionTitle'])merge(k,{fontFamily:'var(--ev-display,system-ui)',color:'#092552',fontWeight:800,fontSize:'clamp(20px,2.3vw,27px)',letterSpacing:'-.015em'});
 merge('panelSubtitle',{fontSize:'12px',color:'#65758b'});
 for(const k of ['primaryButton','smallPrimaryButton','searchButton','addButton','submitButton','sendButton'])merge(k,{background:'#123d70',color:'#fff',border:'1px solid #123d70',borderRadius:'7px',boxShadow:'none',fontWeight:750});
 for(const k of ['secondaryButton','smallSecondaryButton','refreshButton','mutedButton'])merge(k,{background:'#eef3f9',border:'1px solid #cdd9e8',borderRadius:'7px',color:'#1b466f',boxShadow:'none',fontWeight:750});
 for(const k of ['heroButtonGold','goldButton'])merge(k,{background:'#ffca1b',color:'#092552',borderRadius:'7px',boxShadow:'none'});
 merge('heroButton',{borderRadius:'7px',boxShadow:'none'});
 merge('productGrid',{gridTemplateColumns:'repeat(auto-fit,minmax(min(310px,100%),1fr))',gap:'12px'});
 merge('productImageBox',{background:'#eaf1f9',borderRadius:'8px'});
 merge('sellingPriceDisplay',{borderRadius:'8px',border:'1px solid #c9dced',background:'#e9f2fb',color:'#092552'});
 merge('productValueStrip',{background:'#f1f5fa',color:'#284967',borderRadius:'7px'});
 merge('totalPanel',{background:'#092552',color:'#fff',borderRadius:'10px',boxShadow:'none'});
 merge('tableWrap',{border:'1px solid #dbe4ee',borderRadius:'8px'});
 for(const key of Object.keys(styles)){
 if(!/button$/i.test(key)||!styles[key]||typeof styles[key]!=="object")continue;
 if(/(tab|toggle|icon|close|nav|chip|sort|hero|gold|badge|selected|active|paymenttype)/i.test(key))continue;
 const danger=/(delete|void|remove|cancel|danger|reject)/i.test(key);
 const secondary=/(secondary|clear|reset|download|edit|refresh|back|print|muted|outline)/i.test(key);
 merge(key,{borderRadius:'8px',boxShadow:'none',fontSize:'13px',fontWeight:650,padding:'9px 13px',minHeight:'40px',...(danger?{background:'var(--ev-ui-surface)',color:'var(--ev-ui-danger)',border:'1px solid var(--ev-ui-danger)'}:secondary?{background:'var(--ev-ui-surface)',color:'var(--ev-ui-heading)',border:'1px solid var(--ev-ui-border)'}:{background:'var(--ev-action,#143d6d)',color:'var(--ev-action-text,#fff)',border:'1px solid var(--ev-action,#143d6d)'})});
 }
 return themedStyleMap(styles);
}
