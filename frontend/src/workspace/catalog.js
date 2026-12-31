export const groups = [
  ['Overview', ['workspace']],
  ['Sales & customers', ['new-sale','sales-history','returns','debts','customer-statement']],
  ['Inventory', ['products','purchases','low-stock','stock-transfers','stock-count','stock-planning']],
  ['Finance', ['expenses','daily-closing','reports','audit-accounting','bank-deposits','momo-accounts','advanced-accounting-intelligence','business-reports','branch-comparison','payroll']],
  ['Administration', ['workers','users-settings','sms','sms-notifications','catalogue-settings','user-permissions','activity-log','backup','account-security']]
];
export const catalog = {
  workspace: ['Dashboard','grid','Your branch at a glance.',['new-sale','products','daily-closing']],
  'new-sale': ['New Sale','cart','Build a basket, identify the customer and settle payment.',['products','sales-history','returns']],
  'sales-history': ['Sales History','receipt','Review completed sales, receipts and transaction records.',['new-sale','returns','customer-statement']],
  returns: ['Returns','return','Review original transactions and process eligible returns.',['sales-history','products']],
  debts: ['Customer Debts','wallet','Track outstanding balances, customer records and repayments.',['customer-statement','sales-history']],
  'customer-statement': ['Customer Statements','file','Review customer account movements and issue statements.',['debts','sales-history']],
  products: ['Products','box','Find parts, manage product records and monitor stock levels.',['new-sale','low-stock','purchases']],
  purchases: ['Purchases','truck','Manage supplier records and record incoming stock.',['products','stock-transfers']],
  'low-stock': ['Low Stock','alert','Identify items requiring attention before stock runs out.',['products','purchases','stock-transfers']],
  'stock-transfers': ['Stock Transfers','swap','Coordinate stock movements and their approvals.',['products','stock-count']],
  'stock-count': ['Stock Count','check','Reconcile physical counts against recorded inventory.',['products','stock-transfers']],
  'stock-planning': ['Stock Readiness','chart','Plan replenishment and review units and packaging.',['products','purchases','low-stock']],
  'bank-deposits': ['Bank Registers','wallet','Register and reconcile bank transactions.',['momo-accounts','daily-closing']],
  'momo-accounts': ['MoMo Registers','wallet','Track mobile money balances and evidence.',['bank-deposits','daily-closing']],
  'advanced-accounting-intelligence': ['Accounting Intelligence','chart','Review financial signals and accounting exceptions.',['business-reports','payroll','audit-accounting']],
  'branch-comparison': ['Branch Comparison','chart','Compare sales, profit, stock, debt and return activity across both Evans branches.',['business-reports','reports']],
  'business-reports': ['Business Report','chart','Review source activity separately from posted financial records.',['advanced-accounting-intelligence','reports']],
  payroll: ['Payroll','wallet','Prepare monthly wages, issue payslips and confirm settlement.',['workers','advanced-accounting-intelligence']],
  workers: ['Staff Profiles','users','Manage staff details and issue verified staff documents.',['users-settings','user-permissions']],
  expenses: ['Expenses','wallet','Capture business costs and review expense records.',['daily-closing','reports']],
  'daily-closing': ['Daily Closing','check','Review cash and settlement records before closing the day.',['sales-history','expenses','audit-accounting']],
  reports: ['Reports','chart','Analyse branch activity and export reporting records.',['audit-accounting','daily-closing']],
  'audit-accounting': ['Audit & Accounting','shield','Review accounting records, periods and sign-off controls.',['reports','activity-log']],
  'users-settings': ['Users & Settings','users','Maintain employee accounts and access settings.',['user-permissions','activity-log']],
  'catalogue-settings': ['Product Showcase','box','Control public product visibility and selling prices.',['products','users-settings']],
  'sms-notifications': ['SMS Notifications','message','Manage automated staff alerts, recipients, and delivery history.',['users-settings','sms']],
  sms: ['SMS Centre','message','Send customer messages and monitor delivery history.',['debts','users-settings']],
  'user-permissions': ['User Permissions','lock','Manage explicit permissions and resolve access conflicts.',['users-settings','activity-log']],
  'activity-log': ['Activity Log','history','Investigate recorded staff actions and operational events.',['user-permissions','audit-accounting']],
  backup: ['Backup & Restore','database','Manage protected backups and recovery operations.',['activity-log','account-security']],
  'account-security': ['Account Security','lock','Manage your password and account protection.',['workspace']]
};
export const pageInfo = id => ({id,label:catalog[id][0],icon:catalog[id][1],description:catalog[id][2],related:catalog[id][3],group:groups.find(([,ids])=>ids.includes(id))?.[0]});
export function matchPages(pages, query) {
  const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return pages.filter(p=>terms.every(t=>[p.label,p.description,p.group,p.id].join(' ').toLowerCase().includes(t)));
}
export function rememberPage(previous,id,allowed,limit=6) {
  return [id,...previous.filter(v=>v!==id)].filter(v=>allowed.includes(v)).slice(0,limit);
}
