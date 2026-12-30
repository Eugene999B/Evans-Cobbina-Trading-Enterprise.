import {ThemeToggle} from "./workspace/Theme";
import {useState} from "react";
import {useAuth} from "./context/AuthContext";
import {useNavigate} from "react-router";
import axios from "./api/axiosClient";
import {Arrow,Lock} from "./EvansHome";

export default function EvansPasswordChange(){
 const auth=useAuth(),navigate=useNavigate();
 const [current,setCurrent]=useState(""),[next,setNext]=useState(""),[confirm,setConfirm]=useState(""),[show,setShow]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[changed,setChanged]=useState(false);
 const valid=next.length>=12&&new TextEncoder().encode(next).length<=72&&/[A-Z]/.test(next)&&/[a-z]/.test(next)&&/\d/.test(next)&&/[^A-Za-z0-9]/.test(next);
 const forced=auth.mustChangePassword;
 async function submit(e){
  e.preventDefault();setError("");
  if(!valid||next!==confirm||current===next){setError("Enter a new password that meets all requirements and matches the confirmation.");return;}
  setBusy(true);
  try{
   await axios.post("/auth/change-password",{current_password:current,new_password:next,confirm_password:confirm});
   setCurrent("");setNext("");setConfirm("");setChanged(true);
   const cleared=await auth.logout({expectedToken:auth.token,serverAlreadyRevoked:true});
   if(!cleared)return;
   navigate("/login",{replace:true,state:{passwordChanged:true}});
  }catch(e){setError(e.response?.data?.message||"Unable to change your password. Please try again.");}
  finally{setBusy(false);}
 }
 return <main className="ev-password-page"><div className="ev-password-theme"><ThemeToggle label/></div><section className="ev-password-card"><div className="ev-password-brand"><img src="/images/business/evans-trading-logo.webp" alt="Evans Cobbina Trading Enterprise"/><span><Lock/> ACCOUNT SECURITY</span></div><div className="ev-password-content"><p className="ev-kicker"><span/>{forced?"First-time access":"Account security"}</p><h1>{forced?"Set your new password.":"Change your password."}</h1><p>{forced?"Your temporary password is only for initial access. Create a private password before entering Evans Trade & Stock.":"Enter your current password and choose a new one."}</p>
 <div className="ev-password-account"><strong>{auth.user?.username||"Staff account"}</strong><span>{auth.branchName}</span></div>
 {error&&<p className="ev-error" role="alert">{error}</p>}{changed&&<p role="status">Password changed. Please sign in again.</p>}
 <form onSubmit={submit}>
 <label>{forced?"Temporary password":"Current password"}<input type={show?"text":"password"} autoComplete="current-password" value={current} onChange={e=>setCurrent(e.target.value)} required/></label>
 <label>New password<input type={show?"text":"password"} autoComplete="new-password" value={next} onChange={e=>setNext(e.target.value)} required/></label>
 <label>Confirm new password<input type={show?"text":"password"} autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} required/></label>
 <div className="ev-password-rules"><strong>Password requirements</strong><ul><li>At least 12 characters</li><li>Uppercase and lowercase letters</li><li>Number and symbol</li><li>Different from your {forced?"temporary":"current"} password</li></ul></div>
 <label className="ev-password-show"><input type="checkbox" checked={show} onChange={e=>setShow(e.target.checked)}/> Show passwords</label>
 <button className="ev-amber-btn ev-submit" type="submit" disabled={busy||!current||!valid||next!==confirm||current===next}>{busy?"Saving securely…":"Save new password"}<Arrow/></button>
 </form>
 {!forced&&<button className="ev-password-signout" type="button" disabled={busy} onClick={()=>navigate("/account-security")}>Back to account security</button>}
 <button className="ev-password-signout" disabled={busy} onClick={async()=>{await auth.logout();navigate("/login",{replace:true})}}>Sign out</button></div></section></main>
}
