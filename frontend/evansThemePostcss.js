import {themedValue} from './src/workspace/themeColors.js';
// Adapt imported module CSS at build time. Print media and verification
// artwork are deliberately excluded from the interactive colour system.
export default function evansThemePostcss(){
 return {
  postcssPlugin:'evans-native-theme',
  Once(root){
   const file=root.source?.input?.file||'';
   if(!file.includes('/src/')||file.endsWith('/evansTheme.css')||file.endsWith('/workspaceV2.css'))return;
   root.walkRules(rule=>{
    if(!rule.selector||/\.c03-dark-mode|@keyframes|\.ev-print|\.print-only/.test(rule.selector))return;
    let parent=rule.parent;
    while(parent){if(parent.type==='atrule'&&((parent.name==='media'&&/print/.test(parent.params))||/keyframes/.test(parent.name)))return;parent=parent.parent;}
    let background='';
    rule.walkDecls(d=>{if(d.parent===rule&&['background','background-color'].includes(d.prop))background=d.value;});
    for(const d of rule.nodes||[]){
     if(d.type!=='decl')continue;
     d.value=themedValue(d.prop,d.value,background);
    }
   });
  }
 };
}
