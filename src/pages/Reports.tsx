import { useCallback, useEffect, useState } from 'react';
import {
  CreditCard,
  Download,
  HandCoins,
  Printer,
  Receipt,
  Recycle,
  Timer,
  TrendingUp,
  Truck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import Card from '../components/Card';
import KpiCard from '../components/KpiCard';
import PageHeader from '../components/PageHeader';
import { useToast } from '../components/Toast';
import { api, ApiError } from '../lib/api';
import { downloadCsv, fmtDate, fmtMoney, fmtNum, todayISO } from '../lib/format';
import {
  customersCsvRows,
  expensesCsvRows,
  fetchReport,
  laborCsvRows,
  periodLabels,
  summaryCsvRows,
  suppliersCsvRows,
  type ApiExpenses,
  type ApiLabor,
  type ApiOrder,
  type ApiSupplierInvoice,
  type ReportData,
  type ReportPeriod,
} from '../data/reports';

const periodOptions: { value: ReportPeriod; label: string; hint: string }[] = [
  { value: 'week', label: 'هذا الأسبوع', hint: 'آخر 7 أيام' },
  { value: 'month', label: 'هذا الشهر', hint: 'من أول الشهر' },
  { value: 'all', label: 'الكل', hint: 'كل البيانات المسجلة' },
];

export default function Reports() {
  const [period, setPeriod] = useState<ReportPeriod>('month');
  const { showToast, toastNode } = useToast();
  const [report, setReport] = useState<ReportData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);

  // أرقام التقرير من السيرفر، وبتتحدّث كل ما الفترة تتغير
  const load = useCallback(async (p: ReportPeriod) => {
    setLoadError(null);
    try {
      setReport(await fetchReport(p));
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : 'حصلت مشكلة، جرّب تاني على مهلك.');
    }
  }, []);

  useEffect(() => {
    void load(period);
  }, [load, period]);

  if (loadError || !report) {
    return (
      <div className="page-enter space-y-5">
        <PageHeader
          title="التقارير والإحصائيات"
          description="ملخص المصنع بالأرقام الحقيقية المسجلة: المحصل والمصروفات والصافي والمستحقات."
        />
        <Card className="p-8 text-center">
          {loadError ? (
            <>
              <p className="text-lg font-black text-red-700 dark:text-red-400">{loadError}</p>
              <button
                type="button"
                onClick={() => void load(period)}
                className="mt-4 min-h-12 rounded-xl bg-blue-600 px-6 py-2.5 text-base font-black text-white transition hover:bg-blue-700"
              >
                جرّب تاني
              </button>
            </>
          ) : (
            <p className="text-lg font-black text-slate-700 dark:text-slate-200">بنحمّل...</p>
          )}
        </Card>
        {toastNode}
      </div>
    );
  }

  const { summary, series, distributable: distribution } = report;
  const hasEmptyMonths = series.some((m) => !m.hasRecords && !m.isCurrent);
  const chartMax = Math.max(1, ...series.flatMap((m) => [m.collected, m.expenses]));

  /** تنزيل كشف: البيانات بتتجاب من السيرفر وقت الضغط عشان تبقى أحدث حاجة */
  const runExport = async (label: string, build: () => Promise<void>) => {
    if (exporting) return;
    setExporting(label);
    try {
      await build();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'حصلت مشكلة، جرّب تاني على مهلك.');
    } finally {
      setExporting(null);
    }
  };

  const cards: {
    title: string;
    value: string;
    unit?: string;
    subtitle: string;
    icon: LucideIcon;
    iconClass: string;
  }[] = [
    {
      title: 'المحصل من العملاء',
      value: fmtNum(summary.collected),
      unit: 'ج.م',
      subtitle: 'الفلوس اللي دخلت من العملاء، حسب تاريخ الطلبية',
      icon: HandCoins,
      iconClass: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400',
    },
    {
      title: 'المصروفات المدفوعة',
      value: fmtNum(summary.expensesPaid),
      unit: 'ج.م',
      subtitle: 'خامات ومصروفات تانية اتدفعت في الفترة دي',
      icon: Receipt,
      iconClass: 'bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400',
    },
    {
      title: 'الصافي التقريبي',
      value: fmtNum(summary.netApprox),
      unit: 'ج.م',
      subtitle:
        summary.netApprox >= 0
          ? 'المحصل + إيرادات الخردة − المصروفات'
          : 'المصروفات أكبر من المحصل في الفترة دي',
      icon: TrendingUp,
      iconClass:
        summary.netApprox >= 0
          ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400'
          : 'bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400',
    },
    {
      title: 'متبقي عند العملاء',
      value: fmtNum(summary.clientRemaining),
      unit: 'ج.م',
      subtitle: 'فلوس لسه ما اتحصلتش، على كل الطلبيات',
      icon: CreditCard,
      iconClass: 'bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400',
    },
    {
      title: 'متبقي للموردين (آجل)',
      value: fmtNum(summary.supplierRemaining),
      unit: 'ج.م',
      subtitle: 'ديون علينا للموردين، على كل الفواتير',
      icon: Truck,
      iconClass: 'bg-orange-100 text-orange-600 dark:bg-orange-950 dark:text-orange-400',
    },
    {
      title: 'إيرادات بيع الخردة',
      value: fmtNum(summary.scrapRevenue),
      unit: 'ج.م',
      subtitle: 'من بيع الخردة وبقايا الألواح في الفترة دي',
      icon: Recycle,
      iconClass: 'bg-purple-100 text-purple-600 dark:bg-purple-950 dark:text-purple-400',
    },
    {
      title: 'دقايق تشغيل الماكينة',
      value: fmtNum(Math.round(summary.laserMinutes)),
      unit: 'دقيقة',
      subtitle: `${fmtNum(summary.laserSessions)} جلسة شغل مسجلة في الفترة دي`,
      icon: Timer,
      iconClass: 'bg-blue-100 text-blue-600 dark:bg-blue-950 dark:text-blue-400',
    },
    {
      title: 'أجور العمالة الشهرية',
      value: fmtNum(summary.monthlyWages),
      unit: 'ج.م',
      subtitle: `أجور ${fmtNum(summary.activeWorkers)} عامل حالي في الشهر`,
      icon: Users,
      iconClass: 'bg-teal-100 text-teal-600 dark:bg-teal-950 dark:text-teal-400',
    },
  ];

  const exports: { label: string; hint: string; run: () => void }[] = [
    {
      label: 'كشف حساب العملاء',
      hint: 'كل الطلبيات والمدفوع والمتبقي',
      run: () =>
        void runExport('كشف حساب العملاء', async () => {
          const orders = await api.get<ApiOrder[]>('/orders');
          downloadCsv('كشف-حساب-العملاء-ليزر-زوم.csv', customersCsvRows(orders));
          showToast('نزل كشف حساب العملاء، افتحه في إكسل');
        }),
    },
    {
      label: 'كشف المصروفات',
      hint: `مصروفات ${periodLabels[period]}`,
      run: () =>
        void runExport('كشف المصروفات', async () => {
          const expenses = await api.get<ApiExpenses>('/expenses');
          downloadCsv('كشف-المصروفات-ليزر-زوم.csv', expensesCsvRows(expenses, period));
          showToast('نزل كشف المصروفات، افتحه في إكسل');
        }),
    },
    {
      label: 'كشف الموردين والآجل',
      hint: 'كل الفواتير والمتبقي للموردين',
      run: () =>
        void runExport('كشف الموردين والآجل', async () => {
          const suppliers = await api.get<{ invoices: ApiSupplierInvoice[] }>('/suppliers');
          downloadCsv(
            'كشف-الموردين-والآجل-ليزر-زوم.csv',
            suppliersCsvRows(suppliers.invoices),
          );
          showToast('نزل كشف الموردين والآجل، افتحه في إكسل');
        }),
    },
    {
      label: 'كشف العمالة والشركاء',
      hint: 'الأجور ونسب الشركاء والتوزيعات',
      run: () =>
        void runExport('كشف العمالة والشركاء', async () => {
          const labor = await api.get<ApiLabor>('/labor');
          downloadCsv(
            'كشف-العمالة-والشركاء-ليزر-زوم.csv',
            laborCsvRows(labor, distribution),
          );
          showToast('نزل كشف العمالة والشركاء، افتحه في إكسل');
        }),
    },
    {
      label: 'ملخص التقرير',
      hint: `أرقام الكروت — ${periodLabels[period]}`,
      run: () => {
        downloadCsv('ملخص-التقرير-ليزر-زوم.csv', summaryCsvRows(summary));
        showToast('نزل ملخص التقرير، افتحه في إكسل');
      },
    },
  ];

  const printRows: [string, string][] = [
    ['المحصل من العملاء (حسب تاريخ الطلبية)', fmtMoney(summary.collected)],
    ['إيرادات بيع الخردة', fmtMoney(summary.scrapRevenue)],
    ['المصروفات المدفوعة', fmtMoney(summary.expensesPaid)],
    ['الصافي التقريبي (محصل + خردة − مصروفات)', fmtMoney(summary.netApprox)],
    ['متبقي عند العملاء (كل الطلبيات)', fmtMoney(summary.clientRemaining)],
    ['متبقي للموردين - آجل (كل الفواتير)', fmtMoney(summary.supplierRemaining)],
    [
      'دقايق تشغيل الماكينة',
      `${fmtNum(Math.round(summary.laserMinutes))} دقيقة (${fmtNum(summary.laserSessions)} جلسة)`,
    ],
    [
      'أجور العمالة الشهرية',
      `${fmtMoney(summary.monthlyWages)} (${fmtNum(summary.activeWorkers)} عامل حالي)`,
    ],
  ];

  return (
    <div className="page-enter space-y-5">
      {/* طباعة: نخفي كل حاجة ونظهر ملخص التقرير بس، من غير ما الشاشة تتأثر */}
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          .lz-print-area, .lz-print-area * { visibility: visible !important; }
          .lz-print-area {
            position: absolute !important;
            top: 0; right: 0; left: 0;
            width: 100%;
          }
        }
      `}</style>

      <PageHeader
        title="التقارير والإحصائيات"
        description="ملخص المصنع بالأرقام الحقيقية المسجلة: المحصل والمصروفات والصافي والمستحقات."
        action={
          <button
            type="button"
            onClick={() => window.print()}
            className="flex min-h-12 items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white shadow-sm transition hover:bg-blue-700"
          >
            <Printer className="h-5 w-5" />
            طباعة التقرير
          </button>
        }
      />

      {/* اختيار الفترة */}
      <div className="grid grid-cols-3 gap-3" role="group" aria-label="فترة التقرير">
        {periodOptions.map((opt) => {
          const active = opt.value === period;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setPeriod(opt.value)}
              aria-pressed={active}
              className={`min-h-14 rounded-2xl border-2 px-3 py-3 text-center transition ${
                active
                  ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950 dark:text-blue-200'
                  : 'border-slate-300 bg-white text-slate-700 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <span className="block text-base font-black sm:text-lg">{opt.label}</span>
              <span className="mt-0.5 block text-xs font-bold opacity-75">{opt.hint}</span>
            </button>
          );
        })}
      </div>

      {/* كروت الملخص */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <KpiCard key={card.title} {...card} />
        ))}
      </div>

      {/* مقارنة الشهور: محصل ضد مصروفات */}
      <Card className="p-5">
        <h3 className="text-lg font-black text-slate-900 dark:text-white">
          مقارنة الشهور: المحصل من العملاء ضد المصروفات (آخر 6 شهور)
        </h3>
        {hasEmptyMonths && (
          <p className="mt-1 text-sm font-semibold text-slate-500 dark:text-slate-400">
            الأرقام دي حقيقية من السيرفر، والشهور اللي ما اتسجلش فيها حاجة بتظهر أصفار.
          </p>
        )}

        <div dir="ltr" className="relative mt-6">
          <div className="pointer-events-none absolute inset-x-0 top-0 bottom-8 flex flex-col justify-between">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="border-t border-dashed border-slate-200 dark:border-slate-800" />
            ))}
          </div>

          <div className="relative flex items-end justify-between gap-2 sm:gap-4">
            {series.map((m) => (
              <div
                key={`${m.year}-${m.monthIndex}`}
                className={`flex min-w-0 flex-1 flex-col items-center rounded-xl px-0.5 pt-3 sm:px-2 ${
                  m.isCurrent ? 'bg-slate-100 dark:bg-slate-800/70' : ''
                }`}
              >
                <div className="flex h-44 items-end gap-0.5 sm:h-56 sm:gap-1.5">
                  <div
                    title={`${m.month} - المحصل: ${fmtMoney(Math.round(m.collected))}`}
                    className="w-2 rounded-t-md bg-emerald-500 min-[420px]:w-3 sm:w-6"
                    style={{ height: `${Math.max(0, (m.collected / chartMax) * 100)}%` }}
                  />
                  <div
                    title={`${m.month} - المصروفات: ${fmtMoney(Math.round(m.expenses))}`}
                    className="w-2 rounded-t-md bg-red-500 min-[420px]:w-3 sm:w-6"
                    style={{ height: `${Math.max(0, (m.expenses / chartMax) * 100)}%` }}
                  />
                </div>
                <p
                  className={`flex h-8 items-center text-sm font-bold ${
                    m.isCurrent ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {m.month}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
          <span className="flex items-center gap-2 text-sm font-bold text-slate-600 dark:text-slate-300">
            <span className="h-3.5 w-3.5 rounded bg-emerald-500" />
            المحصل من العملاء
          </span>
          <span className="flex items-center gap-2 text-sm font-bold text-slate-600 dark:text-slate-300">
            <span className="h-3.5 w-3.5 rounded bg-red-500" />
            المصروفات
          </span>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* الشركاء والمبلغ القابل للتوزيع */}
        <Card className="p-5">
          <h3 className="text-lg font-black text-slate-900 dark:text-white">
            توزيع الأرباح على الشركاء
          </h3>
          <p className="mt-1 text-sm font-semibold leading-relaxed text-slate-500 dark:text-slate-400">
            المبلغ المقترح للتوزيع:{' '}
            <span className="font-black text-slate-900 dark:text-white">
              {fmtMoney(distribution.suggested)}
            </span>{' '}
            — المحصل كله ({fmtMoney(distribution.collectedAll)}) ناقص المصروفات كلها (
            {fmtMoney(distribution.expensesAll)}) ناقص اللي اتوزع قبل كده (
            {fmtMoney(distribution.alreadyDistributed)}).
          </p>
          {distribution.suggested <= 0 && (
            <p className="mt-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
              لسه مفيش مبلغ قابل للتوزيع، لأن المصروفات المسجلة أكبر من المحصل لحد دلوقتي.
            </p>
          )}
          <ul className="mt-5 space-y-5">
            {distribution.partners.map((p) => (
              <li key={p.id}>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-base font-bold text-slate-800 dark:text-slate-100">
                    {p.name}{' '}
                    <span className="text-slate-500 dark:text-slate-400">({fmtNum(p.percent)}%)</span>
                  </p>
                  <p className="text-lg font-black text-slate-900 dark:text-white">
                    {fmtNum(p.amount)}{' '}
                    <span className="text-sm font-bold text-slate-500">ج.م</span>
                  </p>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${Math.min(100, Math.max(0, p.percent))}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
          {distribution.partners.length === 0 && (
            <p className="mt-4 text-base font-bold text-slate-500 dark:text-slate-400">
              لسه ما فيش شركاء مسجلين — ضيفهم من صفحة العمالة والشركاء.
            </p>
          )}
        </Card>

        {/* تصدير الكشوفات */}
        <Card className="p-5">
          <h3 className="text-lg font-black text-slate-900 dark:text-white">
            تنزيل الكشوفات (إكسل CSV)
          </h3>
          <p className="mt-1 text-sm font-semibold text-slate-500 dark:text-slate-400">
            كل كشف بينزل ملف يفتح في إكسل على طول.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {exports.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.run}
                disabled={exporting !== null}
                className="flex min-h-14 items-center gap-3 rounded-2xl border-2 border-slate-200 bg-white px-4 py-3 text-right transition hover:border-blue-300 hover:bg-blue-50 disabled:cursor-wait disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-blue-700 dark:hover:bg-blue-950/60"
              >
                <Download className="h-6 w-6 shrink-0 text-blue-600 dark:text-blue-400" />
                <span className="min-w-0">
                  <span className="block text-base font-black text-slate-900 dark:text-white">
                    {item.label}
                  </span>
                  <span className="block text-xs font-bold text-slate-500 dark:text-slate-400">
                    {exporting === item.label ? 'بنحمّل...' : item.hint}
                  </span>
                </span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => window.print()}
              className="flex min-h-14 items-center gap-3 rounded-2xl border-2 border-blue-600 bg-blue-600 px-4 py-3 text-right transition hover:bg-blue-700"
            >
              <Printer className="h-6 w-6 shrink-0 text-white" />
              <span className="min-w-0">
                <span className="block text-base font-black text-white">طباعة التقرير</span>
                <span className="block text-xs font-bold text-blue-100">
                  ملخص {periodLabels[period]} جاهز للطباعة
                </span>
              </span>
            </button>
          </div>
        </Card>
      </div>

      {/* منطقة الطباعة — مخفية على الشاشة وبتظهر في الطباعة بس */}
      <div className="lz-print-area hidden bg-white p-8 text-slate-900 print:block" dir="rtl">
        <h1 className="text-2xl font-black">تقرير مصنع ليزر زوم</h1>
        <p className="mt-1 text-base font-bold text-slate-600">
          الفترة: {periodLabels[period]} ({summary.rangeLabel}) — تاريخ التقرير:{' '}
          {fmtDate(todayISO())}
        </p>

        <table className="mt-6 w-full border-collapse text-base">
          <tbody>
            {printRows.map(([label, value]) => (
              <tr key={label} className="border-b border-slate-300">
                <td className="py-2.5 pe-4 font-bold">{label}</td>
                <td className="py-2.5 text-left font-black">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h2 className="mt-8 text-xl font-black">توزيع الأرباح على الشركاء</h2>
        <p className="mt-1 text-base font-bold text-slate-600">
          المبلغ المقترح للتوزيع: {fmtMoney(distribution.suggested)} (المحصل كله ناقص
          المصروفات كلها ناقص اللي اتوزع قبل كده)
        </p>
        <table className="mt-3 w-full border-collapse text-base">
          <tbody>
            {distribution.partners.map((p) => (
              <tr key={p.id} className="border-b border-slate-300">
                <td className="py-2.5 pe-4 font-bold">
                  {p.name} ({fmtNum(p.percent)}%)
                </td>
                <td className="py-2.5 text-left font-black">{fmtMoney(p.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {toastNode}
    </div>
  );
}
