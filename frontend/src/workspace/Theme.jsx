import {createContext,useContext,useLayoutEffect,useState} from 'react';
import Icon from './Icon';
import './evansTheme.css';
const key='evans:appearance';
const Context=createContext({theme:'light',preference:'light',setPreference:()=>{}});
function stored(){try{const p=localStorage.getItem(key);return ['light','dark'].includes(p)?p:'light'}catch{return 'light'}}
export function ThemeProvider({children}){
 const [preference,setPreference]=useState(stored);
 const theme=preference==='dark'?'dark':'light';
 // Match the early HTML bootstrap. "only light" opts out of automatic
 // browser darkening when the device itself is set to dark.
 useLayoutEffect(()=>{
  const root=document.documentElement,scheme=theme==='dark'?'dark':'only light';
  root.dataset.evansTheme=theme;
  root.style.colorScheme=scheme;
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content',scheme);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='dark'?'#0b1422':'#ffffff');
  try{localStorage.setItem(key,preference)}catch{}
 },[theme,preference]);
 return <Context.Provider value={{theme,preference,setPreference}}>{children}</Context.Provider>;
}
export function useTheme(){return useContext(Context)}
export function ThemeToggle({label=false,className=''}) {
 const {theme,setPreference}=useTheme(),target=theme==='dark'?'light':'dark';
 return <button type="button" className={'ev-theme-toggle '+className} onClick={()=>setPreference(target)} aria-label={'Switch to '+target+' mode'} title={'Switch to '+target+' mode'}><Icon name={theme==='dark'?'sun':'moon'} size={19}/>{label&&<span>{target==='light'?'Light mode':'Dark mode'}</span>}</button>;
}
export function ThemeOptions(){
 const {preference,setPreference}=useTheme();
 return <div className="ev-theme-options"><span>Appearance</span><div role="group" aria-label="Display appearance">{[['light','sun','Light'],['dark','moon','Dark']].map(([id,icon,text])=><button type="button" key={id} aria-pressed={preference===id} onClick={()=>setPreference(id)}><Icon name={icon} size={16}/>{text}</button>)}</div></div>;
}
