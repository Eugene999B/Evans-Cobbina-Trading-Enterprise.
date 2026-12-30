"use strict";
function plan(p,days,horizon){
 const stock=Number(p.quantity||0),minimum=Number(p.low_stock_threshold||0),sold=Number(p.sold||0),daily=sold/days,coverage=daily>0?Math.floor(Math.max(stock,0)/daily*10)/10:null,target=Math.max(minimum,daily*horizon),needed=Math.max(0,target-stock),pack=Number(p.pack_size||1),order=needed<=0?0:pack>1?Math.ceil(needed/pack)*pack:Math.ceil(needed);
 const status=stock<=0?"out":stock<=minimum&&minimum>0?"minimum":coverage!==null&&coverage<horizon?"shortage":!sold&&minimum<=0?"unconfigured":"ready";
 return {...p,stock,minimum,sold,daily:Number(daily.toFixed(3)),coverage,target:Math.ceil(target),order:Number(order.toFixed(3)),packs:pack>1?Math.ceil(order/pack):null,status};
}
module.exports={plan};
