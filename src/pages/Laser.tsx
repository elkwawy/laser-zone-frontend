import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  CheckCircle2,
  ClipboardList,
  History,
  Pause,
  PencilLine,
  Play,
  Plus,
  Square,
  Timer,
} from 'lucide-react';
import Card from '../components/Card';
import ConfirmDialog from '../components/ConfirmDialog';
import { Field, FormError, NumberInput, SelectInput, TextInput } from '../components/FormFields';
import Modal from '../components/Modal';
import PageHeader from '../components/PageHeader';
import RowActions from '../components/RowActions';
import { useToast } from '../components/Toast';
import {
  pauseReasons,
  type CurrentJob,
  type LaserToday,
  type SessionRecord,
} from '../data/laser';
import { ApiError, api } from '../lib/api';
import { fmtNum } from '../lib/format';

const pad = (v: number) => String(v).padStart(2, '0');

/** ثواني → 01:24:15 */
function fmtClock(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** epoch → 09:15 */
function fmtTime(epoch: number) {
  const d = new Date(epoch);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const fmtMinutes = (m: number) => `${fmtNum(Math.round(m * 10) / 10)} دقيقة`;

export default function Laser() {
  const { showToast, toastNode } = useToast();

  // حالة النهاردة كلها من السيرفر: ماكينات + جلسات + توقفات + طلبيات للاختيار (من غير أسعار)
  const [data, setData] = useState<LaserToday | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // اختيارات الشاشة بس (مش بيانات): الماكينة المعروضة والطلبية المختارة قبل البدء
  const [selectedMachineId, setSelectedMachineId] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const today = await api.get<LaserToday>('/laser/today');
      setData(today);
      setLoadError(null);
      setNow(Date.now());
      return true;
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'حصلت مشكلة، جرّب تاني على مهلك.';
      setData((prev) => {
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
    void load();
  }, [load]);

  const machines = data?.machines ?? [];
  const machine =
    machines.find((m) => m.id === selectedMachineId) ?? machines[0] ?? { id: '', name: '—', current: null };
  const machineId = machine.id;
  // الشغلانة الحالية وحالة المؤقّت من السيرفر — تحديث الصفحة بيكمّل من نفس التوقيت
  const current: CurrentJob | null = machine.current ?? null;
  const running = current?.status === 'running';
  const paused = current?.status === 'paused';
  const orders = data?.orders ?? [];
  const orderById = useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders]);
  const selectedOrderId = current?.orderId ?? selectedOrder[machineId] ?? '';
  const selectedOrderObj = orderById.get(selectedOrderId);
  const serverDate = data?.date ?? '';

  // نبضة كل ثانية عشان المؤقّت ووقت التوقف يتحركوا قدام عين المستخدم
  const [now, setNow] = useState(() => Date.now());
  const currentKey = current ? `${machineId}:${current.status}:${current.startedAt ?? current.pauseStartedAt ?? ''}` : '';
  useEffect(() => {
    if (!currentKey) return;
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [currentKey]);

  // المؤقّت بيتحسب من توقيت البداية اللي على السيرفر، مش من لحظة فتح الصفحة
  const elapsedSeconds =
    running && current.startedAt ? Math.max(0, (now - current.startedAt) / 1000) : 0;
  const currentMinutes = elapsedSeconds / 60;
  const pauseElapsedMinutes =
    paused && current.pauseStartedAt ? Math.max(0, (now - current.pauseStartedAt) / 60000) : 0;

  const todaySessions = useMemo(
    () =>
      (data?.sessions ?? [])
        .filter((x) => x.machineId === machineId && x.date === serverDate)
        .sort((a, b) => a.startAt - b.startAt),
    [data, machineId, serverDate],
  );
  const todayPauses = useMemo(
    () => (data?.pauses ?? []).filter((x) => x.machineId === machineId && x.date === serverDate),
    [data, machineId, serverDate],
  );

  const recordedMachineMinutes = todaySessions.reduce((sum, x) => sum + x.minutes, 0);
  const machineDayMinutes = recordedMachineMinutes + (running ? currentMinutes : 0);
  const jobDayMinutes =
    todaySessions
      .filter((x) => x.orderId === selectedOrderId)
      .reduce((sum, x) => sum + x.minutes, 0) + (running ? currentMinutes : 0);
  const sessionsCount = todaySessions.length + (running ? 1 : 0);

  const pauseMinutesOf = (pause: (typeof todayPauses)[number]) =>
    Math.max(0, ((pause.endedAt ?? now) - pause.startedAt) / 60000);
  const downtimeMinutes = todayPauses.reduce((sum, pause) => sum + pauseMinutesOf(pause), 0);
  const downtimeByReason = useMemo(() => {
    const map = new Map<string, number>();
    for (const pause of todayPauses)
      map.set(pause.reason, (map.get(pause.reason) ?? 0) + pauseMinutesOf(pause));
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayPauses, now]);

  const finishedToday = (data?.finished ?? []).filter(
    (f) => f.machineId === machineId && f.date === serverDate,
  );

  // ---------- إجراءات الجلسة (كلها على السيرفر) ----------

  const [pauseMenuOpen, setPauseMenuOpen] = useState(false);
  const [pauseNote, setPauseNote] = useState('');
  const [finishOpen, setFinishOpen] = useState(false);
  const [addMachineOpen, setAddMachineOpen] = useState(false);
  const [newMachineName, setNewMachineName] = useState('');
  const [machineError, setMachineError] = useState<string | null>(null);
  const busyRef = useRef(false);

  /** تنفيذ إجراء على السيرفر: منع التكرار، تحديث الحالة بعده، وتوست عند الخطأ */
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

  function startSession() {
    if (!selectedOrderId) {
      showToast('اختار الطلبية الأول عشان تبدأ الشغل عليها');
      return;
    }
    void run(async () => {
      if (paused) await api.post('/laser/sessions/resume', { machineId });
      else await api.post('/laser/sessions/start', { machineId, orderId: selectedOrderId });
      await load();
      showToast(paused ? 'تمام، كمّلنا الشغل على نفس الشغلانة ▶' : 'بدأت الجلسة، بالتوفيق ▶');
    });
  }

  function pauseSession(reason: string) {
    if (!current || !running) return;
    const note = pauseNote.trim() || undefined;
    void run(async () => {
      const res = await api.post<{ session: SessionRecord }>('/laser/sessions/pause', {
        machineId,
        reason,
        note,
      });
      setPauseMenuOpen(false);
      setPauseNote('');
      await load();
      showToast(`وقّفنا مؤقتًا: ${reason}. الجلسة اتسجلت ${fmtMinutes(res.session.minutes)}`);
    });
  }

  function finishDay() {
    if (!current) return;
    const order = selectedOrderObj;
    void run(async () => {
      // السيرفر بيجمع دقايق اليوم وبيحدّث دقايق طلبية العميل جايب الخامة بنفسه
      const res = await api.post<{
        finished: { totalMinutes: number };
        order: { minutes?: number } | null;
      }>('/laser/sessions/finish-day', { machineId });
      setSelectedOrder((prev) => ({ ...prev, [machineId]: '' }));
      setFinishOpen(false);
      await load();
      if (order?.source === 'client') {
        showToast(
          `خلصنا شغلانة النهاردة: ${fmtMinutes(res.finished.totalMinutes)}. دقايق الطلبية الفعلية بقت ${fmtNum(res.order?.minutes ?? 0)} دقيقة واتحدثت في حساب العميل`,
        );
      } else {
        showToast(`خلصنا شغلانة النهاردة: ${fmtMinutes(res.finished.totalMinutes)} على الماكينة`);
      }
    });
  }

  function addMachine() {
    const name = newMachineName.trim();
    if (!name) {
      setMachineError('اكتب اسم الماكينة الأول، مثال: ماكينة الليزر رقم 2');
      return;
    }
    void run(async () => {
      const created = await api.post<{ id: string; name: string }>('/laser/machines', { name });
      setNewMachineName('');
      setMachineError(null);
      setAddMachineOpen(false);
      await load();
      setSelectedMachineId(created.id);
      showToast(`اتضافت «${name}» وبقت هي المختارة`);
    });
  }

  // ---------- إدخال يدوي ----------

  const [manualOrderId, setManualOrderId] = useState('');
  const [manualFrom, setManualFrom] = useState('09:00');
  const [manualTo, setManualTo] = useState('12:30');
  const [manualError, setManualError] = useState<string | null>(null);

  const manualMinutes = useMemo(() => {
    const [fh, fm] = manualFrom.split(':').map(Number);
    const [th, tm] = manualTo.split(':').map(Number);
    if ([fh, fm, th, tm].some((v) => Number.isNaN(v))) return null;
    return th * 60 + tm - (fh * 60 + fm);
  }, [manualFrom, manualTo]);

  function addManualSession() {
    if (!manualOrderId) {
      setManualError('اختار الطلبية اللي اشتغلت عليها الأول');
      return;
    }
    if (manualMinutes === null || manualMinutes <= 0) {
      setManualError('وقت النهاية لازم يكون بعد وقت البداية، راجع الساعات');
      return;
    }
    void run(async () => {
      await api.post('/laser/sessions/manual', {
        machineId,
        orderId: manualOrderId,
        startTime: manualFrom,
        endTime: manualTo,
      });
      setManualError(null);
      await load();
      showToast(`اتسجلت جلسة يدوية ${fmtMinutes(manualMinutes)}`);
    });
  }

  // ---------- تعديل / حذف جلسة مسجلة ----------

  const [editSession, setEditSession] = useState<SessionRecord | null>(null);
  const [editMinutes, setEditMinutes] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [deleteSession, setDeleteSession] = useState<SessionRecord | null>(null);

  function saveEditSession() {
    if (!editSession) return;
    const mins = Number(editMinutes);
    if (!mins || mins <= 0) {
      setEditError('اكتب عدد دقايق أكبر من صفر');
      return;
    }
    void run(async () => {
      await api.patch(`/laser/sessions/${editSession.id}`, { minutes: mins });
      setEditSession(null);
      setEditError(null);
      await load();
      showToast('اتعدلت دقايق الجلسة والإجماليات اتظبطت');
    });
  }

  function confirmDeleteSession() {
    if (!deleteSession) return;
    void run(async () => {
      await api.del(`/laser/sessions/${deleteSession.id}`);
      setDeleteSession(null);
      await load();
      showToast('اتحذفت الجلسة والإجماليات اتظبطت');
    });
  }

  const statusLine = running
    ? 'الماكينة تعمل حاليًا'
    : paused
      ? `متوقفة مؤقتًا — ${current.pauseReason ?? ''}${current.pauseNote ? ` (${current.pauseNote})` : ''}`
      : 'جاهزة للبدء';
  const statusColor = running
    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
    : paused
      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200';
  const statusDot = running ? 'bg-emerald-500' : paused ? 'bg-amber-500' : 'bg-slate-400';

  const finishMessage = (() => {
    if (!current || !selectedOrderObj) return '';
    const base = `دي آخر جلسة لشغلانة «${selectedOrderObj.clientName}» النهاردة؟ هنقفل اليوم عليها ونجمع دقايق جلساتها النهاردة: ${fmtMinutes(jobDayMinutes)}.`;
    if (selectedOrderObj.source === 'client') {
      return `${base} ولأن العميل جايب الخامة وبيتحاسب بالدقيقة، دقايق الطلبية الفعلية هتتحدث في حسابه والسعر المحسوب هيتظبط، والسعر النهائي المتفق عليه هيفضل زي ما هو.`;
    }
    return `${base} الخامة من المصنع، فحساب العميل وسعره مش هيتغيروا.`;
  })();

  if (loading && !data) {
    return (
      <div className="page-enter space-y-5">
        <PageHeader
          title="تتبع ماكينات الليزر"
          description="شغّل الجلسة على طلبية العميل، وقّف مؤقتًا بسبب واضح، وانهِ الشغلانة آخر اليوم. الدقايق بتتجمع لوحدها."
        />
        <Card className="p-8 text-center text-base font-bold text-slate-500 dark:text-slate-400">
          بنحمّل بيانات الماكينات وجلسات النهاردة…
        </Card>
        {toastNode}
      </div>
    );
  }

  if (loadError && !data) {
    return (
      <div className="page-enter space-y-5">
        <PageHeader
          title="تتبع ماكينات الليزر"
          description="شغّل الجلسة على طلبية العميل، وقّف مؤقتًا بسبب واضح، وانهِ الشغلانة آخر اليوم. الدقايق بتتجمع لوحدها."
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

  return (
    <div className="page-enter space-y-5">
      <PageHeader
        title="تتبع ماكينات الليزر"
        description="شغّل الجلسة على طلبية العميل، وقّف مؤقتًا بسبب واضح، وانهِ الشغلانة آخر اليوم. الدقايق بتتجمع لوحدها."
        action={
          <button
            type="button"
            onClick={() => setAddMachineOpen(true)}
            className="flex min-h-12 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base font-black text-slate-800 transition hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <Plus className="h-5 w-5" />
            إضافة ماكينة جديدة
          </button>
        }
      />

      {/* اختيار الماكينة والطلبية */}
      <Card className="p-4 sm:p-5">
        <div className="grid gap-4 md:grid-cols-2">
          <Field
            label="الماكينة"
            hint={running ? 'الماكينة شغالة دلوقتي، ما ينفعش تبدّلها غير لما توقّف أو تنهي اليوم' : undefined}
          >
            <SelectInput
              value={machineId}
              disabled={running}
              onChange={(e) => setSelectedMachineId(e.target.value)}
              aria-label="اختر الماكينة"
            >
              {machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                  {m.current?.status === 'running' ? ' (شغالة دلوقتي)' : ''}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field
            label="طلبية العميل اللي هنشتغل عليها"
            hint={
              current
                ? 'الشغلانة دي مقفولة لحد ما تنهي يومها، وبعدين تختار غيرها'
                : undefined
            }
          >
            <SelectInput
              value={selectedOrderId}
              disabled={!!current}
              onChange={(e) =>
                setSelectedOrder((prev) => ({ ...prev, [machineId]: e.target.value }))
              }
              aria-label="اختر الطلبية"
            >
              <option value="">— اختر الطلبية —</option>
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.clientName} — {o.details}
                </option>
              ))}
            </SelectInput>
          </Field>
        </div>
        {orders.length === 0 && (
          <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-base font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-200">
            مفيش طلبيات مسجلة لسه.{' '}
            <Link to="/customers" className="font-black underline">
              روح لصفحة حسابات العملاء وسجّل أول طلبية
            </Link>{' '}
            وبعدين ارجع شغّل الماكينة عليها.
          </p>
        )}
        {selectedOrderObj && (
          <p className="mt-4 flex flex-wrap items-center gap-2 text-base font-bold text-slate-700 dark:text-slate-200">
            <ClipboardList className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            الشغلانة: {selectedOrderObj.clientName} — {selectedOrderObj.details}
            <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-sm font-black text-blue-800 dark:bg-blue-950 dark:text-blue-200">
              {selectedOrderObj.source === 'client'
                ? 'خامة العميل — بيتحاسب بالدقيقة'
                : 'خامات من المصنع'}
            </span>
          </p>
        )}
      </Card>

      {/* المؤقّت والأزرار الكبيرة — أول حاجة على الموبايل */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-lg font-black text-slate-900 dark:text-white">
            <Timer className="h-6 w-6 text-blue-600 dark:text-blue-400" />
            جلسة العمل الحالية — {machine.name}
          </h3>
          <span
            className={`flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-black ${statusColor}`}
          >
            <span className={`h-2.5 w-2.5 rounded-full ${statusDot} ${running ? 'animate-pulse' : ''}`} />
            {statusLine}
          </span>
        </div>

        <div
          dir="ltr"
          className="mt-4 text-center font-mono text-5xl font-black tracking-normal sm:tracking-wider text-slate-900 dark:text-white sm:text-7xl"
          aria-label="مؤقّت الجلسة الحالية"
        >
          {fmtClock(elapsedSeconds)}
        </div>
        <p className="mt-1 text-center text-sm font-bold text-slate-500 dark:text-slate-400">
          ساعة : دقيقة : ثانية
          {paused && <> — واقفين من {fmtMinutes(pauseElapsedMinutes)}</>}
        </p>

        <div className="mt-5 grid grid-cols-1 gap-3 text-center sm:grid-cols-3">
          <div className="rounded-2xl bg-slate-50 px-3 py-3 dark:bg-slate-800">
            <p className="text-sm font-bold text-slate-500 dark:text-slate-400">دقايق الجلسة الحالية</p>
            <p className="mt-0.5 text-xl font-black text-slate-900 dark:text-white">
              {fmtMinutes(currentMinutes)}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 px-3 py-3 dark:bg-slate-800">
            <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
              إجمالي الشغلانة دي النهاردة
            </p>
            <p className="mt-0.5 text-xl font-black text-slate-900 dark:text-white">
              {fmtMinutes(jobDayMinutes)}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 px-3 py-3 dark:bg-slate-800">
            <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
              إجمالي الماكينة النهاردة
            </p>
            <p className="mt-0.5 text-xl font-black text-slate-900 dark:text-white">
              {fmtMinutes(machineDayMinutes)}
            </p>
          </div>
        </div>

        <div className="relative mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={startSession}
            disabled={running || busy || orders.length === 0 || !machineId}
            className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-lg font-black text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Play className="h-6 w-6" />
            {paused ? 'استئناف الشغل' : 'ابدأ الجلسة'}
          </button>
          <button
            type="button"
            onClick={() => setPauseMenuOpen((v) => !v)}
            disabled={!running || busy}
            aria-expanded={pauseMenuOpen}
            className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-amber-500 px-5 py-3.5 text-lg font-black text-white shadow-sm transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Pause className="h-6 w-6" />
            توقف مؤقت
          </button>
          <button
            type="button"
            onClick={() => setFinishOpen(true)}
            disabled={!current || busy}
            className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-red-600 px-5 py-3.5 text-lg font-black text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Square className="h-6 w-6" />
            إنهاء الشغلانة اليوم
          </button>

          {pauseMenuOpen && running && (
            <div className="absolute inset-x-0 top-full z-20 mt-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:left-auto sm:right-1/3 sm:w-80">
              <p className="px-1 pb-2 text-base font-black text-slate-800 dark:text-slate-100">
                وقّفت ليه؟ اختر السبب
              </p>
              <div className="space-y-1.5">
                {pauseReasons.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => pauseSession(reason)}
                    className="flex min-h-12 w-full items-center rounded-xl px-3.5 py-2.5 text-right text-base font-bold text-slate-800 transition hover:bg-amber-50 hover:text-amber-900 dark:text-slate-100 dark:hover:bg-amber-950"
                  >
                    {reason}
                  </button>
                ))}
              </div>
              <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-700">
                <TextInput
                  value={pauseNote}
                  onChange={(e) => setPauseNote(e.target.value)}
                  placeholder="ملحوظة قصيرة (اختياري) — اكتبها وبعدين اختر السبب"
                  aria-label="ملحوظة التوقف"
                />
              </div>
            </div>
          )}
        </div>
        <p className="mt-3 text-center text-sm font-semibold text-slate-500 dark:text-slate-400">
          دوس «إنهاء الشغلانة اليوم» بس لو دي آخر جلسة للشغلانة دي النهاردة، عشان نجمع دقايقها
          كلها.
        </p>
      </Card>

      <div className="grid items-start gap-5 xl:grid-cols-3">
        {/* سجل جلسات النهاردة */}
        <Card className="min-w-0 p-5 xl:col-span-2">
          <h3 className="flex items-center gap-2 text-lg font-black text-slate-900 dark:text-white">
            <History className="h-6 w-6 text-blue-600 dark:text-blue-400" />
            سجل جلسات النهاردة — {machine.name}
          </h3>
          {finishedToday.length > 0 && (
            <div className="mt-3 space-y-2">
              {finishedToday.map((f) => (
                <p
                  key={`${f.orderId}-${f.finishedAt}`}
                  className="flex flex-wrap items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-base font-bold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
                >
                  <CheckCircle2 className="h-5 w-5 shrink-0" />
                  شغلانة «{orderById.get(f.orderId)?.clientName ?? 'عميل'}» خلصت النهاردة بمجموع{' '}
                  {fmtMinutes(f.totalMinutes)}
                </p>
              ))}
            </div>
          )}
          {todaySessions.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 px-4 py-6 text-center text-base font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              لسه مفيش جلسات مسجلة النهاردة على الماكينة دي. اختر طلبية ودوس «ابدأ الجلسة».
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {todaySessions.map((s, i) => {
                const order = orderById.get(s.orderId);
                return (
                  <li key={s.id} className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:gap-3">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-base font-black text-blue-800 dark:bg-blue-950 dark:text-blue-200">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-black text-slate-900 dark:text-white">
                        {order?.clientName ?? 'طلبية محذوفة'}
                        <span className="font-bold text-slate-500 dark:text-slate-400">
                          {' '}
                          — {order?.details ?? ''}
                        </span>
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm font-bold text-slate-500 dark:text-slate-400">
                        <span dir="ltr">
                          {fmtTime(s.startAt)} – {fmtTime(s.endAt)}
                        </span>
                        <span className="text-slate-800 dark:text-slate-100">
                          ({fmtMinutes(s.minutes)})
                        </span>
                        {s.source === 'manual' && (
                          <span className="rounded-lg bg-violet-100 px-2 py-0.5 text-xs font-black text-violet-800 dark:bg-violet-950 dark:text-violet-300">
                            إدخال يدوي
                          </span>
                        )}
                        {s.pauseReason && (
                          <span className="rounded-lg bg-amber-100 px-2 py-0.5 text-xs font-black text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                            توقف: {s.pauseReason}
                            {s.pauseNote ? ` (${s.pauseNote})` : ''}
                          </span>
                        )}
                      </p>
                    </div>
                    </div>
                    <div className="flex justify-end">
                    <RowActions
                      onEdit={() => {
                        setEditSession(s);
                        setEditMinutes(String(Math.round(s.minutes * 10) / 10));
                        setEditError(null);
                      }}
                      onDelete={() => setDeleteSession(s)}
                    />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-4 border-t border-slate-200 pt-3 text-base font-black text-slate-900 dark:border-slate-800 dark:text-white">
            إجمالي دقايق الماكينة النهاردة: {fmtMinutes(machineDayMinutes)}
            {running && (
              <span className="font-bold text-emerald-700 dark:text-emerald-400">
                {' '}
                (وفيه جلسة شغالة دلوقتي)
              </span>
            )}
          </p>
        </Card>

        <div className="min-w-0 space-y-5">
          {/* إحصائيات اليوم */}
          <Card className="p-5">
            <h3 className="flex items-center gap-2 text-lg font-black text-slate-900 dark:text-white">
              <BarChart3 className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              إحصائيات الماكينة النهاردة
            </h3>
            <dl className="mt-4 space-y-3 text-base font-bold text-slate-700 dark:text-slate-200">
              <div className="flex items-center justify-between gap-3">
                <dt>دقايق التشغيل</dt>
                <dd className="text-lg font-black text-slate-900 dark:text-white">
                  {fmtMinutes(machineDayMinutes)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt>عدد الجلسات</dt>
                <dd className="text-lg font-black text-slate-900 dark:text-white">
                  {fmtNum(sessionsCount)} جلسة
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt>وقت التوقف</dt>
                <dd className="text-lg font-black text-amber-700 dark:text-amber-400">
                  {fmtMinutes(downtimeMinutes)}
                </dd>
              </div>
            </dl>
            {downtimeByReason.length > 0 && (
              <div className="mt-4 space-y-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
                <p className="text-sm font-black text-slate-500 dark:text-slate-400">
                  التوقف حسب السبب
                </p>
                {downtimeByReason.map(([reason, mins]) => (
                  <div key={reason}>
                    <div className="flex items-center justify-between gap-3 text-sm font-bold text-slate-700 dark:text-slate-200">
                      <span>{reason}</span>
                      <span>{fmtMinutes(mins)}</span>
                    </div>
                    <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-amber-500"
                        style={{
                          width: `${downtimeMinutes > 0 ? Math.max(4, (mins / downtimeMinutes) * 100) : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* إدخال يدوي */}
          <Card className="p-5">
            <h3 className="flex items-center gap-2 text-lg font-black text-slate-900 dark:text-white">
              <PencilLine className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              إدخال ساعات يدوي
            </h3>
            <p className="mt-1 text-sm font-semibold text-slate-500 dark:text-slate-400">
              لو ما تتبعتش الوقت لحظة بلحظة، اكتب اشتغلت من الساعة كام لكام وهنحسب الدقايق.
            </p>
            <div className="mt-4 space-y-4">
              <Field label="اختر الطلبية">
                <SelectInput
                  value={manualOrderId}
                  onChange={(e) => setManualOrderId(e.target.value)}
                  aria-label="طلبية الإدخال اليدوي"
                >
                  <option value="">— اختر الطلبية —</option>
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.clientName} — {o.details}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="من الساعة">
                  <TextInput
                    type="time"
                    value={manualFrom}
                    onChange={(e) => setManualFrom(e.target.value)}
                    aria-label="من الساعة"
                  />
                </Field>
                <Field label="إلى الساعة">
                  <TextInput
                    type="time"
                    value={manualTo}
                    onChange={(e) => setManualTo(e.target.value)}
                    aria-label="إلى الساعة"
                  />
                </Field>
              </div>
              <p className="rounded-xl bg-blue-50 px-4 py-3 text-base font-black text-blue-900 dark:bg-blue-950/60 dark:text-blue-100">
                {manualMinutes !== null && manualMinutes > 0
                  ? `عدد الدقايق: ${fmtMinutes(manualMinutes)}`
                  : 'عدد الدقايق هيظهر هنا لما تظبط الساعات'}
              </p>
              <FormError message={manualError} />
              <button
                type="button"
                onClick={addManualSession}
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-slate-800 px-5 py-3.5 text-lg font-black text-white transition hover:bg-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
              >
                <Plus className="h-6 w-6" />
                إضافة الجلسة اليدوية
              </button>
            </div>
          </Card>
        </div>
      </div>

      {/* إضافة ماكينة */}
      <Modal
        open={addMachineOpen}
        title="إضافة ماكينة جديدة"
        onClose={() => setAddMachineOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={addMachine}
              className="min-h-12 flex-1 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white transition hover:bg-blue-700"
            >
              إضافة الماكينة
            </button>
            <button
              type="button"
              onClick={() => setAddMachineOpen(false)}
              className="min-h-12 flex-1 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-base font-black text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              إلغاء
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="اسم الماكينة" hint="مثال: ماكينة الليزر رقم 2">
            <TextInput
              value={newMachineName}
              onChange={(e) => setNewMachineName(e.target.value)}
              placeholder="اكتب اسم الماكينة"
              autoFocus
            />
          </Field>
          <FormError message={machineError} />
        </div>
      </Modal>

      {/* تعديل دقايق جلسة */}
      <Modal
        open={!!editSession}
        title="تعديل دقايق الجلسة"
        onClose={() => setEditSession(null)}
        footer={
          <>
            <button
              type="button"
              onClick={saveEditSession}
              className="min-h-12 flex-1 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white transition hover:bg-blue-700"
            >
              حفظ التعديل
            </button>
            <button
              type="button"
              onClick={() => setEditSession(null)}
              className="min-h-12 flex-1 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-base font-black text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              إلغاء
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-base font-bold text-slate-700 dark:text-slate-200">
            جلسة «{editSession ? (orderById.get(editSession.orderId)?.clientName ?? '') : ''}» — لو
            الدقايق اتسجلت غلط، صلّحها هنا والإجماليات هتتظبط لوحدها.
          </p>
          <Field label="عدد الدقايق الصح">
            <NumberInput
              value={editMinutes}
              onChange={(e) => setEditMinutes(e.target.value)}
              step="0.5"
              autoFocus
            />
          </Field>
          <FormError message={editError} />
        </div>
      </Modal>

      <ConfirmDialog
        open={finishOpen}
        message={finishMessage}
        confirmLabel="أيوه، إنهاء اليوم"
        onConfirm={finishDay}
        onCancel={() => setFinishOpen(false)}
      />
      <ConfirmDialog
        open={!!deleteSession}
        message={
          deleteSession
            ? `متأكد إنك عايز تحذف جلسة «${orderById.get(deleteSession.orderId)?.clientName ?? ''}» اللي مدتها ${fmtMinutes(deleteSession.minutes)}؟ إجماليات النهاردة هتتظبط بعد الحذف.`
            : ''
        }
        onConfirm={confirmDeleteSession}
        onCancel={() => setDeleteSession(null)}
      />
      {toastNode}
    </div>
  );
}
