"use strict";
const fields={job_title:120,department:100,employment_start:"date",employment_type:40,appointment_date:"date",email:180,address:240,date_of_birth:"date",emergency_contact_name:120,emergency_contact_phone:40,notes:500,monthly_salary:"money",ssnit_employee_pct:"percent",ssnit_employer_pct:"percent",recurring_deduction:"money",deduction_label:120,payroll_enabled:"boolean"};
const columns=Object.keys(fields);
const types=["Permanent","Fixed term","Part time","Casual","Internship","Probation"];
function invalid(message){const e=new Error(message);e.statusCode=400;return e}
function parseProfile(input={}){
 if(!input||typeof input!=="object"||Array.isArray(input))throw invalid("Staff details must be an object.");
 const values=columns.map(k=>{const value=String(input[k]??"").trim();if(fields[k]==="boolean")return Number(value==="1"||value==="true");if(!value)return null;
 if(["money","percent"].includes(fields[k])){const n=Number(value);if(!/^\d+(?:\.\d{1,2})?$/.test(value)||!Number.isFinite(n)||n<0||n>(fields[k]==="percent"?100:1000000000))throw invalid("Enter a valid "+k.replace(/_/g," ")+" (up to two decimals).");return n.toFixed(2);}
 if(fields[k]==="date"){if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)throw invalid("Choose a valid "+k.replace(/_/g," ")+".");}
 else if(value.length>fields[k])throw invalid(k.replace(/_/g," ")+" is too long.");
 if(k==="employment_type"&&!types.includes(value))throw invalid("Choose a valid employment type.");
 if(k==="email"&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))throw invalid("Enter a valid email address.");
 return value;});
 const data=Object.fromEntries(columns.map((k,i)=>[k,values[i]]));
 if(data.payroll_enabled&&(!(Number(data.monthly_salary)>0)||data.ssnit_employee_pct===null||data.ssnit_employer_pct===null))throw invalid("Enabled payroll requires a positive monthly salary and both pension percentages (enter 0 if not applicable).");
 if(Number(data.recurring_deduction)>0&&!data.deduction_label)throw invalid("Name the recurring deduction.");
 if(data.payroll_enabled&&Number(data.monthly_salary)*(1-Number(data.ssnit_employee_pct)/100)<Number(data.recurring_deduction))throw invalid("Recurring deductions and pension exceed base salary.");
 let photo;
 if(input.photo===null)photo=null;
 else if(input.photo!==undefined){const m=/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(input.photo);if(!m)throw invalid("Upload a JPEG staff photograph.");
 photo=Buffer.from(m[1],"base64");if(photo.length<4||photo.length>300000||photo[0]!==255||photo[1]!==216||photo[2]!==255||photo[photo.length-2]!==255||photo[photo.length-1]!==217)throw invalid("Choose a valid staff photo smaller than 300 KB.");}
 return {values,photo};
}
async function saveProfile(db,id,profile,actor){
 const newKeys=["monthly_salary","ssnit_employee_pct","ssnit_employer_pct","recurring_deduction","deduction_label","payroll_enabled"];
 const [oldRows]=await db.query("SELECT "+newKeys.join(",")+" FROM evans_staff_profiles WHERE user_id=?",[id]);const merged={...(oldRows[0]||{}),...profile};
 const {values,photo}=parseProfile(merged),keys=["user_id",...columns,"updated_by"],data=[id,...values,actor];
 if(photo!==undefined){keys.push("photo");data.push(photo);}
 await db.query("INSERT INTO evans_staff_profiles ("+keys.join(",")+") VALUES ("+keys.map(()=>"?").join(",")+") ON DUPLICATE KEY UPDATE "+keys.slice(1).map(k=>k+"=VALUES("+k+")").join(","),data);
}
module.exports={columns,fields,parseProfile,saveProfile};
