import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarClock,
  CircleCheck,
  Clock,
  Download,
  Gauge,
  History,
  ListChecks,
  Pencil,
  Plus,
  RefreshCw,
  Timer,
  Trash2,
  TriangleAlert,
  Wrench,
} from 'lucide-react';
import Card from '../components/Card';
import ConfirmDialog from '../components/ConfirmDialog';
import KpiCard from '../components/KpiCard';
import Modal from '../components/Modal';
import PageHeader from '../components/PageHeader';
import { useToast } from '../components/Toast';
import {
  DateInput,
  Field,
  FormError,
  NumberInput,
  SelectInput,
  SummaryBox,
  TextInput,
} from '../components/FormFields';
import { useAuth } from '../auth/AuthContext';
import { ApiError, api } from '../lib/api';
import { downloadCsv, fmtDate, fmtNum, todayISO } from '../lib/format';
import type { LaserToday } from '../data/laser';
import {
  downtimeReasons,
  mapPauseReason,
  type MaintenanceOverview,
  type ScheduleItem,
  type SparePart,
} from '../data/maintenance';

const thClass =
  'whitespace-nowrap px-3 py-3 text-right text-sm font-black text-slate-500 dark:text-slate-400';
const tdClass = 'whitespace-nowrap px-3 py-3.5 text-[15px] font-bold text-slate-800 dark:text-slate-100';

const round1 = (n: number) => Math.round(n * 10) / 10;

/** كتابة الساعات بالعربي صح: ساعة / ساعتين / 5 ساعات / 48 ساعة */
function hoursLabel(n: number): string {
  const r = round1(n);
  if (r === 1) return 'ساعة واحدة';
  if (r === 2) return 'ساعتين';
  if (Number.isInteger(r) && r >= 3 && r <= 10) return `${r} ساعات`;
  return `${fmtNum(r)} ساعة`;
}

/** ألوان أعمدة تحليل التوقفات حسب السبب */
const downtimeColors: Record<string, string> = {
  'انقطاع الكهرباء': 'bg-red-500 dark:bg-red-400',
  'تغيير لوح الصاج': 'bg-blue-500 dark:bg-blue-400',
  'أعطال وصيانة مفاجئة': 'bg-amber-500 dark:bg-amber-400',
  'انتظار خامات ومناولة': 'bg-violet-500 dark:bg-violet-400',
};

function partPercent(part: SparePart): number {
  if (!part.lifeHours || part.lifeHours <= 0) return 0;
  return Math.min(100, (part.consumedHours / part.lifeHours) * 100);
}

function partChip(part: SparePart): { label: string; className: string } {
  if (part.status === 'replaced')
    return {
      label: 'تم الاستبدال',
      className: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    };
  if (!part.lifeHours)
    return {
      label: 'مستمر — صيانة دورية',
      className: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
    };
  if (partPercent(part) >= 85)
    return {
      label: 'قرب يخلص',
      className: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
    };
  return {
    label: 'يعمل الآن',
    className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  };
}

function LifeBar({ part }: { part: SparePart }) {
  if (!part.lifeHours) {
    return (
      <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
        {part.note ?? 'صيانة دورية مستمرة، مفيش عمر افتراضي بالساعات'}
      </p>
    );
  }
  const pct = partPercent(part);
  const remaining = Math.max(0, part.lifeHours - part.consumedHours);
  const barColor =
    part.status === 'replaced'
      ? 'bg-slate-400 dark:bg-slate-500'
      : pct >= 85
        ? 'bg-red-500 dark:bg-red-400'
        : pct >= 60
          ? 'bg-amber-500 dark:bg-amber-400'
          : 'bg-emerald-500 dark:bg-emerald-400';
  return (
    <div className="min-w-[180px]">
      <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1.5 text-sm font-bold text-slate-600 dark:text-slate-300">
        مستهلك {fmtNum(part.consumedHours)} من {fmtNum(part.lifeHours)} ساعة ({fmtNum(round1(pct))}%)
        {part.status === 'active' && (
          <>
            {' — '}
            <span className={pct >= 85 ? 'font-black text-red-600 dark:text-red-400' : ''}>
              متبقي {hoursLabel(remaining)}
            </span>
          </>
        )}
      </p>
    </div>
  );
}

type DeleteKind = 'part' | 'schedule' | 'log';

