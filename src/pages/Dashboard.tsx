import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Boxes,
  CreditCard,
  Crosshair,
  Plus,
  Recycle,
  Timer,
  TrendingUp,
  Wallet,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react';
import Card from '../components/Card';
import KpiCard from '../components/KpiCard';
import PageHeader from '../components/PageHeader';
import { useAuth } from '../auth/AuthContext';
import {
  fetchDashboard,
  orderRemaining,
  type DashboardData,
  type TechnicianDashboard,
} from '../data/reports';
import { ApiError } from '../lib/api';
import { fmtNum } from '../lib/format';

const series = [
  { key: 'materials' as const, label: 'تكلفة الخامات', bar: 'bg-slate-700 dark:bg-slate-400', dot: 'bg-slate-700 dark:bg-slate-400' },
  { key: 'expenses' as const, label: 'المصروفات الإجمالية', bar: 'bg-red-500', dot: 'bg-red-500' },
  { key: 'profit' as const, label: 'الأرباح الصافية', bar: 'bg-emerald-500', dot: 'bg-emerald-500' },
];

/* ============================================================
   صفحة الفني الرئيسية — بسيطة ومن غير أي أرقام فلوس.
   الشريك والمحاسب بيشوفوا لوحة التحكم العادية تحت زي ما هي.
   ============================================================ */

const technicianShortcuts: { to: string; label: string; hint: string; icon: LucideIcon; iconClass: string }[] = [
  {
    to: '/laser',
    label: 'تشغيل الماكينة',
    hint: 'ابدأ ووقف وسجّل جلسات الشغل',
    icon: Crosshair,
    iconClass: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  },
  {
    to: '/inventory',
    label: 'المخزون والنواقص',
    hint: 'شوف الخامات الموجودة وإيه قرب يخلص',
    icon: Boxes,
    iconClass: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  },
  {
    to: '/maintenance',
    label: 'صيانة الماكينة',
    hint: 'سجّل الصيانة وأسباب توقف الشغل',
    icon: Wrench,
    iconClass: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  },
  {
    to: '/scrap',
    label: 'الهالك وبقايا الألواح',
    hint: 'سجّل البقايا الصالحة والخردة',
    icon: Recycle,
    iconClass: 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300',
  },
];

