"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),sharp=require("sharp");
const {prepareCatalogue,saveCatalogue,publicProduct,publicJoin,canPublish,ensureCatalogueSchema}=require("../services/evansCatalogue");
const admin={role:"admin"},manager={role:"manager"};
test("publication is opt-in and limited to administrators and managers",async()=>{
 assert.equal(await prepareCatalogue(undefined,{role:"staff"}),null);
 for(const role of ["staff","cashier","auditor","accountant"])await assert.rejects(prepareCatalogue({published:false,description:""},{role}),{statusCode:403});
 assert.equal(canPublish(admin),true);assert.equal(canPublish(manager),true);
 await assert.rejects(prepareCatalogue({published:"true",description:""},admin),{statusCode:400});
});
test("photo is validated, compressed, and metadata discarded",async()=>{
 const input=await sharp({create:{width:12,height:20,channels:3,background:"red"}}).png().withMetadata({orientation:1}).toBuffer();
 const output=await prepareCatalogue({published:true,description:"  Real part ",photo:"data:image/png;base64,"+input.toString("base64")},manager);
 assert.equal(output.description,"Real part");const meta=await sharp(output.photo).metadata();assert.equal(meta.format,"webp");assert.equal(meta.exif,undefined);
 for(const photo of ["data:image/svg+xml;base64,PHN2Zz4=","data:image/png;base64,AAAA","https://external.invalid/photo"])await assert.rejects(prepareCatalogue({published:true,description:"",photo},admin),{statusCode:400});
});
test("requires a photo for public visibility, preserves existing photo, and denies cross-branch mutation",async()=>{
 let calls=[],rows=[];
 const db={query:async(sql,args)=>{calls.push({sql,args});return [rows]}};
 await assert.rejects(saveCatalogue(db,{productId:1,branchId:2,userId:3,catalogue:{published:true,description:"",photo:undefined}}),{statusCode:400});
 rows=[{branch_id:1,has_photo:1}];
 await assert.rejects(saveCatalogue(db,{productId:1,branchId:2,userId:3,catalogue:{published:true,description:"",photo:undefined}}),{statusCode:403});
 rows=[{branch_id:2,has_photo:1}];
 await saveCatalogue(db,{productId:1,branchId:2,userId:3,catalogue:{published:true,description:"Part",photo:undefined}});
 assert.deepEqual(calls.at(-1).args,[1,2,true,"Part",null,3,false]);
 await assert.rejects(saveCatalogue(db,{productId:1,branchId:2,userId:3,catalogue:{published:true,description:"",photo:null}}),{statusCode:400});
});
test("public projection omits cost, hidden selling prices, exact stock and other internal fields",()=>{
 const row={id:23,name:"Part",category:"Filters",size:"Large",branch_name:"Takyikrom",branch_code:"TAKYIKROM",available:1,selling_price:"19.00",cost_price:10,quantity:22,barcode:"secret",supplier_id:9,show_prices:0};
 let visible=publicProduct(row);for(const key of ["price","cost_price","selling_price","quantity","barcode","supplier_id"])assert.equal(Object.hasOwn(visible,key),false,key);
 assert.equal(visible.image,"/api/catalogue/photo/23");assert.equal(publicProduct({...row,show_prices:1}).price,19);
 for(const rule of ["p.branch_id=c.branch_id","p.is_active=1","b.is_active=1","c.published=1","c.photo IS NOT NULL","COALESCE(s.enabled,1)=1"])assert.ok(publicJoin.includes(rule));
});
test("schema is additive and branch-scoped; old commerce boundary stays closed",async()=>{
 const calls=[];await ensureCatalogueSchema({query:async s=>calls.push(s)});assert.equal(calls.length,2);assert.ok(calls.every(s=>/^CREATE TABLE IF NOT EXISTS/.test(s)));
 assert.ok(calls[0].includes("show_prices BOOLEAN NOT NULL DEFAULT FALSE"));assert.ok(calls[1].includes("published BOOLEAN NOT NULL DEFAULT FALSE"));
 const {allowed}=require("../middleware/evansTradeBoundary");assert.equal(allowed("/catalogue"),true);assert.equal(allowed("/settings/catalogue/settings"),true);assert.equal(allowed("/public-commerce"),false);
});
