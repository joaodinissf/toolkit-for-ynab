/** Toolkit storage key holding the report tab to activate when the reports page mounts. */
export const ACTIVE_REPORT_KEY = 'active-report';

/** Class of the sidebar nav item the toolkit injects for its reports page. */
export const TOOLKIT_REPORTS_NAVLINK_CLASS = 'tk-react-reports-link';

/** Report picker on the toolkit reports page: the trigger shows the active report... */
export const REPORT_SELECTOR_TRIGGER_CLASS = 'tk-report-selector__trigger';
/** ...and each menu item selects one. Both carry `data-report-key`. */
export const REPORT_SELECTOR_ITEM_CLASS = 'tk-report-selector__item';

export const ReportKeys = {
  NetWorth: 'net-worth',
  InflowOutflow: 'inflow-outflow',
  SpendingByCategory: 'spending-by-category',
  SpendingByPayee: 'spending-by-payee',
  IncomeVsExpense: 'income-vs-expense',
  IncomeBreakdown: 'income-breakdown',
  BalanceOverTime: 'balance-over-time',
  OutflowOverTime: 'outflow-over-time',
  Forecast: 'forecast',
} as const;

export const ReportNames = {
  NetWorth: 'Net Worth',
  InflowOutflow: 'Inflow/Outflow',
  SpendingByCategory: 'Spending By Category',
  SpendingByPayee: 'Spending By Payee',
  IncomeVsExpense: 'Income vs. Expense',
  IncomeBreakdown: 'Income Breakdown',
  BalanceOverTime: 'Balance Over Time',
  OutflowOverTime: 'Outflow Over Time',
  Forecast: 'Forecast',
} as const;

export const REPORT_TYPES = [
  {
    key: ReportKeys.NetWorth,
    name: ReportNames.NetWorth,
  },
  {
    key: ReportKeys.InflowOutflow,
    name: ReportNames.InflowOutflow,
  },
  {
    key: ReportKeys.SpendingByCategory,
    name: ReportNames.SpendingByCategory,
  },
  {
    key: ReportKeys.SpendingByPayee,
    name: ReportNames.SpendingByPayee,
  },
  {
    key: ReportKeys.IncomeVsExpense,
    name: ReportNames.IncomeVsExpense,
  },
  {
    key: ReportKeys.IncomeBreakdown,
    name: ReportNames.IncomeBreakdown,
  },
  {
    key: ReportKeys.BalanceOverTime,
    name: ReportNames.BalanceOverTime,
  },
  {
    key: ReportKeys.OutflowOverTime,
    name: ReportNames.OutflowOverTime,
  },
  {
    key: ReportKeys.Forecast,
    name: ReportNames.Forecast,
  },
];
