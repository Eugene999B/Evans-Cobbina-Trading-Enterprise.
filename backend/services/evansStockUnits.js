"use strict";
// Every stock movement remains an exact integer in the selected base unit.
// A cut of 1.25 metres is 125 centimetres; a carton of 12 is 12 pieces.
const UNITS=new Set(["piece","pair","bag","roll","cm","mm","m","g","kg","ml","l"]);
const PACKS=new Set(["box","carton","bundle","pack","crate"]);
function productUnits(data={}){
 const unit=String(data.stock_unit||"piece").toLowerCase();
 const pack=String(data.pack_label||"").toLowerCase();
 const size=Number(data.pack_size??1);
 if(!UNITS.has(unit)||!Number.isSafeInteger(size)||size<1||size>1000000||(!pack&&size!==1)||(pack&&!PACKS.has(pack))||(pack&&size<2))return null;
 return {stock_unit:unit,pack_label:pack||null,pack_size:size};
}
function sameUnits(a,b){const x=productUnits(a),y=productUnits(b);return !!x&&!!y&&x.stock_unit===y.stock_unit&&x.pack_size===y.pack_size&&x.pack_label===y.pack_label;}
function nameWithUnit(product){const unit=productUnits(product)?.stock_unit||"piece";return unit==="piece"?product.name:product.name+" ("+unit+")";}
module.exports={productUnits,sameUnits,nameWithUnit};
