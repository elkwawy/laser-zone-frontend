// أرقام التقارير ولوحة التحكم من الباك إند الحقيقي (NestJS).
// الحسابات كلها على السيرفر؛ هنا أنواع الردود وبناء كشوفات CSV بس.

import { api } from '../lib/api';
import { fmtDate, todayISO } from '../lib/format';

/* ============================================================
   الفترات الزمنية
   ============================================================ */

export type ReportPeriod = 'week' | 'month' | 'all';

export const periodLabels: Record<ReportPeriod, string> = {
  week: 'هذا الأسبوع',
  month: 'هذا الشهر',
  all: 'الكل',
};

export interface PeriodRange {
  from: string | null; // ISO — null يعني من غير حد أدنى
  to: string; // ISO
  label: string;
}

const isoOf = (d: Date) => {
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** نفس تعريف السيرفر: الأسبوع = آخر 7 أيام شامل النهاردة، والشهر = الشهر الحالي */
export function periodRange(period: ReportPeriod, today = todayISO()): PeriodRange {
  const [y, m, d] = today.split('-').map(Number);
  if (period === 'week') {
    return { from: isoOf(new Date(y, m - 1, d - 6)), to: today, label: 'آخر 7 أيام' };
  }
  if (period === 'month') {
    return { from: isoOf(new Date(y, m - 1, 1)), to: today, label: 'الشهر الحالي' };
  }
  return { from: null, to: today, label: 'كل البيانات المسجلة' };
}

export const inRange = (date: string | null | undefined, range: PeriodRange): boolean =>
  !!date && date <= range.to && (range.from === null || date >= range.from);

/* ============================================================
   أشكال ردود الباك إند
   ============================================================ */

export interface ReportSummary {
  period: ReportPeriod;
  rangeLabel: string;
  from: string | null;
  to: string;
  /** المحصل من العملاء حسب تاريخ الطلبية (مفيش تاريخ تحصيل منفصل) */
  collected: number;
  /** المصروفات المدفوعة: خامات + مصروفات تانية حسب تاريخ المصروف */
  expensesPaid: number;
  scrapRevenue: number;
  /** صافي تقريبي = محصل + إيرادات خردة − مصروفات */
  netApprox: number;
  /** متبقي عند العملاء — دايمًا على كل الطلبيات مش الفترة بس */
  clientRemaining: number;
  /** متبقي للموردين (آجل) — دايمًا على كل الفواتير */
  supplierRemaining: number;
  laserMinutes: number;
  laserSessions: number;
  /** أجور العمالة الشهرية للعمال الحاليين (الأسبوعي × 4) */
  monthlyWages: number;
  activeWorkers: number;
}

export interface MonthSeries {
  month: string; // اسم الشهر بالعربي
  year: number;
  monthIndex: number; // 0-11
  isCurrent: boolean;
  /** السيرفر بيبعت أرقام حقيقية بس، فدي دايمًا false والشهور الفاضية أصفار */
  demo: boolean;
  hasRecords: boolean;
  collected: number;
  materials: number;
  expenses: number;
  scrapRevenue: number;
  profit: number; // محصل + خردة − مصروفات
}

export interface PartnerSplit {
  id: string;
  name: string;
  percent: number;
  amount: number; // نصيبه من المبلغ المقترح
}

export interface Distributable {
  collectedAll: number;
  expensesAll: number;
  alreadyDistributed: number;
  /** الاقتراح = المحصل كله − المصروفات كلها − اللي اتوزع قبل كده، ومش أقل من صفر */
  suggested: number;
  partners: PartnerSplit[];
}

export interface ShortageItem {
  item: string;
  remaining: string;
  level: 'critical' | 'low';
  /** المتبقي كنسبة من حد الأمان (الحد الأدنى × 1.5) لعرض الشريط */
  percent: number;
}

/** طلبية مستحقة النهاردة زي ما بتيجي من /dashboard/summary */
export interface DueOrder {
  id: string;
  clientName: string;
  details: string;
  finalTotal: number;
  paid: number;
  remaining: number;
  dueDate: string | null;
}

export const orderRemaining = (o: { finalTotal: number; paid: number }) =>
  Math.max(0, o.finalTotal - o.paid);

export interface MachineStatus {
  id: string;
  name: string;
  /** حالة الماكينة دلوقتي: running / paused / null يعني واقفة */
  status: string | null;
  currentOrderId: string | null;
}

/** رد /dashboard/summary للشريك والمحاسب (المحاسب من غير machines) */
export interface DashboardData {
  role: 'partner' | 'accountant';
  date: string;
  month: ReportSummary;
  netChangePercent: number | null;
  expenseBreakdown: { materials: number; wages: number; billsAndMaintenance: number };
  expensePercents: { materials: number; wages: number; billsAndMaintenance: number };
  dueTodayOrders: DueOrder[];
  laserTodayMinutes: number;
  laserTodaySessions: number;
  machines?: MachineStatus[];
  distribution: Distributable;
  shortages: ShortageItem[];
  series: MonthSeries[];
  monthLabel: string; // زي: ديسمبر 2026
}

/** رد /dashboard/summary للفني — ليزر ونواقص بس، من غير أي فلوس */
export interface TechnicianDashboard {
  role: 'technician';
  date: string;
  laserTodayMinutes: number;
  laserTodaySessions: number;
  machines: MachineStatus[];
  shortages: ShortageItem[];
}

export interface ReportData {
  summary: ReportSummary;
  series: MonthSeries[];
  distributable: Distributable;
  shortages: ShortageItem[];
}

export const fetchDashboard = () =>
  api.get<DashboardData | TechnicianDashboard>('/dashboard/summary');

export const fetchReport = (period: ReportPeriod) =>
  api.get<ReportData>(`/reports/summary?period=${period}`);

/* ============================================================
   كشوفات CSV — بتتبنى من قوائم الـ API وقت الضغط على التنزيل
   ============================================================ */

type CsvRows = (string | number)[][];

export interface ApiOrder {
  id: string;
  clientName: string;
  details: string;
  orderDate: string;
  computedTotal: number;
  discountAmount: number;
  finalTotal: number;
  paid: number;
  remaining: number;
  dueDate: string | null;
}

/** كشف حساب العملاء — كل الطلبيات بالمتبقي وموعد دفعه */
export function customersCsvRows(orders: ApiOrder[]): CsvRows {
  return [
    ['العميل', 'تفاصيل الطلبية', 'تاريخ الطلبية', 'السعر المحسوب (ج.م)', 'الخصم (ج.م)', 'السعر النهائي (ج.م)', 'المدفوع (ج.م)', 'المتبقي (ج.م)', 'موعد دفع المتبقي'],
    ...orders.map((o) => [
      o.clientName,
      o.details,
      fmtDate(o.orderDate),
      o.computedTotal,
      o.discountAmount,
      o.finalTotal,
      o.paid,
      o.remaining,
      fmtDate(o.dueDate),
    ]),
    ['الإجمالي', '', '', '', '', orders.reduce((s, o) => s + o.finalTotal, 0),
      orders.reduce((s, o) => s + o.paid, 0),
      orders.reduce((s, o) => s + o.remaining, 0), ''],
  ];
}

export interface ApiExpenses {
  rawMaterials: {
    id: string;
    material: string;
    thickness: number;
    weightKg: number;
    sheets: number;
    total: number;
    date: string;
  }[];
  otherExpenses: {
    id: string;
    name: string;
    category: string;
    type: string;
    amount: number;
    date: string;
  }[];
}

/** كشف المصروفات — حسب الفترة المختارة في صفحة التقارير */
export function expensesCsvRows(expenses: ApiExpenses, period: ReportPeriod): CsvRows {
  const range = periodRange(period);
  const raw = expenses.rawMaterials.filter((e) => inRange(e.date, range));
  const other = expenses.otherExpenses.filter((e) => inRange(e.date, range));
  const total =
    raw.reduce((s, e) => s + e.total, 0) + other.reduce((s, e) => s + e.amount, 0);
  return [
    [`كشف المصروفات — ${periodLabels[period]} (${range.label})`],
    ['البند', 'التصنيف', 'النوع', 'المبلغ (ج.م)', 'التاريخ'],
    ...raw.map((e) => [
      `${e.material} ${e.thickness} مم - ${e.weightKg} كجم (${e.sheets} لوح)`,
      'خامات المصنع (ألواح)',
      'عادية',
      e.total,
      fmtDate(e.date),
    ]),
    ...other.map((e) => [e.name, e.category, e.type, e.amount, fmtDate(e.date)]),
    ['الإجمالي', '', '', total, ''],
  ];
}

export interface ApiSupplierInvoice {
  id: string;
  supplierName: string;
  invoiceDate: string;
  material: string;
  total: number;
  paid: number;
  remaining: number;
  dueDate: string | null;
  status: 'paid' | 'due-today' | 'overdue' | 'pending';
}

/** كشف الموردين والآجل — كل الفواتير بالمتبقي وحالتها */
export function suppliersCsvRows(invoices: ApiSupplierInvoice[]): CsvRows {
  const statusLabels = {
    paid: 'مدفوعة بالكامل',
    'due-today': 'مستحقة اليوم',
    overdue: 'متأخرة',
    pending: 'آجل لسه ما استحقش',
  } as const;
  return [
    ['المورد', 'تاريخ الفاتورة', 'الخامة / التوريد', 'إجمالي الفاتورة (ج.م)', 'المدفوع (ج.م)', 'المتبقي الآجل (ج.م)', 'تاريخ الاستحقاق', 'الحالة'],
    ...invoices.map((inv) => [
      inv.supplierName,
      fmtDate(inv.invoiceDate),
      inv.material,
      inv.total,
      inv.paid,
      inv.remaining,
      fmtDate(inv.dueDate),
      statusLabels[inv.status],
    ]),
    ['الإجمالي', '', '', invoices.reduce((s, i) => s + i.total, 0),
      invoices.reduce((s, i) => s + i.paid, 0),
      invoices.reduce((s, i) => s + i.remaining, 0), '', ''],
  ];
}

export interface ApiLabor {
  workers: {
    id: string;
    name: string;
    job: string;
    startDate: string;
    weeklyWage: number;
    monthlyWage: number;
    currentRating: number;
    archived: boolean;
  }[];
  distributions: {
    id: string;
    date: string;
    partnerName: string;
    amount: number;
    totalAmount: number;
    status: 'pending' | 'confirmed';
    confirmedBy: string | null;
  }[];
}

/** كشف العمالة والشركاء — العمال بأجورهم والشركاء بنسبهم ونصيبهم المقترح */
export function laborCsvRows(labor: ApiLabor, dist: Distributable): CsvRows {
  return [
    ['العمالة'],
    ['الاسم', 'الوظيفة / التصنيف', 'الحالة', 'تاريخ بدء العمل', 'الأجر الأسبوعي (ج.م)', 'الأجر الشهري (ج.م)', 'التقييم (من 5)'],
    ...labor.workers.map((w) => [
      w.name,
      w.job,
      w.archived ? 'سابق (في الأرشيف)' : 'حالي',
      fmtDate(w.startDate),
      w.weeklyWage,
      w.monthlyWage,
      w.currentRating > 0 ? w.currentRating : 'لسه ما اتقيّمش',
    ]),
    [],
    ['الشركاء وتوزيع الأرباح'],
    ['المبلغ المقترح للتوزيع (ج.م)', dist.suggested],
    ['الشريك', 'النسبة %', 'النصيب المقترح (ج.م)'],
    ...dist.partners.map((p) => [p.name, p.percent, p.amount]),
    [],
    ['سجل التوزيعات اللي اتصرفت'],
    ['التاريخ', 'الشريك', 'المبلغ اللي قبضه (ج.م)', 'إجمالي التوزيعة (ج.م)', 'أكّد الصرف'],
    ...labor.distributions.map((d) => [
      fmtDate(d.date),
      d.partnerName,
      d.amount,
      d.totalAmount,
      d.confirmedBy ?? (d.status === 'pending' ? 'لسه ما اتأكدش الصرف' : ''),
    ]),
  ];
}

/** ملخص التقرير — نفس أرقام الكروت حسب الفترة المختارة */
export function summaryCsvRows(summary: ReportSummary): CsvRows {
  return [
    [`ملخص تقرير مصنع ليزر زوم — ${periodLabels[summary.period]} (${summary.rangeLabel})`],
    ['تاريخ التقرير', fmtDate(todayISO())],
    ['البند', 'القيمة', 'توضيح'],
    ['المحصل من العملاء (ج.م)', summary.collected, 'حسب تاريخ الطلبية'],
    ['إيرادات بيع الخردة (ج.م)', summary.scrapRevenue, 'من مبيعات الخردة المسجلة'],
    ['المصروفات المدفوعة (ج.م)', summary.expensesPaid, 'خامات ومصروفات تانية'],
    ['الصافي التقريبي (ج.م)', summary.netApprox, 'محصل + خردة − مصروفات'],
    ['متبقي عند العملاء (ج.م)', summary.clientRemaining, 'على كل الطلبيات'],
    ['متبقي للموردين - آجل (ج.م)', summary.supplierRemaining, 'على كل الفواتير'],
    ['دقايق تشغيل الماكينة', Math.round(summary.laserMinutes), `${summary.laserSessions} جلسة شغل`],
    ['أجور العمالة الشهرية (ج.م)', summary.monthlyWages, `${summary.activeWorkers} عامل حالي`],
  ];
}
