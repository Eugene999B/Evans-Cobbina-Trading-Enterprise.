import {useState,useRef,useEffect} from "react";
import "./catalogueControls.css";
export const emptyCatalogue=()=>({published:false,description:"",preview:null,photo:undefined});
async function readPhoto(file){
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>20*1024*1024)throw Error("Choose a JPG, PNG or WebP image under 20 MB.");
  const url=URL.createObjectURL(file);
  try{
    const photo=new Image();photo.src=url;await photo.decode();
    if(photo.naturalWidth*photo.naturalHeight>60_000_000)throw Error("This photo is too large. Use a smaller image.");
    const factor=Math.min(1,1200/Math.max(photo.naturalWidth,photo.naturalHeight)),canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(photo.naturalWidth*factor));canvas.height=Math.max(1,Math.round(photo.naturalHeight*factor));
    canvas.getContext("2d").drawImage(photo,0,0,canvas.width,canvas.height);
    const value=canvas.toDataURL("image/webp",.85);
    if(value.length>3*1024*1024*4/3)throw Error("Photo could not be compressed sufficiently.");
    return value;
  }finally{URL.revokeObjectURL(url);}
}
export default function CatalogueProductFields({value,onChange,loading,error,onRetry,disabled,onBusy}){
  const input=useRef(null),alive=useRef(true),[message,setMessage]=useState(""),[processing,setProcessing]=useState(false);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;onBusy(false);};},[]);
  async function choose(event){
    const file=event.target.files?.[0];event.target.value="";
    if(!file)return;
    setProcessing(true);onBusy(true);setMessage("");
    try{const photo=await readPhoto(file);if(alive.current)onChange(previous=>({...previous,photo,preview:photo}));}
    catch(e){if(alive.current)setMessage(e.message||"Photo could not be opened.");}finally{if(alive.current){setProcessing(false);onBusy(false);}}
  }
  return <fieldset className="ev-cat-fields" disabled={disabled||processing}><legend>Public product showcase</legend>
    <p>Upload a real photo of this item and decide whether customers can discover it online.</p>
    {loading?<p role="status">Loading catalogue details…</p>:error?<div role="alert">{error} <button type="button" onClick={onRetry}>Retry</button></div>:<>
      <div className="ev-cat-upload"><div className="ev-cat-photo">{value.preview?<img src={value.preview} alt="Selected product photo"/>:<span>Product photo</span>}</div>
        <div><input ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} hidden/>
          <button type="button" className="ev-cat-secondary" onClick={()=>input.current.click()}>{processing?"Processing photo…":value.preview?"Replace photo":"Upload photo"}</button>
          {value.preview&&<button type="button" className="ev-cat-remove" onClick={()=>onChange(v=>({...v,photo:null,preview:null,published:false}))}>Remove photo</button>}
          <small>JPG, PNG or WebP · automatically resized</small>
        </div></div>{message&&<p role="alert" className="ev-cat-error">{message}</p>}
      <label className="ev-cat-text">Public description (optional)<textarea rows="3" maxLength={500} value={value.description} onChange={e=>onChange(v=>({...v,description:e.target.value}))} placeholder="Fitment, dimensions or helpful product details"/></label>
      <label className="ev-cat-switch-row"><span><strong>Show this product on the website</strong><small>{value.preview?"Customers will see the product name, photo, category and branch. Prices follow your branch settings.":"Upload a photo to make this product eligible for publication."}</small></span><input type="checkbox" checked={value.published} disabled={!value.preview} onChange={e=>onChange(v=>({...v,published:e.target.checked}))}/></label>
    </>}
  </fieldset>;
}
