import {useState} from "react";
export const blankStaffProfile={job_title:"",department:"",employment_start:"",employment_type:"",appointment_date:"",email:"",address:"",date_of_birth:"",emergency_contact_name:"",emergency_contact_phone:"",notes:"",monthly_salary:"",ssnit_employee_pct:"",ssnit_employer_pct:"",recurring_deduction:"",deduction_label:"",payroll_enabled:0};
const types=["Permanent","Fixed term","Part time","Casual","Internship","Probation"];
async function resizePhoto(file){
 if(!file||!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>12*1024*1024)throw Error("Choose a JPG, PNG or WebP photograph under 12 MB.");
 const url=URL.createObjectURL(file);
 try{const image=new Image();image.src=url;await image.decode();const c=document.createElement("canvas");c.width=420;c.height=520;const ctx=c.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);const scale=Math.max(c.width/image.width,c.height/image.height);ctx.drawImage(image,(c.width-image.width*scale)/2,(c.height-image.height*scale)/2,image.width*scale,image.height*scale);const data=c.toDataURL("image/jpeg",.85);if(data.length>400000)throw Error("Photo is too large. Choose a smaller image.");return data;}finally{URL.revokeObjectURL(url);}
}
export default function EvansStaffProfileFields({value,onChange,mode="all"}){
 const [error,setError]=useState(""),[reading,setReading]=useState(false);
 const set=(k,v)=>onChange({...value,[k]:v});
 const field=(k,label,type="text",max=120)=><label key={k}>{label}<input type={type} value={value[k]??""} maxLength={max} onChange={e=>set(k,e.target.value)}/></label>;
 return <div className="ev-people-fields">
 {mode!=="compensation"&&<>
 <div className="ev-photo-upload">{value.photo?<img src={value.photo} alt="Staff photograph"/>:<div className="ev-photo-placeholder" aria-hidden="true">PHOTO</div>}<div><strong>Staff photograph</strong><p>Use a clear head-and-shoulders photo. It will appear on the ID card.</p><label className="ev-photo-picker">{reading?"Preparing photo…":"Choose photo"}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={reading} onChange={async e=>{const file=e.target.files?.[0];if(!file)return;setReading(true);setError("");try{set("photo",await resizePhoto(file))}catch(err){setError(err.message)}finally{setReading(false)}}}/></label>{value.photo&&<button type="button" className="secondary-button" onClick={()=>set("photo",null)}>Remove photo</button>}{error&&<p role="alert">{error}</p>}</div></div>
 <h3>Employment details</h3><div className="ev-people-grid">{field("job_title","Job title")}{field("department","Department","text",100)}<label>Employment type<select value={value.employment_type||""} onChange={e=>set("employment_type",e.target.value)}><option value="">Not recorded</option>{types.map(t=><option key={t}>{t}</option>)}</select></label>{field("employment_start","Employment start","date")}{field("appointment_date","Appointment date","date")}</div>
 </>}
 <h3>Compensation & payroll</h3><p>Configure approved amounts for future payroll drafts. Existing approved payroll is not changed.</p><label className="ev-payroll-toggle"><input type="checkbox" checked={Boolean(Number(value.payroll_enabled))} onChange={e=>set("payroll_enabled",e.target.checked?1:0)}/> Include this worker in payroll</label><div className="ev-people-grid">{[["monthly_salary","Monthly base salary (GHS)"],["ssnit_employee_pct","Employee pension / SSNIT (%)"],["ssnit_employer_pct","Employer pension / SSNIT (%)"],["recurring_deduction","Recurring deduction (GHS)"]].map(([k,label])=><label key={k}>{label}<input type="number" min="0" step=".01" max={k.endsWith("_pct")?100:1000000000} value={value[k]??""} onChange={e=>set(k,e.target.value)} required={Boolean(Number(value.payroll_enabled))&&k!=="recurring_deduction"}/></label>)}{field("deduction_label","Recurring deduction description")}</div><p>Use management-approved pension rates; enter 0 where not applicable.</p>
 {mode!=="compensation"&&<>
 <h3>Personal & emergency contact</h3><div className="ev-people-grid">{field("email","Email","email",180)}{field("date_of_birth","Date of birth","date")}{field("address","Residential address","text",240)}{field("emergency_contact_name","Emergency contact name")}{field("emergency_contact_phone","Emergency contact phone","tel",40)}</div>
 <label>Internal notes<textarea value={value.notes||""} maxLength={500} rows={3} onChange={e=>set("notes",e.target.value)}/></label>
 </>}
 </div>
}