export default function Maintenance() {
  const { role, user } = useAuth();
  const { showToast, toastNode } = useToast();
  const [searchParams] = useSearchParams();
  const today = todayISO();

  // الصيانة من السيرفر + حالة الليزر النهاردة (ماكينات/جلسات/توقفات) من /laser/today
  const [overview, setOverview] = useState<MaintenanceOverview | null>(null);
  const [laser, setLaser] = useState<LaserToday | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [machineId, setMachineId] = useState<string | null>(null);

  const state: MaintenanceOverview = overview ?? {
    parts: [],
    schedule: [],
    log: [],
    baseRunHoursThisMonth: 0,
    downtimeSeed: [],
    runHoursThisMonth: 0,
    laserTodayMinutes: 0,
  };
  const machines = laser?.machines ?? [];
  const machine = machines.find((m) => m.id === machineId) ?? machines[0] ?? { id: '', name: '—' };

  const load = useCallback(async () => {
    try {
      const [ov, lz] = await Promise.all([
        api.get<MaintenanceOverview>('/maintenance'),
        api.get<LaserToday>('/laser/today'),
      ]);
      setOverview(ov);
      setLaser(lz);
      setLoadError(null);
      return true;
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'حصلت مشكلة، جرّب تاني على مهلك.';
      setOverview((prev) => {
        if (!prev) setLoadError(msg);
        else showToast(msg);
        return prev;
      });
      return false;
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    // المحاسب الصفحة مقفولة عليه أصلًا، ما نطلبش بيانات هتترفض
    if (role === 'accountant') {
      setLoading(false);
      return;
    }
    void load();
  }, [load, role]);

  const busyRef = useRef(false);
  /** تنفيذ إجراء على السيرفر: منع التكرار، تحديث البيانات بعده، وتوست عند الخطأ */
  async function run(action: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await action();
    } catch (e) {
      showToast(e instanceof ApiError ? e.message : 'حصلت مشكلة، جرّب تاني على مهلك.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  // نموذج قطعة غيار
  const [partFormOpen, setPartFormOpen] = useState(false);
  const [editingPartId, setEditingPartId] = useState<string | null>(null);
  const [partName, setPartName] = useState('');
  const [partLife, setPartLife] = useState('');
  const [partConsumed, setPartConsumed] = useState('');
  const [partTechnician, setPartTechnician] = useState('');
  const [partInstallDate, setPartInstallDate] = useState(today);
  const [partError, setPartError] = useState<string | null>(null);

  // نموذج بند صيانة دورية
  const [scheduleFormOpen, setScheduleFormOpen] = useState(false);
  const [scheduleName, setScheduleName] = useState('');
  const [scheduleFrequency, setScheduleFrequency] = useState('');
  const [scheduleProgress, setScheduleProgress] = useState('');
  const [scheduleInterval, setScheduleInterval] = useState('40');
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  // نموذج تسجيل صيانة
  const [logFormOpen, setLogFormOpen] = useState(false);
  const [logDescription, setLogDescription] = useState('');
  const [logDate, setLogDate] = useState(today);
  const [logTechnician, setLogTechnician] = useState('');
  const [logNote, setLogNote] = useState('');
  const [logError, setLogError] = useState<string | null>(null);

  const [replaceTarget, setReplaceTarget] = useState<SparePart | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: DeleteKind;
    id: string;
    label: string;
  } | null>(null);

  useEffect(() => {
    if (searchParams.get('new') === '1') openLogForm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ===== الأرقام المحسوبة =====
  // دقايق تشغيل النهاردة للماكينة المختارة من جلسات الليزر على السيرفر
  const todayMinutes = (laser?.sessions ?? [])
    .filter((x) => x.machineId === machine.id)
    .reduce((sum, x) => sum + x.minutes, 0);
  const runHoursThisMonth = state.baseRunHoursThisMonth + todayMinutes / 60;

  const downtime = useMemo(() => {
    const hoursByReason = new Map<string, number>(downtimeReasons.map((r) => [r, 0]));
    for (const seed of state.downtimeSeed)
      hoursByReason.set(seed.reason, (hoursByReason.get(seed.reason) ?? 0) + seed.hours);
    // دمج توقفات النهاردة الحقيقية من صفحة الليزر على الأساسي بتاع الشهر
    const nowMs = Date.now();
    for (const pause of laser?.pauses ?? []) {
      if (pause.machineId !== machine.id) continue;
      const minutes = Math.min(24 * 60, Math.max(0, ((pause.endedAt ?? nowMs) - pause.startedAt) / 60000));
      if (minutes <= 0) continue;
      const reason = mapPauseReason(pause.reason);
      hoursByReason.set(reason, (hoursByReason.get(reason) ?? 0) + minutes / 60);
    }
    const rows = [...hoursByReason.entries()]
      .map(([reason, hours]) => ({ reason, hours }))
      .sort((a, b) => b.hours - a.hours);
    const total = rows.reduce((s, r) => s + r.hours, 0);
    return {
      rows: rows.map((r) => ({ ...r, percent: total > 0 ? (r.hours / total) * 100 : 0 })),
      total,
      top: rows[0] ?? null,
    };
  }, [state.downtimeSeed, laser, machine.id]);

  const nextSchedule = useMemo(
    () =>
      state.schedule.length > 0
        ? [...state.schedule].sort((a, b) => a.hoursRemaining - b.hoursRemaining)[0]
        : null,
    [state.schedule],
  );

  const sortedLog = useMemo(
    () => [...state.log].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    [state.log],
  );

  function refreshLaser() {
    void run(async () => {
      if (await load())
        showToast('اتحدثت أرقام التشغيل والتوقفات من صفحة الليزر');
    });
  }

  // ===== قطع الغيار =====
  function openAddPart() {
    setEditingPartId(null);
    setPartName('');
    setPartLife('');
    setPartConsumed('0');
    setPartTechnician(user?.name ?? '');
    setPartInstallDate(todayISO());
    setPartError(null);
    setPartFormOpen(true);
  }

  function openEditPart(part: SparePart) {
    setEditingPartId(part.id);
    setPartName(part.name);
    setPartLife(part.lifeHours ? String(part.lifeHours) : '');
    setPartConsumed(String(part.consumedHours));
    setPartTechnician(part.technician);
    setPartInstallDate(part.installDate);
    setPartError(null);
    setPartFormOpen(true);
  }

  function savePart() {
    if (!partName.trim()) return setPartError('اكتب اسم قطعة الغيار الأول.');
    if (!partTechnician.trim()) return setPartError('اكتب اسم الفني القائم بالعمل.');
    if (!partInstallDate) return setPartError('حدد تاريخ التركيب.');
    const life = partLife.trim() === '' ? null : Number(partLife);
    if (life !== null && (!life || life <= 0))
      return setPartError('العمر الافتراضي لازم يبقى أكبر من صفر، أو سيبه فاضي لو صيانة دورية مستمرة.');
    const consumed = Number(partConsumed) || 0;
    if (consumed < 0) return setPartError('المستهلك ما ينفعش يبقى أقل من صفر.');
    if (life !== null && consumed > life)
      return setPartError('المستهلك أكبر من العمر الافتراضي، راجع الرقم.');

    const body = {
      name: partName.trim(),
      installDate: partInstallDate,
      lifeHours: life,
      consumedHours: consumed,
      technician: partTechnician.trim(),
    };
    void run(async () => {
      if (editingPartId) await api.patch(`/maintenance/parts/${editingPartId}`, body);
      else await api.post('/maintenance/parts', body);
      setPartFormOpen(false);
      await load();
      showToast(editingPartId ? 'اتعدلت قطعة الغيار بنجاح' : 'اتسجلت قطعة الغيار بنجاح');
    });
  }

  function confirmReplace() {
    if (!replaceTarget) return;
    const part = replaceTarget;
    void run(async () => {
      // السيرفر بيصفّر العداد وبيسجل الاستبدال في سجل الصيانة
      await api.post(`/maintenance/parts/${part.id}/replace`);
      setReplaceTarget(null);
      await load();
      showToast(`اتبدلت «${part.name}» وبدأ عدّاد عمرها من الصفر`);
    });
  }

  // ===== الصيانة الدورية =====
  function openAddSchedule() {
    setScheduleName('');
    setScheduleFrequency('');
    setScheduleProgress('0');
    setScheduleInterval('40');
    setScheduleError(null);
    setScheduleFormOpen(true);
  }

  function saveSchedule() {
    if (!scheduleName.trim()) return setScheduleError('اكتب اسم بند الصيانة الأول.');
    if (!scheduleFrequency.trim())
      return setScheduleError('اكتب كل قد إيه، زي: يومي أو أسبوعي أو كل 100 ساعة.');
    const progress = Number(scheduleProgress) || 0;
    if (progress < 0 || progress > 100)
      return setScheduleError('النسبة الحالية لازم تبقى بين صفر و100.');
    const interval = Number(scheduleInterval) || 40;
    if (interval <= 0) return setScheduleError('ساعات التشغيل بين كل مرة لازم تبقى أكبر من صفر.');
    void run(async () => {
      await api.post('/maintenance/schedule', {
        name: scheduleName.trim(),
        frequency: scheduleFrequency.trim(),
        progressPercent: progress,
        intervalHours: interval,
        hoursRemaining: round1(interval * (1 - progress / 100)),
      });
      setScheduleFormOpen(false);
      await load();
      showToast('اتضاف بند الصيانة الدورية');
    });
  }

  function markScheduleDone(item: ScheduleItem) {
    void run(async () => {
      // السيرفر بيصفّر النسبة وبيسجلها في سجل الصيانة
      await api.post(`/maintenance/schedule/${item.id}/done`);
      await load();
      showToast(`تمام، «${item.name}» اتعملت واتسجلت في سجل الصيانة`);
    });
  }

  // ===== سجل الصيانة =====
  function openLogForm() {
    setLogDescription('');
    setLogDate(todayISO());
    setLogTechnician(user?.name ?? '');
    setLogNote('');
    setLogError(null);
    setLogFormOpen(true);
  }

  function saveLog() {
    if (!logDescription.trim())
      return setLogError('اكتب نوع الصيانة أو وصف اللي اتعمل، زي: تنظيف العدسات والمرايا.');
    if (!logDate) return setLogError('حدد تاريخ الصيانة.');
    if (!logTechnician.trim()) return setLogError('اكتب اسم الفني اللي عمل الصيانة.');
    void run(async () => {
      await api.post('/maintenance/log', {
        description: logDescription.trim(),
        date: logDate,
        technician: logTechnician.trim(),
        note: logNote.trim() || undefined,
      });
      setLogFormOpen(false);
      await load();
      showToast('اتسجلت الصيانة في السجل');
    });
  }

  function confirmDelete() {
    if (!deleteTarget) return;
    const { kind, id } = deleteTarget;
    void run(async () => {
      await api.del(`/maintenance/${kind === 'part' ? 'parts' : kind}/${id}`);
      setDeleteTarget(null);
      await load();
      showToast('اتحذف بنجاح');
    });
  }

  function exportDowntime() {
    const rows: (string | number)[][] = [
      [`تقرير توقفات التشغيل — ${machine.name}`],
      ['سبب التوقف', 'ساعات التوقف هذا الشهر', 'النسبة من إجمالي التوقف %'],
      ...downtime.rows.map((r) => [r.reason, round1(r.hours), round1(r.percent)]),
      ['الإجمالي', round1(downtime.total), 100],
    ];
    downloadCsv('تقرير-توقفات-التشغيل-ليزر-زوم.csv', rows);
    showToast('نزل تقرير التوقفات');
  }

  function partActions(part: SparePart) {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {part.lifeHours !== null && (
          <button
            type="button"
            onClick={() => setReplaceTarget(part)}
            className="flex min-h-10 items-center gap-1 whitespace-nowrap rounded-lg bg-blue-600 px-2.5 py-1.5 text-sm font-black text-white transition hover:bg-blue-700"
          >
            <RefreshCw className="h-4 w-4" />
            استبدال
          </button>
        )}
        <button
          type="button"
          onClick={() => openEditPart(part)}
          aria-label="تعديل"
          className="flex min-h-10 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-bold text-slate-700 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <Pencil className="h-4 w-4" />
          تعديل
        </button>
        <button
          type="button"
          onClick={() => setDeleteTarget({ kind: 'part', id: part.id, label: part.name })}
          aria-label="حذف"
          className="flex min-h-10 items-center gap-1 whitespace-nowrap rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-sm font-bold text-red-600 transition hover:border-red-400 hover:bg-red-50 dark:border-red-900 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950"
        >
          <Trash2 className="h-4 w-4" />
          حذف
        </button>
      </div>
    );
  }

  // المحاسب ما بيفتحش صفحة الصيانة (مقفولة عليه في القائمة)
  if (role === 'accountant') {
    return (
      <div className="page-enter">
        <Card className="p-8 text-center">
          <p className="text-lg font-black text-slate-900 dark:text-white">
            صفحة صيانة الماكينة مش متاحة لدور المحاسب.
          </p>
          <p className="mt-2 text-base font-semibold text-slate-500 dark:text-slate-400">
            دي شغلانة الفني والشركاء.
          </p>
        </Card>
      </div>
    );
  }

  if (loading && !overview) {
    return (
      <div className="page-enter space-y-5">
        <PageHeader
          title="صيانة الماكينة وتوقفات التشغيل"
          description="هنا عمر قطع الغيار، ومواعيد الصيانة الدورية، والماكينة بتقف ليه."
        />
        <Card className="p-8 text-center text-base font-bold text-slate-500 dark:text-slate-400">
          بنحمّل بيانات الصيانة وتوقفات التشغيل…
        </Card>
        {toastNode}
      </div>
    );
  }

  if (loadError && !overview) {
    return (
      <div className="page-enter space-y-5">
        <PageHeader
          title="صيانة الماكينة وتوقفات التشغيل"
          description="هنا عمر قطع الغيار، ومواعيد الصيانة الدورية، والماكينة بتقف ليه."
        />
        <Card className="p-8 text-center">
          <p className="text-base font-bold text-slate-700 dark:text-slate-200">{loadError}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void load();
            }}
            className="mt-4 min-h-12 rounded-xl bg-blue-600 px-6 py-2.5 text-base font-black text-white transition hover:bg-blue-700"
          >
            حاول تاني
          </button>
        </Card>
        {toastNode}
      </div>
    );
  }

  const maxDowntimeHours = Math.max(...downtime.rows.map((r) => r.hours), 0.1);

  return (
    <div className="page-enter space-y-5">
      <PageHeader
        title="صيانة الماكينة وتوقفات التشغيل"
        description="هنا عمر قطع الغيار، ومواعيد الصيانة الدورية، والماكينة بتقف ليه."
        action={
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={openLogForm}
              className="flex min-h-12 items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white shadow-sm transition hover:bg-blue-700"
            >
              <Plus className="h-5 w-5" />
              تسجيل صيانة
            </button>
            <button
              type="button"
              onClick={exportDowntime}
              className="flex min-h-12 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base font-black text-slate-700 transition hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Download className="h-5 w-5" />
              تصدير تقرير التوقفات
            </button>
          </div>
        }
      />

      {/* اختيار الماكينة */}
      <Card className="p-4">
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_auto]">
          <Field label="الماكينة">
            <SelectInput
              value={machine.id}
              onChange={(e) => setMachineId(e.target.value)}
              aria-label="اختيار الماكينة"
            >
              {machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </SelectInput>
          </Field>
          <button
            type="button"
            onClick={refreshLaser}
            disabled={busy}
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base font-black text-slate-700 transition hover:border-blue-400 hover:text-blue-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RefreshCw className="h-5 w-5" />
            تحديث الأرقام من صفحة الليزر
          </button>
        </div>
      </Card>

      {/* كروت الأرقام */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="ساعات التشغيل هذا الشهر"
          value={fmtNum(round1(runHoursThisMonth))}
          unit="ساعة"
          subtitle={
            todayMinutes > 0
              ? `منها ${fmtNum(todayMinutes)} دقيقة تشغيل النهاردة من صفحة الليزر`
              : 'ساعات شغل الماكينة الفعلية الشهر ده'
          }
          icon={Gauge}
          iconClass="bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400"
        />
        <KpiCard
          title="ساعات التوقف هذا الشهر"
          value={fmtNum(round1(downtime.total))}
          unit="ساعة"
          subtitle="مجموع وقت وقوف الماكينة الشهر ده"
          icon={Clock}
          iconClass="bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400"
        />
        <KpiCard
          title="أكثر سبب للتوقف"
          value={downtime.top?.reason ?? '—'}
          subtitle={
            downtime.top
              ? `${fmtNum(round1((downtime.top.hours / Math.max(downtime.total, 0.1)) * 100))}% من إجمالي التوقف (${fmtNum(round1(downtime.top.hours))} ساعة)`
              : 'ما فيش توقفات مسجلة'
          }
          icon={TriangleAlert}
          iconClass="bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400"
        />
        <KpiCard
          title="الصيانة الدورية القادمة"
          value={nextSchedule ? fmtNum(round1(nextSchedule.hoursRemaining)) : '—'}
          unit={nextSchedule ? 'ساعة تشغيل' : undefined}
          subtitle={
            nextSchedule
              ? `${nextSchedule.name} — بعد ${hoursLabel(nextSchedule.hoursRemaining)}`
              : 'ما فيش صيانة دورية مسجلة'
          }
          icon={CalendarClock}
          iconClass="bg-blue-100 text-blue-600 dark:bg-blue-950 dark:text-blue-400"
          badge={
            nextSchedule && nextSchedule.progressPercent >= 90
              ? { text: 'مطلوب فحص فوري', className: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' }
              : undefined
          }
        />
      </div>

      {/* سجل استهلاك قطع الغيار — كمبيوتر */}
      <Card className="hidden overflow-hidden md:block">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
          <div className="flex items-center gap-2.5">
            <Wrench className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              سجل استهلاك قطع الغيار
            </h3>
          </div>
          <button
            type="button"
            onClick={openAddPart}
            className="flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-base font-black text-white transition hover:bg-blue-700"
          >
            <Plus className="h-5 w-5" />
            إضافة قطعة غيار
          </button>
        </div>
        <div className="overflow-x-auto p-2 sm:p-3">
          <table className="w-full min-w-[900px] border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className={thClass}>قطعة الغيار</th>
                <th className={thClass}>تاريخ التركيب</th>
                <th className={thClass}>المستهلك من العمر الافتراضي</th>
                <th className={thClass}>الفني القائم بالعمل</th>
                <th className={thClass}>الحالة</th>
                <th className={thClass}>إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {state.parts.map((part) => {
                const chip = partChip(part);
                return (
                  <tr
                    key={part.id}
                    className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/50"
                  >
                    <td className={`${tdClass} whitespace-normal font-black`}>{part.name}</td>
                    <td className={tdClass}>{fmtDate(part.installDate)}</td>
                    <td className="px-3 py-3.5">
                      <LifeBar part={part} />
                    </td>
                    <td className={`${tdClass} whitespace-normal`}>{part.technician}</td>
                    <td className="px-3 py-3.5">
                      <span
                        className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-black ${chip.className}`}
                      >
                        {chip.label}
                      </span>
                      {part.status === 'replaced' && part.replacedDate && (
                        <span className="mt-1 block text-xs font-bold text-slate-400 dark:text-slate-500">
                          يوم {fmtDate(part.replacedDate)}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3">{partActions(part)}</td>
                  </tr>
                );
              })}
              {state.parts.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-base font-bold text-slate-500 dark:text-slate-400"
                  >
                    لسه ما سجلتش أي قطعة غيار. اضغط «إضافة قطعة غيار» وابدأ.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* كروت قطع الغيار — موبايل */}
      <div className="space-y-3 md:hidden">
        <div className="flex items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-lg font-black text-slate-900 dark:text-white">
            <Wrench className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            سجل استهلاك قطع الغيار
          </h3>
          <button
            type="button"
            onClick={openAddPart}
            className="flex min-h-11 items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-sm font-black text-white transition hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            إضافة قطعة
          </button>
        </div>
        {state.parts.map((part) => {
          const chip = partChip(part);
          return (
            <Card key={part.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 text-base font-black text-slate-900 dark:text-white">
                  {part.name}
                </p>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-black ${chip.className}`}
                >
                  {chip.label}
                </span>
              </div>
              <div className="mt-3">
                <LifeBar part={part} />
              </div>
              <p className="mt-2.5 text-sm font-bold text-slate-500 dark:text-slate-400">
                اتركبت يوم {fmtDate(part.installDate)} · الفني: {part.technician}
                {part.status === 'replaced' && part.replacedDate
                  ? ` · اتبدلت يوم ${fmtDate(part.replacedDate)}`
                  : ''}
              </p>
              <div className="mt-3">{partActions(part)}</div>
            </Card>
          );
        })}
        {state.parts.length === 0 && (
          <Card className="p-8 text-center text-base font-bold text-slate-500 dark:text-slate-400">
            لسه ما سجلتش أي قطعة غيار.
          </Card>
        )}
      </div>

      {/* تحليل توقفات التشغيل + الصيانة الدورية */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center gap-2.5">
            <Timer className="h-5 w-5 text-red-600 dark:text-red-400" />
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              تحليل توقفات التشغيل هذا الشهر
            </h3>
          </div>
          <p className="mt-1 text-sm font-semibold text-slate-500 dark:text-slate-400">
            شامل التوقفات اللي اتسجلت في صفحة الليزر الشهر ده.
          </p>
          <div className="mt-5 space-y-5">
            {downtime.rows.map((row) => (
              <div key={row.reason}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-base font-black text-slate-800 dark:text-slate-100">
                    {row.reason}
                  </p>
                  <p className="text-base font-black text-slate-900 dark:text-white">
                    {fmtNum(round1(row.percent))}%
                    <span className="ms-2 text-sm font-bold text-slate-500 dark:text-slate-400">
                      ({fmtNum(round1(row.hours))} ساعة)
                    </span>
                  </p>
                </div>
                <div className="mt-2 h-4 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full ${downtimeColors[row.reason] ?? 'bg-slate-500'}`}
                    style={{ width: `${(row.hours / maxDowntimeHours) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-5 rounded-2xl bg-slate-50 px-4 py-3 text-base font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            إجمالي التوقف: <strong>{hoursLabel(round1(downtime.total))}</strong> الشهر ده.
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ListChecks className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                جدول الصيانة الدورية
              </h3>
            </div>
            <button
              type="button"
              onClick={openAddSchedule}
              className="flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-base font-black text-white transition hover:bg-blue-700"
            >
              <Plus className="h-5 w-5" />
              إضافة بند صيانة
            </button>
          </div>
          <ul className="mt-5 space-y-4">
            {state.schedule.map((item) => {
              const urgent = item.progressPercent >= 90;
              return (
                <li
                  key={item.id}
                  className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-base font-black text-slate-900 dark:text-white">
                      {item.name}
                    </p>
                    <span className="rounded-full bg-blue-100 px-2.5 py-1 text-xs font-black text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                      {item.frequency}
                    </span>
                  </div>
                  <div className="mt-3 h-3.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full ${
                        urgent
                          ? 'bg-red-500 dark:bg-red-400'
                          : item.progressPercent >= 70
                            ? 'bg-amber-500 dark:bg-amber-400'
                            : 'bg-emerald-500 dark:bg-emerald-400'
                      }`}
                      style={{ width: `${Math.min(100, item.progressPercent)}%` }}
                    />
                  </div>
                  <p className="mt-2 text-sm font-bold text-slate-600 dark:text-slate-300">
                    وصلنا {fmtNum(round1(item.progressPercent))}% من الميعاد —{' '}
                    {urgent ? (
                      <span className="font-black text-red-600 dark:text-red-400">
                        مطلوب فحص فوري
                      </span>
                    ) : (
                      <>متبقي {hoursLabel(item.hoursRemaining)} تشغيل</>
                    )}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => markScheduleDone(item)}
                      disabled={busy}
                      className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-base font-black text-white transition hover:bg-emerald-700 disabled:opacity-40"
                    >
                      <CircleCheck className="h-5 w-5" />
                      تمت الصيانة
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({ kind: 'schedule', id: item.id, label: item.name })
                      }
                      aria-label="حذف بند الصيانة"
                      className="flex min-h-11 items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-sm font-bold text-red-600 transition hover:border-red-400 hover:bg-red-50 dark:border-red-900 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950"
                    >
                      <Trash2 className="h-4 w-4" />
                      حذف
                    </button>
                  </div>
                </li>
              );
            })}
            {state.schedule.length === 0 && (
              <li className="py-6 text-center text-base font-bold text-slate-500 dark:text-slate-400">
                ما فيش بنود صيانة دورية مسجلة.
              </li>
            )}
          </ul>
        </Card>
      </div>

      {/* سجل الصيانة */}
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <History className="h-5 w-5 text-slate-600 dark:text-slate-300" />
            <h3 className="text-lg font-black text-slate-900 dark:text-white">سجل الصيانة</h3>
          </div>
          <button
            type="button"
            onClick={openLogForm}
            className="flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-base font-black text-white transition hover:bg-blue-700"
          >
            <Plus className="h-5 w-5" />
            تسجيل صيانة
          </button>
        </div>
        <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
          {sortedLog.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
              <div className="min-w-0">
                <p className="text-base font-black text-slate-900 dark:text-white">
                  {entry.description}
                </p>
                <p className="mt-0.5 text-sm font-bold text-slate-500 dark:text-slate-400">
                  {fmtDate(entry.date)} · الفني: {entry.technician}
                  {entry.note ? ` · ${entry.note}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDeleteTarget({ kind: 'log', id: entry.id, label: entry.description })
                }
                aria-label="حذف من السجل"
                className="flex min-h-10 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-sm font-bold text-red-600 transition hover:border-red-400 hover:bg-red-50 dark:border-red-900 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950"
              >
                <Trash2 className="h-4 w-4" />
                حذف
              </button>
            </li>
          ))}
          {sortedLog.length === 0 && (
            <li className="py-8 text-center text-base font-bold text-slate-500 dark:text-slate-400">
              لسه ما فيش صيانة متسجلة في السجل.
            </li>
          )}
        </ul>
      </Card>

      {/* نافذة إضافة / تعديل قطعة غيار */}
      <Modal
        open={partFormOpen}
        title={editingPartId ? 'تعديل قطعة الغيار' : 'إضافة قطعة غيار'}
        onClose={() => setPartFormOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={savePart}
              className="min-h-12 flex-1 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white transition hover:bg-blue-700"
            >
              {editingPartId ? 'حفظ التعديل' : 'تسجيل القطعة'}
            </button>
            <button
              type="button"
              onClick={() => setPartFormOpen(false)}
              className="min-h-12 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-base font-black text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              إلغاء
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="اسم قطعة الغيار">
            <TextInput
              value={partName}
              onChange={(e) => setPartName(e.target.value)}
              placeholder="مثال: عدسة ليزر 2 بوصة (Focus Lens)"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field
              label="العمر الافتراضي (ساعة تشغيل)"
              hint="سيبه فاضي لو صيانة دورية مستمرة زي مواد التنظيف"
            >
              <NumberInput
                value={partLife}
                onChange={(e) => setPartLife(e.target.value)}
                placeholder="150"
              />
            </Field>
            <Field label="المستهلك حاليًا (ساعة)">
              <NumberInput
                value={partConsumed}
                onChange={(e) => setPartConsumed(e.target.value)}
                placeholder="0"
              />
            </Field>
          </div>
          <Field label="الفني القائم بالعمل">
            <TextInput
              value={partTechnician}
              onChange={(e) => setPartTechnician(e.target.value)}
              placeholder="اسم الفني"
            />
          </Field>
          <Field label="تاريخ التركيب">
            <DateInput value={partInstallDate} onChange={(e) => setPartInstallDate(e.target.value)} />
          </Field>
          {partLife.trim() !== '' && Number(partLife) > 0 && (
            <SummaryBox>
              <p>
                متبقي من عمر القطعة:{' '}
                <strong>
                  {hoursLabel(Math.max(0, Number(partLife) - (Number(partConsumed) || 0)))}
                </strong>
              </p>
            </SummaryBox>
          )}
          <FormError message={partError} />
        </div>
      </Modal>

      {/* نافذة إضافة بند صيانة دورية */}
      <Modal
        open={scheduleFormOpen}
        title="إضافة بند صيانة دورية"
        onClose={() => setScheduleFormOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={saveSchedule}
              className="min-h-12 flex-1 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white transition hover:bg-blue-700"
            >
              إضافة البند
            </button>
            <button
              type="button"
              onClick={() => setScheduleFormOpen(false)}
              className="min-h-12 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-base font-black text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              إلغاء
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="اسم بند الصيانة">
            <TextInput
              value={scheduleName}
              onChange={(e) => setScheduleName(e.target.value)}
              placeholder="مثال: تنظيف العدسات والمرايا"
            />
          </Field>
          <Field label="كل قد إيه؟">
            <TextInput
              value={scheduleFrequency}
              onChange={(e) => setScheduleFrequency(e.target.value)}
              placeholder="مثال: يومي / أسبوعي / كل 100 ساعة"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="النسبة الحالية (%)" hint="وصلنا لكام في المية من الميعاد">
              <NumberInput
                value={scheduleProgress}
                onChange={(e) => setScheduleProgress(e.target.value)}
                placeholder="0"
              />
            </Field>
            <Field label="ساعات التشغيل بين كل مرة" hint="عشان نحسب المتبقي على الميعاد">
              <NumberInput
                value={scheduleInterval}
                onChange={(e) => setScheduleInterval(e.target.value)}
                placeholder="40"
              />
            </Field>
          </div>
          <FormError message={scheduleError} />
        </div>
      </Modal>

      {/* نافذة تسجيل صيانة */}
      <Modal
        open={logFormOpen}
        title="تسجيل صيانة"
        onClose={() => setLogFormOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={saveLog}
              className="min-h-12 flex-1 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white transition hover:bg-blue-700"
            >
              تسجيل في السجل
            </button>
            <button
              type="button"
              onClick={() => setLogFormOpen(false)}
              className="min-h-12 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-base font-black text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              إلغاء
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="نوع الصيانة / الوصف">
            <TextInput
              value={logDescription}
              onChange={(e) => setLogDescription(e.target.value)}
              placeholder="مثال: تنظيف العدسات والمرايا"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="التاريخ">
              <DateInput value={logDate} onChange={(e) => setLogDate(e.target.value)} />
            </Field>
            <Field label="الفني">
              <TextInput
                value={logTechnician}
                onChange={(e) => setLogTechnician(e.target.value)}
                placeholder="اسم الفني"
              />
            </Field>
          </div>
          <Field label="ملاحظة (اختياري)">
            <TextInput
              value={logNote}
              onChange={(e) => setLogNote(e.target.value)}
              placeholder="أي ملاحظة مهمة عن الصيانة دي"
            />
          </Field>
          <FormError message={logError} />
        </div>
      </Modal>

      <ConfirmDialog
        open={replaceTarget !== null}
        message={`متأكد إنك بدّلت «${replaceTarget?.name ?? ''}» بقطعة جديدة؟ عدّاد عمرها هيبدأ من الصفر وتاريخ التركيب هيبقى النهاردة.`}
        confirmLabel="أيوه، استبدلت"
        onConfirm={confirmReplace}
        onCancel={() => setReplaceTarget(null)}
      />
      <ConfirmDialog
        open={deleteTarget !== null}
        message={`متأكد إنك عايز تحذف «${deleteTarget?.label ?? ''}»؟ الحذف ده مش هيترجع فيه.`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
      {toastNode}
    </div>
  );
}