function TechnicianHome({ name, data }: { name: string; data: TechnicianDashboard }) {
  const running = data.machines.some((m) => m.status === 'running');
  const paused = data.machines.some((m) => m.status === 'paused');
  const today = {
    machineLine: running
      ? 'الماكينة شغالة دلوقتي'
      : paused
        ? 'الماكينة واقفة مؤقتًا'
        : 'الماكينة لسه ما بدأتش شغل النهاردة',
    machineRunning: running,
    sessionsToday: data.laserTodaySessions,
    minutesToday: data.laserTodayMinutes,
    // النواقص الحرجة بس هي اللي نزلت عن الحد الأدنى فعلًا
    shortageCount: data.shortages.filter((x) => x.level === 'critical').length,
  };

  return (
    <div className="page-enter space-y-5">
      <PageHeader
        title={`أهلًا يا ${name}`}
        description="دي صفحتك: حالة الماكينة وشغل النهاردة، وأزرار سريعة لأقسامك."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center gap-3">
            <span
              className={`h-4 w-4 shrink-0 rounded-full ${
                today.machineRunning ? 'animate-pulse bg-emerald-500' : 'bg-slate-400'
              }`}
            />
            <p className="text-xl font-black text-slate-900 dark:text-white">{today.machineLine}</p>
          </div>
          <p className="mt-3 flex items-center gap-2 text-base font-bold text-slate-600 dark:text-slate-300">
            <Timer className="h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />
            شغل النهاردة: {fmtNum(today.sessionsToday)} جلسة — {fmtNum(Math.round(today.minutesToday))} دقيقة
          </p>
          <Link
            to="/laser"
            className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white transition hover:bg-blue-700"
          >
            <Crosshair className="h-5 w-5" />
            روح لتشغيل الماكينة
          </Link>
        </Card>

        <Card className="p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400">
                <AlertTriangle className="h-6 w-6" />
              </span>
              <p className="text-xl font-black text-slate-900 dark:text-white">
                {today.shortageCount === 0
                  ? 'المخزون تمام، مفيش نواقص'
                  : `في ${fmtNum(today.shortageCount)} صنف نزل عن الحد الأدنى`}
              </p>
            </div>
            <p className="mt-3 text-base font-bold text-slate-600 dark:text-slate-300">
              {today.shortageCount === 0
                ? 'كل الخامات فوق الحد الأدنى.'
                : 'شوفهم في المخزون وبلّغ المسؤول عشان يتطلبوا.'}
            </p>
            <Link
              to="/inventory"
              className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white transition hover:bg-blue-700"
            >
              <Boxes className="h-5 w-5" />
              شوف المخزون
            </Link>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
        {technicianShortcuts.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="flex min-h-24 items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-700"
          >
            <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${item.iconClass}`}>
              <item.icon className="h-7 w-7" />
            </span>
            <span className="min-w-0">
              <span className="block text-lg font-black text-slate-900 dark:text-white">{item.label}</span>
              <span className="mt-0.5 block text-sm font-semibold leading-relaxed text-slate-500 dark:text-slate-400">
                {item.hint}
              </span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user, role } = useAuth();
  const [showReminder, setShowReminder] = useState(true);
  const [numbers, setNumbers] = useState<DashboardData | TechnicianDashboard | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setNumbers(await fetchDashboard());
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : 'حصلت مشكلة، جرّب تاني على مهلك.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loadError) {
    return (
      <div className="page-enter space-y-5">
        <PageHeader
          title="لوحة التحكم الرئيسية"
          description="ملخص المصنع كله في صفحة واحدة: الأرباح والمصروفات والمستحقات والنواقص."
        />
        <Card className="p-8 text-center">
          <p className="text-lg font-black text-red-700 dark:text-red-400">{loadError}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-4 min-h-12 rounded-xl bg-blue-600 px-6 py-2.5 text-base font-black text-white transition hover:bg-blue-700"
          >
            جرّب تاني
          </button>
        </Card>
      </div>
    );
  }

  if (!numbers) {
    return (
      <div className="page-enter space-y-5">
        <PageHeader
          title="لوحة التحكم الرئيسية"
          description="ملخص المصنع كله في صفحة واحدة: الأرباح والمصروفات والمستحقات والنواقص."
        />
        <Card className="p-8 text-center">
          <p className="text-lg font-black text-slate-700 dark:text-slate-200">بنحمّل...</p>
        </Card>
      </div>
    );
  }

  // الفني بيشوف صفحته البسيطة من غير فلوس — باقي الأدوار زي ما هي تحت
  if (role === 'technician' || numbers.role === 'technician') {
    return (
      <TechnicianHome
        name={user?.name ?? ''}
        data={numbers as TechnicianDashboard}
      />
    );
  }

  const { month, series: monthlyData } = numbers;
  const maxValue = Math.max(
    1,
    ...monthlyData.flatMap((m) => [m.materials, m.expenses, m.profit]),
  );
  const hasEmptyMonths = monthlyData.some((m) => !m.hasRecords && !m.isCurrent);
  const dueToday = numbers.dueTodayOrders;
  const visibleShortages = numbers.shortages.slice(0, 5);

  return (
    <div className="page-enter space-y-5">
      <PageHeader
        title="لوحة التحكم الرئيسية"
        description="ملخص المصنع كله في صفحة واحدة: الأرباح والمصروفات والمستحقات والنواقص."
        action={
          <Link
            to="/customers?new=1"
            className="flex min-h-12 items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white shadow-sm transition hover:bg-blue-700"
          >
            <Plus className="h-5 w-5" />
            إضافة طلبية / مصروف
          </Link>
        }
      />

      {/* كروت الأرقام المهمة */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="صافي الأرباح الشهرية"
          value={fmtNum(month.netApprox)}
          unit="ج.م"
          subtitle={
            month.netApprox >= 0
              ? 'محصل الشهر + إيرادات الخردة − مصروفات الشهر'
              : 'مصروفات الشهر أكبر من المحصل لحد دلوقتي'
          }
          icon={TrendingUp}
          iconClass={
            month.netApprox >= 0
              ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400'
              : 'bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400'
          }
          badge={
            numbers.netChangePercent !== null
              ? {
                  text: `${numbers.netChangePercent > 0 ? '+' : ''}${fmtNum(numbers.netChangePercent)}% عن الشهر اللي فات`,
                  className:
                    numbers.netChangePercent >= 0
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                      : 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400',
                }
              : undefined
          }
        />
        <KpiCard
          title="المصروفات الإجمالية"
          value={fmtNum(month.expensesPaid)}
          unit="ج.م"
          subtitle={
            month.expensesPaid > 0
              ? `الشهر الحالي — خامات ${fmtNum(numbers.expensePercents.materials)}% · أجور ${fmtNum(numbers.expensePercents.wages)}% · فواتير وصيانة ${fmtNum(numbers.expensePercents.billsAndMaintenance)}%`
              : 'لسه ما فيش مصروفات مسجلة الشهر ده'
          }
          icon={Wallet}
          iconClass="bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400"
        />
        <KpiCard
          title="مستحقات خارج المصنع (عملاء)"
          value={fmtNum(month.clientRemaining)}
          unit="ج.م"
          subtitle="فلوس لسه ما اتحصلتش من العملاء"
          icon={CreditCard}
          iconClass="bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400"
          badge={
            dueToday.length > 0
              ? {
                  text:
                    dueToday.length === 1
                      ? 'طلبية واحدة مستحقة اليوم'
                      : dueToday.length === 2
                        ? 'طلبيتين مستحقين اليوم'
                        : `${fmtNum(dueToday.length)} طلبيات مستحقة اليوم`,
                  className:
                    'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-400',
                }
              : {
                  text: 'مفيش مستحقات النهاردة',
                  className:
                    'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400',
                }
          }
        />
        <Link
          to="/laser"
          aria-label="تشغيل ماكينة الليزر اليوم — افتح صفحة الماكينة"
          className="block rounded-2xl transition hover:opacity-90"
        >
          <KpiCard
            title="تشغيل ماكينة الليزر اليوم"
            value={fmtNum(Math.round(numbers.laserTodayMinutes))}
            unit="دقيقة"
            subtitle={
              numbers.laserTodaySessions > 0
                ? `${fmtNum(numbers.laserTodaySessions)} جلسة شغل النهاردة — دوس للتفاصيل`
                : 'لسه ما فيش جلسات شغل النهاردة — دوس للتسجيل'
            }
            icon={Timer}
            iconClass="bg-blue-100 text-blue-600 dark:bg-blue-950 dark:text-blue-400"
          />
        </Link>
      </div>

      {/* رسم مقارنة الشهور */}
      <Card className="p-5">
        <h3 className="text-lg font-black text-slate-900 dark:text-white">
          مقارنة الأداء والتدفقات المالية عبر الشهور (خامات - مصروفات - أرباح)
        </h3>
        {hasEmptyMonths && (
          <p className="mt-1 text-sm font-semibold text-slate-500 dark:text-slate-400">
            الأرقام دي حقيقية من السيرفر، والشهور اللي ما اتسجلش فيها حاجة بتظهر أصفار.
          </p>
        )}

        <div dir="ltr" className="relative mt-6">
          {/* خطوط خلفية */}
          <div className="pointer-events-none absolute inset-x-0 top-0 bottom-8 flex flex-col justify-between">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="border-t border-dashed border-slate-200 dark:border-slate-800" />
            ))}
          </div>

          <div className="relative flex items-end justify-between gap-2 sm:gap-4">
            {monthlyData.map((m) => {
              const isCurrent = m.isCurrent;
              return (
                <div
                  key={`${m.year}-${m.monthIndex}`}
                  className={`flex min-w-0 flex-1 flex-col items-center rounded-xl px-0.5 pt-3 sm:px-2 ${
                    isCurrent ? 'bg-slate-100 dark:bg-slate-800/70' : ''
                  }`}
                >
                  <div className="flex h-44 items-end gap-0.5 sm:h-56 sm:gap-1.5">
                    {series.map((s) => (
                      <div
                        key={s.key}
                        title={`${m.month} - ${s.label}: ${fmtNum(Math.round(m[s.key]))} ج.م`}
                        className={`w-2 rounded-t-md min-[420px]:w-3 sm:w-6 ${s.bar}`}
                        style={{ height: `${Math.max(0, (m[s.key] / maxValue) * 100)}%` }}
                      />
                    ))}
                  </div>
                  <p
                    className={`flex h-8 items-center text-sm font-bold ${
                      isCurrent ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {m.month}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
          {series.map((s) => (
            <span key={s.key} className="flex items-center gap-2 text-sm font-bold text-slate-600 dark:text-slate-300">
              <span className={`h-3.5 w-3.5 rounded ${s.dot}`} />
              {s.label}
            </span>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* توزيع الأرباح على الشركاء */}
        <Card className="p-5">
          <h3 className="text-lg font-black text-slate-900 dark:text-white">
            توزيع الأرباح على الشركاء ({numbers.monthLabel})
          </h3>
          <p className="mt-1 text-sm font-semibold leading-relaxed text-slate-500 dark:text-slate-400">
            {numbers.distribution.suggested > 0
              ? `المبلغ المقترح للتوزيع ${fmtNum(numbers.distribution.suggested)} ج.م — بعد خصم كل المصروفات، ومن الفلوس اللي اتحصلت فعلًا.`
              : 'لسه مفيش مبلغ قابل للتوزيع، لأن المصروفات المسجلة أكبر من المحصل لحد دلوقتي.'}
          </p>
          <ul className="mt-5 space-y-5">
            {numbers.distribution.partners.map((p) => (
              <li key={p.id}>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-base font-bold text-slate-800 dark:text-slate-100">
                    {p.name}{' '}
                    <span className="text-slate-500 dark:text-slate-400">({fmtNum(p.percent)}%)</span>
                  </p>
                  <p className="text-lg font-black text-slate-900 dark:text-white">
                    {fmtNum(p.amount)} <span className="text-sm font-bold text-slate-500">ج.م</span>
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
          {numbers.distribution.partners.length === 0 && (
            <p className="mt-4 text-base font-bold text-slate-500 dark:text-slate-400">
              لسه ما فيش شركاء مسجلين — ضيفهم من صفحة العمالة والشركاء.
            </p>
          )}
        </Card>

        {/* نواقص المخزون */}
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-lg font-black text-slate-900 dark:text-white">نواقص المخزون العاجلة (تنبيهات)</h3>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400">
              <Boxes className="h-5 w-5" />
            </span>
          </div>
          {visibleShortages.length === 0 ? (
            <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3.5 text-base font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              مفيش نواقص — المخزون كله فوق الحد الأدنى.
            </p>
          ) : (
          <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {visibleShortages.map((s) => (
              <li key={s.item} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-base font-bold text-slate-800 dark:text-slate-100">{s.item}</p>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      s.level === 'critical'
                        ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-400'
                    }`}
                  >
                    {s.level === 'critical' ? 'نقص حرج - إعادة طلب' : 'يقترب من الحد الأدنى'}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-3">
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full ${s.level === 'critical' ? 'bg-red-500' : 'bg-amber-500'}`}
                      style={{ width: `${Math.max(4, s.percent)}%` }}
                    />
                  </div>
                  <p className="shrink-0 text-sm font-bold text-slate-500 dark:text-slate-400">{s.remaining}</p>
                </div>
              </li>
            ))}
          </ul>
          )}
          {numbers.shortages.length > visibleShortages.length && (
            <p className="mt-3 text-sm font-bold text-slate-500 dark:text-slate-400">
              وفي {fmtNum(numbers.shortages.length - visibleShortages.length)} صنف تاني قرب
              يخلص — شوفهم كلهم في المخزون.
            </p>
          )}
          <Link
            to="/inventory"
            className="mt-4 flex min-h-12 w-full items-center justify-center rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white transition hover:bg-blue-700"
          >
            شوف المخزون واطلب النواقص
          </Link>
        </Card>
      </div>

      {/* تذكير مستحقات اليوم — بيظهر بس لو في طلبيات مستحقة النهاردة فعلًا */}
      {showReminder && dueToday.length > 0 && (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3.5 dark:border-amber-900 dark:bg-amber-950/60">
          <AlertTriangle className="h-6 w-6 shrink-0 text-amber-600 dark:text-amber-400" />
          <p className="flex-1 text-base font-bold text-amber-900 dark:text-amber-200">
            تذكير مستحقات اليوم: عميل «{dueToday[0].clientName}» -{' '}
            {fmtNum(orderRemaining(dueToday[0]))} ج.م مستحقة اليوم
            {dueToday.length > 1 &&
              `، وفي ${fmtNum(dueToday.length - 1)} طلبية تانية مستحقة النهاردة كمان`}
          </p>
          <button
            type="button"
            onClick={() => setShowReminder(false)}
            aria-label="إغلاق التذكير"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-amber-700 transition hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  );
}
