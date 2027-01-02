interface ScheduledItem {
  portfolioIcon?: string;
  name: string;
  dateAdded: number;
  frequency: string;
  explicitStartDate?: number | null;
  startDate?: number;
}
interface IncomeMonth {
  month: string;
  estimates: { key: string; name: string; pence: number }[];
  payments: { key: string; date: string; kind: "Interest" | "Dividend"; pence: number }[];
}
interface Asset extends ScheduledItem {
  assetKey?: string;
  payoutAtMaturity?: string | null;
  guarantee?: { rate: number; until: string | null; cash?: boolean; scheduled?: boolean; balanceTo?: string; depositTo?: string } | null;
  valuationDate?: string | null;
  dataSource?: "manual" | "imported" | "unknown";
  value: number;
  originalDeposit: number;
  monthlyDeposit?: number;
  depositLimit?: number | null;
  cashAtMaturity?: boolean;
  depositDay?: number;
  return?: number;
  lowGrowth?: number;
  highGrowth?: number;
  annualFeeRate?: number;
  annualFeeCap?: number;
  includeInPassive?: boolean;
  excludeNetCashflow?: boolean;
  taxTreatment?: string;
}
interface CashFlow extends ScheduledItem { amount: number; monthlyAmount?: number }
interface Liability extends ScheduledItem {
  rateEnd?: string | null;
  value: number;
  interest: number;
  originalPayment: number;
  monthlyPayment?: number;
}
interface ScenarioEvent { name: string; amount: number; date: number; assetId?: number; isPercent: boolean }
interface ForecastPoint { date: string; value: number; growth?: number }
interface Snapshot {
  name: string;
  date: string;
  value: number;
  netWorth?: number;
  assets: Pick<Asset, "assetKey" | "name" | "value" | "portfolioIcon">[];
  liabilities?: Pick<Liability, "name" | "value" | "portfolioIcon">[];
  forecast?: ForecastPoint[];
  lowForecast?: ForecastPoint[];
  highForecast?: ForecastPoint[];
  expectedForecast?: ForecastPoint[];
  goalAchievementDates?: Record<string, string | null>;
}
interface Fee { annualFeeCap: number; annualFeeRate: number; annualFeeEffectiveRate: number }
interface Projection {
  opening: number;
  annualReturn: number;
  fee?: Fee;
  fixed?: { end: number; rate: number; fee?: Fee };
  start: number;
  times: number[];
  deposits: number[];
  events: ScenarioEvent[];
  cashFrom?: number;
  transferAtMaturity?: (balance: number) => void;
}
interface ChartSeries {
  label: string;
  data: {x: Date; y: number}[];
  borderColor: string;
  pointRadius: number;
  hidden?: boolean;
  borderDash?: number[];
  borderWidth?: number;
  fill: boolean | number;
}
interface Profile {
  isDemo?: boolean;
  incomeMonths?: IncomeMonth[];
  id: number | string;
  name: string;
  assets: Asset[];
  incomes: CashFlow[];
  expenses: CashFlow[];
  liabilities: Liability[];
  snapshots: Snapshot[];
  simEvents: ScenarioEvent[];
  goalValue: number;
  goalTargetDate: number | null;
  inflationRate?: number;
  // Legacy fields accepted during profile migration.
  currencyCode?: string;
  currency?: string;
  passiveIncomeSelection?: number[];
  fireExpenses: number;
  fireExpensesFrequency: string;
  fireWithdrawalRate: number;
  fireProjectionYears: number;
  fireForecastCosts: number;
  fireForecastFrequency: string;
  fireForecastInflation: number;
  fireForecastRetireDate: number | null;
  taxSettings: object;
  themeChoice: string;
  cardIconColour?: string;
  darkMode: boolean;
  passiveIncomeAssetSelection: number[] | null;
  firstTimeContentHidden: boolean;
  mobileNavSticky: boolean;
  scenarioEventsEnabled: boolean;
}
