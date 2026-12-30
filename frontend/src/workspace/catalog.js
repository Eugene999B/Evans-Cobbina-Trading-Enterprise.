export const groups = [
  ['Command centre', ['workspace']],
  ['Counter & customers', ['new-sale','sales-history','returns','debts','customer-statement']],
  ['Inventory & logistics', ['products','purchases','low-stock','stock-transfers','stock-count']],
  ['Finance & controls', ['expenses','daily-closing','reports','audit-accounting']],
  ['People & governance', ['users-settings','sms','user-permissions','activity-log','backup','account-security']]
];
export const catalog = {
  workspace: ['Operations overview','grid','Your branch at a glance.',['new-sale','products','daily-closing']],
  'new-sale': ['Sales counter','cart','Build a basket, identify the customer and settle payment.',['products','sales-history','returns']],
  'sales-history': ['Transaction register','receipt','Review completed sales, receipts and transaction records.',['new-sale','returns','customer-statement']],
  returns: ['Returns desk','return','Review original transactions and process eligible returns.',['sales-history','products']],
  debts: ['Customer accounts','wallet','Track outstanding balances, customer records and repayments.',['customer-statement','sales-history']],
  'customer-statement': ['Statement centre','file','Review customer account movements and issue statements.',['debts','sales-history']],
  products: ['Stock catalogue','box','Find parts, manage product records and monitor stock levels.',['new-sale','low-stock','purchases']],
  purchases: ['Supplier & receiving','truck','Manage supplier records and record incoming stock.',['products','stock-transfers']],
  'low-stock': ['Replenishment watch','alert','Identify items requiring attention before stock runs out.',['products','purchases','stock-transfers']],
  'stock-transfers': ['Branch movement','swap','Coordinate stock movements and their approvals.',['products','stock-count']],
  'stock-count': ['Stock verification','check','Reconcile physical counts against recorded inventory.',['products','stock-transfers']],
  expenses: ['Expense desk','wallet','Capture business costs and review expense records.',['daily-closing','reports']],
  'daily-closing': ['Day-end reconciliation','check','Review cash and settlement records before closing the day.',['sales-history','expenses','audit-accounting']],
  reports: ['Performance studio','chart','Analyse branch activity and export reporting records.',['audit-accounting','daily-closing']],
  'audit-accounting': ['Financial control','shield','Review accounting records, periods and sign-off controls.',['reports','activity-log']],
  'users-settings': ['Team administration','users','Maintain employee accounts and access settings.',['user-permissions','activity-log']],
  sms: ['Communications desk','message','Send customer messages and monitor delivery history.',['debts','users-settings']],
  'user-permissions': ['Access governance','lock','Manage explicit permissions and resolve access conflicts.',['users-settings','activity-log']],
  'activity-log': ['Activity ledger','history','Investigate recorded staff actions and operational events.',['user-permissions','audit-accounting']],
  backup: ['Recovery vault','database','Manage protected backups and recovery operations.',['activity-log','account-security']],
  'account-security': ['My account security','lock','Manage your password and account protection.',['workspace']]
};
export const pageInfo = id => ({id,label:catalog[id][0],icon:catalog[id][1],description:catalog[id][2],related:catalog[id][3],group:groups.find(([,ids])=>ids.includes(id))?.[0]});
export function matchPages(pages, query) {
  const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return pages.filter(p=>terms.every(t=>[p.label,p.description,p.group,p.id].join(' ').toLowerCase().includes(t)));
}
export function rememberPage(previous,id,allowed,limit=6) {
  return [id,...previous.filter(v=>v!==id)].filter(v=>allowed.includes(v)).slice(0,limit);
}
