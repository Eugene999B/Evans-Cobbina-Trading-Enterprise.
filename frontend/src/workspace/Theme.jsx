import {createContext,useContext,useEffect,useState} from 'react';
import Icon from './Icon';
import './evansTheme.css';
const key='evans:appearance';
const Context=createContext({theme:'light',preference:'light',setPreference:()=>{}});
function stored(){try{const p=localStorage.getItem(key);return ['light','dark'].includes(p)?p:'light'}catch{return 'light'}}
export function ThemeProvider({children}){
 const [preference,setPreference]=useState(stored);
 const theme=preference==='dark'?'dark':'light';
 useEffect(()=>{const root=document.documentElement;root.dataset.evansTheme=theme;root.style.colorScheme=theme;document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='dark'?'#0b1422':'#f5f7fa');try{localStorage.setItem(key,preference)}catch{}},[theme,preference]);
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
