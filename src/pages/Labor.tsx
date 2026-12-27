import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Banknote,
  CalendarDays,
  CheckCircle2,
  Download,
  HandCoins,
  HardHat,
  Pencil,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import Card from '../components/Card';
import ConfirmDialog from '../components/ConfirmDialog';
import KpiCard from '../components/KpiCard';
import Modal from '../components/Modal';
import PageHeader from '../components/PageHeader';
import { useToast } from '../components/Toast';
import {
  BigChoice,
  ChoiceField,
  DateInput,
  Field,
  FormError,
  NumberInput,
  SummaryBox,
  TextInput,
} from '../components/FormFields';
import { useAuth } from '../auth/AuthContext';
import { downloadCsv, fmtDate, fmtMoney, fmtNum, todayISO } from '../lib/format';
import { ApiError, api } from '../lib/api';
import {
  currentRating,
  latestNote,
  monthlyWage,
  partnerShare,
  periodLabels,
  type Distribution,
  type DistributionPeriod,
  type LaborData,
  type Partner,
  type Worker,
} from '../data/labor';

type LaborTab = 'active' | 'archive' | 'partners';

const tabs: { value: LaborTab; label: string }[] = [
  { value: 'active', label: 'العمالة الحالية' },
  { value: 'archive', label: 'أرشيف العمالة السابقة' },
  { value: 'partners', label: 'الشركاء ونسب الأرباح' },
];

const thClass =
  'whitespace-nowrap px-3 py-3 text-right text-sm font-black text-slate-500 dark:text-slate-400';
const tdClass =
  'whitespace-nowrap px-3 py-3.5 text-[15px] font-bold text-slate-800 dark:text-slate-100';

const textareaClass =
  'min-h-24 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-bold text-slate-900 outline-none transition placeholder:font-semibold placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:ring-blue-900';

const primaryBtn =
  'flex min-h-12 items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white shadow-sm transition hover:bg-blue-700';
const outlineBtn =
  'flex min-h-12 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base font-black text-slate-700 transition hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';
const smallBtn =
  'flex min-h-10 items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-sm font-bold transition';
const smallNeutralBtn = `${smallBtn} border-slate-300 bg-white text-slate-700 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700`;
const smallAmberBtn = `${smallBtn} border-amber-300 bg-white text-amber-700 hover:border-amber-400 hover:bg-amber-50 dark:border-amber-900 dark:bg-slate-800 dark:text-amber-400 dark:hover:bg-amber-950`;
const smallRedBtn = `${smallBtn} border-red-200 bg-white text-red-600 hover:border-red-400 hover:bg-red-50 dark:border-red-900 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950`;
const modalSaveBtn =
  'min-h-12 flex-1 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white transition hover:bg-blue-700';
const modalCancelBtn =
  'min-h-12 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-base font-black text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200';

/** نجوم التقييم للعرض بس */
function StarsDisplay({ stars }: { stars: number }) {
  return (
    <span className="flex items-center gap-0.5" aria-label={`التقييم ${stars} من 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`h-5 w-5 ${
            n <= stars
              ? 'fill-amber-400 text-amber-400'
              : 'fill-slate-200 text-slate-200 dark:fill-slate-700 dark:text-slate-700'
          }`}
        />
      ))}
    </span>
  );
}

export default function Labor() {
  const { role } = useAuth();
  // الشريك يقدر يعمل كل حاجة، المحاسب للعرض وتجهيز التوزيعة بس
  const canEdit = role === 'partner';
  const isAccountant = role === 'accountant';

  const { showToast, toastNode } = useToast();

  // البيانات من الباك إند: عمال + شركاء + توزيعات + الجولة الحالية + الاقتراح
  const [data, setData] = useState<LaborData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [amountStr, setAmountStr] = useState('');
  const amountInitRef = useRef(false);
  const amountTimerRef = useRef<number | undefined>(undefined);

  const load = useCallback(async (): Promise<LaborData | null> => {
    try {
      const res = await api.get<{
        workers: LaborData['workers'];
        partners: {
          partners: LaborData['partners'];
          totalPercent: number;
          percentWarning: string | null;
        };
        distributions: LaborData['distributions'];
        round: LaborData['round'];
        suggested: LaborData['suggested'];
      }>('/labor');
      const flat: LaborData = {
        workers: res.workers,
        partners: res.partners.partners,
        totalPercent: res.partners.totalPercent,
        percentWarning: res.partners.percentWarning,
        distributions: res.distributions,
        round: res.round,
        suggested: res.suggested,
      };
      setData(flat);
      setLoadError(null);
      // خانة المبلغ بتتملي مرة واحدة بس عند أول جلب، عشان الكتابة ما تتخبطش
      if (!amountInitRef.current) {
        amountInitRef.current = true;
        setAmountStr(String(flat.round.amount ?? flat.suggested.suggested));
      }
      return flat;
    } catch (e) {
      setLoadError(
        e instanceof ApiError ? e.message : 'حصلت مشكلة واحنا بنجيب البيانات، جرّب تاني.',
      );
      return null;
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /** أي تعديل بيروح للسيرفر وبعدين نعيد الجلب، ولو فشل بنوري رسالة السيرفر */
  const run = useCallback(
    async (fn: () => Promise<void>, success?: string) => {
      try {
        await fn();
        await load();
        if (success) showToast(success);
        return true;
      } catch (e) {
        showToast(e instanceof ApiError ? e.message : 'حصلت مشكلة، جرّب تاني على مهلك.');
        void load();
        return false;
      }
    },
    [load, showToast],
  );

  const [tab, setTab] = useState<LaborTab>('active');

  // نموذج إضافة / تعديل عامل
  const [workerFormOpen, setWorkerFormOpen] = useState(false);
  const [editingWorkerId, setEditingWorkerId] = useState<string | null>(null);
  const [workerName, setWorkerName] = useState('');
  const [workerJob, setWorkerJob] = useState('');
  const [workerStart, setWorkerStart] = useState(todayISO());
  const [workerWage, setWorkerWage] = useState('');
  const [workerError, setWorkerError] = useState<string | null>(null);

  // تقييم عامل
  const [evalTarget, setEvalTarget] = useState<Worker | null>(null);
  const [evalStars, setEvalStars] = useState(0);
  const [evalNote, setEvalNote] = useState('');
  const [evalDate, setEvalDate] = useState(todayISO());
  const [evalError, setEvalError] = useState<string | null>(null);

  // أرشفة عامل (مشي من المصنع)
  const [archiveTarget, setArchiveTarget] = useState<Worker | null>(null);
  const [leaveDate, setLeaveDate] = useState(todayISO());
  const [leaveReason, setLeaveReason] = useState('');
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const [deleteWorkerTarget, setDeleteWorkerTarget] = useState<Worker | null>(null);

  // نموذج إضافة / تعديل شريك
  const [partnerFormOpen, setPartnerFormOpen] = useState(false);
  const [editingPartnerId, setEditingPartnerId] = useState<string | null>(null);
  const [partnerName, setPartnerName] = useState('');
  const [partnerPercent, setPartnerPercent] = useState('');
  const [partnerError, setPartnerError] = useState<string | null>(null);
  const [deletePartnerTarget, setDeletePartnerTarget] = useState<Partner | null>(null);

  // توزيعة الأرباح — الاقتراح بيتحسب في السيرفر على المحصّل فعليًا
  const suggestion = data?.suggested ?? {
    collected: 0,
    paidExpenses: 0,
    alreadyDistributed: 0,
    suggested: 0,
  };
  const [payTarget, setPayTarget] = useState<Partner | null>(null);
  const [newRoundOpen, setNewRoundOpen] = useState(false);
  const [deleteDistId, setDeleteDistId] = useState<string | null>(null);

  const partners = data?.partners ?? [];
  const activeWorkers = (data?.workers ?? []).filter((w) => !w.archived);
  const archivedWorkers = (data?.workers ?? []).filter((w) => w.archived);
  const weeklyTotal = activeWorkers.reduce((s, w) => s + w.weeklyWage, 0);
  const percentTotal = data?.totalPercent ?? 0;
  const percentOk = percentTotal === 100;

  const round = data?.round ?? { period: 'weekly' as DistributionPeriod, amount: null, paidPartnerIds: [] };
  const roundAmount = Number(amountStr) || 0;
  const roundStarted = round.paidPartnerIds.length > 0;
  const sortedDistributions = [...(data?.distributions ?? [])].sort((a, b) =>
    b.date.localeCompare(a.date),
  );

  // ---------- العمالة ----------

  function openAddWorker() {
    setEditingWorkerId(null);
    setWorkerName('');
    setWorkerJob('');
    setWorkerStart(todayISO());
    setWorkerWage('');
    setWorkerError(null);
    setWorkerFormOpen(true);
  }

  function openEditWorker(w: Worker) {
    setEditingWorkerId(w.id);
    setWorkerName(w.name);
    setWorkerJob(w.job);
    setWorkerStart(w.startDate);
    setWorkerWage(String(w.weeklyWage));
    setWorkerError(null);
    setWorkerFormOpen(true);
  }

  async function saveWorker() {
    const wage = Number(workerWage) || 0;
    if (!workerName.trim()) return setWorkerError('اكتب اسم العامل الأول.');
    if (!workerJob.trim()) return setWorkerError('اكتب وظيفة العامل أو تصنيفه.');
    if (!workerStart) return setWorkerError('اختار تاريخ بدء العمل.');
    if (wage <= 0) return setWorkerError('اكتب الأجر الأسبوعي برقم أكبر من صفر.');
    const body = {
      name: workerName.trim(),
      job: workerJob.trim(),
      startDate: workerStart,
      weeklyWage: wage,
    };
    const ok = await run(
      async () => {
        if (editingWorkerId) await api.patch(`/labor/workers/${editingWorkerId}`, body);
        else await api.post('/labor/workers', body);
      },
      editingWorkerId ? 'اتحفظ تعديل العامل' : 'اتضاف العامل للعمالة الحالية',
    );
    if (ok) setWorkerFormOpen(false);
  }

  function openEvaluate(w: Worker) {
    setEvalTarget(w);
    setEvalStars(currentRating(w));
    setEvalNote('');
    setEvalDate(todayISO());
    setEvalError(null);
  }

  async function saveEvaluation() {
    if (!evalTarget) return;
    if (evalStars < 1) return setEvalError('اختار عدد النجوم الأول، من نجمة لخمسة.');
    if (!evalNote.trim()) return setEvalError('اكتب ملاحظة صغيرة عن العامل.');
    if (!evalDate) return setEvalError('اختار تاريخ التقييم.');
    const ok = await run(
      async () => {
        await api.post(`/labor/workers/${evalTarget.id}/evaluations`, {
          date: evalDate,
          stars: evalStars,
          note: evalNote.trim(),
        });
      },
      `اتسجل تقييم ${evalTarget.name}`,
    );
    if (ok) setEvalTarget(null);
  }

  function openArchive(w: Worker) {
    setArchiveTarget(w);
    setLeaveDate(todayISO());
    setLeaveReason('');
    setArchiveError(null);
  }

  async function saveArchive() {
    if (!archiveTarget) return;
    if (!leaveDate) return setArchiveError('اختار تاريخ المغادرة.');
    const ok = await run(
      async () => {
        await api.post(`/labor/workers/${archiveTarget.id}/archive`, {
          leaveDate,
          leaveReason: leaveReason.trim(),
        });
      },
      'اتنقل العامل لأرشيف العمالة السابقة',
    );
    if (ok) setArchiveTarget(null);
  }

  function restoreWorker(w: Worker) {
    void run(async () => {
      await api.post(`/labor/workers/${w.id}/restore`);
    }, `رجع ${w.name} للعمالة الحالية`);
  }

  async function deleteWorker() {
    if (!deleteWorkerTarget) return;
    const ok = await run(async () => {
      await api.del(`/labor/workers/${deleteWorkerTarget.id}`);
    }, 'اتحذف العامل نهائيًا من الأرشيف');
    if (ok) setDeleteWorkerTarget(null);
  }

  function exportWorkersCsv() {
    const rows: (string | number)[][] = [
      ['الاسم', 'الوظيفة / التصنيف', 'الحالة', 'تاريخ بدء العمل', 'تاريخ المغادرة', 'الأجر الأسبوعي (ج.م)', 'الأجر الشهري (ج.م)', 'التقييم (من 5)', 'آخر ملاحظة من الشركاء'],
      ...(data?.workers ?? []).map((w) => [
        w.name,
        w.job,
        w.archived ? 'سابق (في الأرشيف)' : 'حالي',
        fmtDate(w.startDate),
        w.archived ? fmtDate(w.leaveDate) : '—',
        w.weeklyWage,
        monthlyWage(w),
        currentRating(w) > 0 ? currentRating(w) : 'لسه ما اتقيّمش',
        latestNote(w) || '—',
      ]),
    ];
    downloadCsv('كشف-العمالة-ليزر-زوم.csv', rows);
    showToast('نزل كشف العمالة، افتحه في إكسل');
  }

  // ---------- الشركاء ----------

  function openAddPartner() {
    setEditingPartnerId(null);
    setPartnerName('');
    setPartnerPercent('');
    setPartnerError(null);
    setPartnerFormOpen(true);
  }

  function openEditPartner(p: Partner) {
    setEditingPartnerId(p.id);
    setPartnerName(p.name);
    setPartnerPercent(String(p.percent));
    setPartnerError(null);
    setPartnerFormOpen(true);
  }

  async function savePartner() {
    const percent = Number(partnerPercent) || 0;
    if (!partnerName.trim()) return setPartnerError('اكتب اسم الشريك الأول.');
    if (percent <= 0 || percent > 100)
      return setPartnerError('النسبة لازم تبقى رقم أكبر من صفر ولحد 100.');
    const body = { name: partnerName.trim(), percent };
    const ok = await run(
      async () => {
        if (editingPartnerId) await api.patch(`/labor/partners/${editingPartnerId}`, body);
        else await api.post('/labor/partners', body);
      },
      editingPartnerId ? 'اتحفظ تعديل الشريك' : 'اتضاف الشريك',
    );
    if (ok) setPartnerFormOpen(false);
  }

  async function deletePartner() {
    if (!deletePartnerTarget) return;
    const ok = await run(async () => {
      await api.del(`/labor/partners/${deletePartnerTarget.id}`);
    }, 'اتحذف الشريك');
    if (ok) setDeletePartnerTarget(null);
  }

  // مجموع النسب بعد حفظ نموذج الشريك، عشان التحذير يبان قبل الحفظ
  const formPercentTotal =
    percentTotal -
    (editingPartnerId
      ? (partners.find((p) => p.id === editingPartnerId)?.percent ?? 0)
      : 0) +
    (Number(partnerPercent) || 0);

  // ---------- توزيعة الأرباح ----------

  function changePeriod(period: DistributionPeriod) {
    if (!canEdit) {
      showToast('تعديل التوزيعة للشركاء بس، إنت للعرض بس');
      return;
    }
    if (period === round.period) return;
    if (roundStarted) {
      showToast('الفترة ثابتة في التوزيعة دي، كمّلها أو ابدأ توزيعة جديدة');
      return;
    }
    // بنوري الاختيار على طول، والسيرفر بيأكد بعدها
    setData((prev) => (prev ? { ...prev, round: { ...prev.round, period } } : prev));
    void run(async () => {
      await api.put('/labor/round', { period });
    });
  }

  function changeAmount(value: string) {
    setAmountStr(value);
    if (!canEdit) return;
    const amount = value.trim() === '' ? null : Number(value) || 0;
    // بنحفظ بعد ما تخلص كتابة بشوية، عشان ما نبعتش طلب مع كل رقم
    window.clearTimeout(amountTimerRef.current);
    amountTimerRef.current = window.setTimeout(() => {
      void run(async () => {
        await api.put('/labor/round', { amount });
      });
    }, 600);
  }

  function useSuggestion() {
    changeAmount(String(suggestion.suggested));
    showToast('رجعنا المبلغ للاقتراح المحسوب');
  }

  async function confirmPayout() {
    if (!payTarget) return;
    const amount = partnerShare(roundAmount, payTarget.percent);
    const ok = await run(
      async () => {
        // بنثبت الجولة الأول، وبعدين نسجل الصرف ونأكده (التأكيد للشريك بس)
        await api.put('/labor/round', { period: round.period, amount: roundAmount });
        const dist = await api.post<Distribution>('/labor/distributions', {
          partnerId: payTarget.id,
          period: round.period,
          totalAmount: roundAmount,
          amount,
        });
        await api.post(`/labor/distributions/${dist.id}/confirm`);
      },
      `اتسجل صرف ${fmtMoney(amount)} لـ ${payTarget.name}`,
    );
    if (ok) setPayTarget(null);
  }

  async function startNewRound() {
    const ok = await run(async () => {
      await api.put('/labor/round', { amount: null, paidPartnerIds: [] });
    }, 'بدأنا توزيعة جديدة');
    if (!ok) return;
    const fresh = await load();
    if (fresh) setAmountStr(String(fresh.suggested.suggested));
    setNewRoundOpen(false);
  }

  async function deleteDistribution() {
    if (!deleteDistId) return;
    const ok = await run(async () => {
      await api.del(`/labor/distributions/${deleteDistId}`);
    }, 'اتحذف سجل الصرف');
    if (ok) setDeleteDistId(null);
  }

  // ---------- أزرار إجراءات العامل ----------

  function activeWorkerActions(w: Worker) {
    if (!canEdit) return null;
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => openEvaluate(w)} className={smallAmberBtn}>
          <Star className="h-4 w-4" />
          تقييم
        </button>
        <button type="button" onClick={() => openEditWorker(w)} className={smallNeutralBtn}>
          <Pencil className="h-4 w-4" />
          تعديل
        </button>
        <button type="button" onClick={() => openArchive(w)} className={smallRedBtn}>
          <Archive className="h-4 w-4" />
          أرشفة (مشي)
        </button>
      </div>
    );
  }

  function archivedWorkerActions(w: Worker) {
    if (!canEdit) return null;
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => restoreWorker(w)} className={smallNeutralBtn}>
          <RotateCcw className="h-4 w-4" />
          استرجاع
        </button>
        <button
          type="button"
          onClick={() => setDeleteWorkerTarget(w)}
          className={smallRedBtn}
        >
          <Trash2 className="h-4 w-4" />
          حذف نهائي
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="page-enter space-y-5">
        <PageHeader
          title="العمالة والشركاء"
          description="هنا عمال المصنع وأجورهم وتقييمهم، ونسب الشركاء وتوزيع الأرباح."
        />
        <Card className="p-8 text-center">
          {loadError ? (
            <>
              <p className="text-base font-bold text-slate-700 dark:text-slate-200">{loadError}</p>
              <button
                type="button"
                onClick={() => void load()}
                className={`${primaryBtn} mx-auto mt-4`}
              >
                حاول تاني
              </button>
            </>
          ) : (
            <p className="text-base font-bold text-slate-500 dark:text-slate-400">
              بنجهز البيانات...
            </p>
          )}
        </Card>
        {toastNode}
      </div>
    );
  }

  return (
    <div className="page-enter space-y-5">
      <PageHeader
        title="العمالة والشركاء"
        description="هنا عمال المصنع وأجورهم وتقييمهم، ونسب الشركاء وتوزيع الأرباح."
        action={
          <div className="flex flex-wrap gap-2.5">
            {canEdit && (
              <button type="button" onClick={openAddWorker} className={primaryBtn}>
                <Plus className="h-5 w-5" />
                إضافة عامل جديد
              </button>
            )}
            <button type="button" onClick={exportWorkersCsv} className={outlineBtn}>
              <Download className="h-5 w-5" />
              تصدير كشف العمالة
            </button>
          </div>
        }
      />

      {/* كروت الأرقام */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="إجمالي أجور العمالة أسبوعيًا"
          value={fmtNum(weeklyTotal)}
          unit="ج.م"
          subtitle="مجموع أجور العمال الحاليين كل أسبوع"
          icon={Wallet}
          iconClass="bg-blue-100 text-blue-600 dark:bg-blue-950 dark:text-blue-400"
        />
        <KpiCard
          title="إجمالي أجور العمالة شهريًا"
          value={fmtNum(weeklyTotal * 4)}
          unit="ج.م"
          subtitle="الأسبوعي × 4 أسابيع"
          icon={CalendarDays}
          iconClass="bg-violet-100 text-violet-600 dark:bg-violet-950 dark:text-violet-400"
        />
        <KpiCard
          title="عدد العمال النشطين"
          value={fmtNum(activeWorkers.length)}
          unit="عامل"
          subtitle={
            archivedWorkers.length > 0
              ? `و${archivedWorkers.length} في أرشيف العمالة السابقة`
              : 'كل العمالة شغالة حاليًا'
          }
          icon={HardHat}
          iconClass="bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400"
        />
        <KpiCard
          title="عدد الشركاء"
          value={fmtNum(partners.length)}
          unit="شريك"
          subtitle={percentOk ? 'مجموع النسب 100% تمام' : `مجموع النسب ${fmtNum(percentTotal)}% — لازم يبقى 100%`}
          icon={HandCoins}
          iconClass="bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400"
          badge={
            percentOk
              ? undefined
              : { text: 'محتاجة تظبيط', className: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' }
          }
        />
      </div>

      {isAccountant && (
        <Card className="border-blue-300 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-950/40">
          <p className="text-base font-bold leading-relaxed text-blue-900 dark:text-blue-100">
            إنت داخل كمحاسب: تقدر تشوف العمالة والشركاء وتوزيعة الأرباح بس،
            والتعديل وتجهيز التوزيعة واعتماد الصرف للشركاء بس.
          </p>
        </Card>
      )}

      {/* التبويبات */}
      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2">
          {tabs.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setTab(t.value)}
              aria-pressed={tab === t.value}
              className={`min-h-11 rounded-xl px-4 py-2 text-base font-black transition ${
                tab === t.value
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-blue-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {t.label}
              {t.value === 'active' && ` (${activeWorkers.length})`}
              {t.value === 'archive' && ` (${archivedWorkers.length})`}
              {t.value === 'partners' && ` (${partners.length})`}
            </button>
          ))}
        </div>
      </Card>

      {/* العمالة الحالية — كمبيوتر */}
      {tab === 'active' && (
        <>
          <Card className="hidden overflow-hidden md:block">
            <h3 className="px-5 pt-5 text-lg font-black text-slate-900 dark:text-white">
              العمالة الحالية (النشطة)
            </h3>
            <div className="overflow-x-auto p-2 sm:p-3">
              <table className="w-full min-w-[980px] border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className={thClass}>الاسم</th>
                    <th className={thClass}>الوظيفة / التصنيف</th>
                    <th className={thClass}>تاريخ بدء العمل</th>
                    <th className={thClass}>الأجر الأسبوعي</th>
                    <th className={thClass}>الأجر الشهري</th>
                    <th className={thClass}>التقييم</th>
                    <th className={thClass}>ملاحظات الشركاء</th>
                    {canEdit && <th className={thClass}>إجراءات</th>}
                  </tr>
                </thead>
                <tbody>
                  {activeWorkers.map((w) => (
                    <tr
                      key={w.id}
                      className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/50"
                    >
                      <td className={`${tdClass} whitespace-normal font-black`}>{w.name}</td>
                      <td className={`${tdClass} whitespace-normal`}>{w.job}</td>
                      <td className={tdClass}>{fmtDate(w.startDate)}</td>
                      <td className={`${tdClass} font-black`}>{fmtMoney(w.weeklyWage)}</td>
                      <td className={tdClass}>{fmtMoney(monthlyWage(w))}</td>
                      <td className="px-3 py-3.5">
                        {currentRating(w) > 0 ? (
                          <>
                            <StarsDisplay stars={currentRating(w)} />
                            <span className="mt-1 block text-xs font-bold text-slate-400 dark:text-slate-500">
                              اتقيّم {w.evaluations.length}{' '}
                              {w.evaluations.length === 1 ? 'مرة' : 'مرات'}
                            </span>
                          </>
                        ) : (
                          <span className="text-sm font-bold text-slate-400 dark:text-slate-500">
                            لسه ما اتقيّمش
                          </span>
                        )}
                      </td>
                      <td className="max-w-[260px] px-3 py-3.5 text-[15px] font-bold leading-relaxed text-slate-600 dark:text-slate-300">
                        {latestNote(w) || '—'}
                      </td>
                      {canEdit && <td className="px-3 py-3">{activeWorkerActions(w)}</td>}
                    </tr>
                  ))}
                  {activeWorkers.length === 0 && (
                    <tr>
                      <td
                        colSpan={canEdit ? 8 : 7}
                        className="px-4 py-10 text-center text-base font-bold text-slate-500 dark:text-slate-400"
                      >
                        ما فيش عمال حاليين. {canEdit ? 'دوس «إضافة عامل جديد» عشان تسجل أول عامل.' : ''}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {/* العمالة الحالية — موبايل */}
          <div className="space-y-3 md:hidden">
            {activeWorkers.map((w) => (
              <Card key={w.id} className="p-4">
                <p className="text-base font-black text-slate-900 dark:text-white">{w.name}</p>
                <p className="mt-0.5 text-sm font-bold text-slate-500 dark:text-slate-400">
                  {w.job} · بدء العمل {fmtDate(w.startDate)}
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  {currentRating(w) > 0 ? (
                    <>
                      <StarsDisplay stars={currentRating(w)} />
                      <span className="text-xs font-bold text-slate-400 dark:text-slate-500">
                        اتقيّم {w.evaluations.length}{' '}
                        {w.evaluations.length === 1 ? 'مرة' : 'مرات'}
                      </span>
                    </>
                  ) : (
                    <span className="text-sm font-bold text-slate-400 dark:text-slate-500">
                      لسه ما اتقيّمش
                    </span>
                  )}
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-center">
                  <div className="rounded-xl bg-slate-50 px-2 py-2 dark:bg-slate-800">
                    <dt className="text-xs font-bold text-slate-500 dark:text-slate-400">الأجر الأسبوعي</dt>
                    <dd className="text-base font-black text-slate-900 dark:text-white">
                      {fmtMoney(w.weeklyWage)}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-slate-50 px-2 py-2 dark:bg-slate-800">
                    <dt className="text-xs font-bold text-slate-500 dark:text-slate-400">الأجر الشهري</dt>
                    <dd className="text-base font-black text-slate-900 dark:text-white">
                      {fmtMoney(monthlyWage(w))}
                    </dd>
                  </div>
                </dl>
                {latestNote(w) && (
                  <p className="mt-2.5 text-sm font-bold leading-relaxed text-slate-500 dark:text-slate-400">
                    ملاحظة الشركاء: {latestNote(w)}
                  </p>
                )}
                {canEdit && <div className="mt-3">{activeWorkerActions(w)}</div>}
              </Card>
            ))}
            {activeWorkers.length === 0 && (
              <Card className="p-8 text-center text-base font-bold text-slate-500 dark:text-slate-400">
                ما فيش عمال حاليين. {canEdit ? 'دوس «إضافة عامل جديد» عشان تسجل أول عامل.' : ''}
              </Card>
            )}
          </div>
        </>
      )}

      {/* أرشيف العمالة السابقة — كمبيوتر */}
      {tab === 'archive' && (
        <>
          <Card className="hidden overflow-hidden md:block">
            <h3 className="px-5 pt-5 text-lg font-black text-slate-900 dark:text-white">
              أرشيف العمالة السابقة
            </h3>
            <p className="px-5 pt-1 text-sm font-semibold text-slate-500 dark:text-slate-400">
              دول العمال اللي مشيوا من المصنع، بياناتهم محفوظة هنا للرجوع لها.
            </p>
            <div className="overflow-x-auto p-2 sm:p-3">
              <table className="w-full min-w-[860px] border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className={thClass}>الاسم</th>
                    <th className={thClass}>الوظيفة / التصنيف</th>
                    <th className={thClass}>تاريخ بدء العمل</th>
                    <th className={thClass}>تاريخ المغادرة</th>
                    <th className={thClass}>سبب المغادرة</th>
                    <th className={thClass}>الأجر الأسبوعي</th>
                    {canEdit && <th className={thClass}>إجراءات</th>}
                  </tr>
                </thead>
                <tbody>
                  {archivedWorkers.map((w) => (
                    <tr
                      key={w.id}
                      className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/50"
                    >
                      <td className={`${tdClass} whitespace-normal font-black`}>{w.name}</td>
                      <td className={`${tdClass} whitespace-normal`}>{w.job}</td>
                      <td className={tdClass}>{fmtDate(w.startDate)}</td>
                      <td className={tdClass}>{fmtDate(w.leaveDate)}</td>
                      <td className="max-w-[240px] px-3 py-3.5 text-[15px] font-bold leading-relaxed text-slate-600 dark:text-slate-300">
                        {w.leaveReason || '—'}
                      </td>
                      <td className={tdClass}>{fmtMoney(w.weeklyWage)}</td>
                      {canEdit && <td className="px-3 py-3">{archivedWorkerActions(w)}</td>}
                    </tr>
                  ))}
                  {archivedWorkers.length === 0 && (
                    <tr>
                      <td
                        colSpan={canEdit ? 7 : 6}
                        className="px-4 py-10 text-center text-base font-bold text-slate-500 dark:text-slate-400"
                      >
                        الأرشيف فاضي، ما فيش عمال مشيوا لحد دلوقتي.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {/* أرشيف العمالة السابقة — موبايل */}
          <div className="space-y-3 md:hidden">
            {archivedWorkers.map((w) => (
              <Card key={w.id} className="p-4">
                <p className="text-base font-black text-slate-900 dark:text-white">{w.name}</p>
                <p className="mt-0.5 text-sm font-bold text-slate-500 dark:text-slate-400">{w.job}</p>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-center">
                  <div className="rounded-xl bg-slate-50 px-2 py-2 dark:bg-slate-800">
                    <dt className="text-xs font-bold text-slate-500 dark:text-slate-400">بدء العمل</dt>
                    <dd className="text-base font-black text-slate-900 dark:text-white">
                      {fmtDate(w.startDate)}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-slate-50 px-2 py-2 dark:bg-slate-800">
                    <dt className="text-xs font-bold text-slate-500 dark:text-slate-400">المغادرة</dt>
                    <dd className="text-base font-black text-slate-900 dark:text-white">
                      {fmtDate(w.leaveDate)}
                    </dd>
                  </div>
                </dl>
                <p className="mt-2.5 text-sm font-bold text-slate-500 dark:text-slate-400">
                  الأجر الأسبوعي كان {fmtMoney(w.weeklyWage)}
                  {w.leaveReason ? ` · سبب المغادرة: ${w.leaveReason}` : ''}
                </p>
                {canEdit && <div className="mt-3">{archivedWorkerActions(w)}</div>}
              </Card>
            ))}
            {archivedWorkers.length === 0 && (
              <Card className="p-8 text-center text-base font-bold text-slate-500 dark:text-slate-400">
                الأرشيف فاضي، ما فيش عمال مشيوا لحد دلوقتي.
              </Card>
            )}
          </div>
        </>
      )}

      {/* الشركاء ونسب الأرباح */}
      {tab === 'partners' && (
        <>
          {!percentOk && (
            <Card className="border-red-300 bg-red-50 p-5 dark:border-red-900 dark:bg-red-950/40">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400">
                  <AlertTriangle className="h-6 w-6" />
                </span>
                <div>
                  <p className="text-lg font-black text-red-700 dark:text-red-300">
                    مجموع النسب لازم يبقى 100%، دلوقتي {fmtNum(percentTotal)}%
                  </p>
                  <p className="mt-1 text-base font-bold leading-relaxed text-red-600 dark:text-red-400">
                    ظبّط نسب الشركاء من زرار «تعديل» جنب كل شريك لحد ما المجموع يبقى 100% بالظبط،
                    عشان توزيعة الأرباح تطلع مظبوطة.
                  </p>
                </div>
              </div>
            </Card>
          )}

          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
              <div className="flex items-center gap-2.5">
                <Users className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  الشركاء ونسب الأرباح
                </h3>
              </div>
              {canEdit && (
                <button type="button" onClick={openAddPartner} className={primaryBtn}>
                  <Plus className="h-5 w-5" />
                  إضافة شريك
                </button>
              )}
            </div>

            {/* جدول الشركاء — كمبيوتر */}
            <div className="hidden overflow-x-auto p-2 sm:p-3 md:block">
              <table className="w-full min-w-[640px] border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className={thClass}>الاسم</th>
                    <th className={thClass}>النسبة %</th>
                    <th className={thClass}>نصيبه من مبلغ التوزيع الحالي</th>
                    {canEdit && <th className={thClass}>إجراءات</th>}
                  </tr>
                </thead>
                <tbody>
                  {partners.map((p) => (
                    <tr
                      key={p.id}
                      className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/50"
                    >
                      <td className={`${tdClass} whitespace-normal font-black`}>{p.name}</td>
                      <td className={`${tdClass} font-black`}>{fmtNum(p.percent)}%</td>
                      <td className={`${tdClass} font-black text-emerald-600 dark:text-emerald-400`}>
                        {fmtMoney(partnerShare(roundAmount, p.percent))}
                      </td>
                      {canEdit && (
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditPartner(p)}
                              className={smallNeutralBtn}
                            >
                              <Pencil className="h-4 w-4" />
                              تعديل
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletePartnerTarget(p)}
                              className={smallRedBtn}
                            >
                              <Trash2 className="h-4 w-4" />
                              حذف
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                  {partners.length === 0 && (
                    <tr>
                      <td
                        colSpan={canEdit ? 4 : 3}
                        className="px-4 py-10 text-center text-base font-bold text-slate-500 dark:text-slate-400"
                      >
                        ما فيش شركاء مسجلين لحد دلوقتي.
                      </td>
                    </tr>
                  )}
                  {partners.length > 0 && (
                    <tr className="bg-slate-50 dark:bg-slate-800/50">
                      <td className={`${tdClass} font-black`}>المجموع</td>
                      <td
                        className={`${tdClass} font-black ${percentOk ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}
                      >
                        {fmtNum(percentTotal)}%
                      </td>
                      <td className={`${tdClass} font-black`}>
                        {fmtMoney(partnerShare(roundAmount, percentTotal))}
                      </td>
                      {canEdit && <td className="px-3 py-3" />}
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* كروت الشركاء — موبايل */}
            <div className="space-y-3 p-4 md:hidden">
              {partners.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <p className="text-base font-black text-slate-900 dark:text-white">{p.name}</p>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-center">
                    <div className="rounded-xl bg-slate-50 px-2 py-2 dark:bg-slate-800">
                      <dt className="text-xs font-bold text-slate-500 dark:text-slate-400">النسبة</dt>
                      <dd className="text-base font-black text-slate-900 dark:text-white">
                        {fmtNum(p.percent)}%
                      </dd>
                    </div>
                    <div className="rounded-xl bg-emerald-50 px-2 py-2 dark:bg-emerald-950/50">
                      <dt className="text-xs font-bold text-slate-500 dark:text-slate-400">
                        نصيبه من التوزيع الحالي
                      </dt>
                      <dd className="text-base font-black text-emerald-700 dark:text-emerald-300">
                        {fmtMoney(partnerShare(roundAmount, p.percent))}
                      </dd>
                    </div>
                  </dl>
                  {canEdit && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditPartner(p)}
                        className={smallNeutralBtn}
                      >
                        <Pencil className="h-4 w-4" />
                        تعديل
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletePartnerTarget(p)}
                        className={smallRedBtn}
                      >
                        <Trash2 className="h-4 w-4" />
                        حذف
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {partners.length === 0 && (
                <p className="py-6 text-center text-base font-bold text-slate-500 dark:text-slate-400">
                  ما فيش شركاء مسجلين لحد دلوقتي.
                </p>
              )}
              {partners.length > 0 && (
                <p
                  className={`text-center text-base font-black ${percentOk ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}
                >
                  مجموع النسب: {fmtNum(percentTotal)}%
                </p>
              )}
            </div>
          </Card>

          {/* توزيعة الأرباح */}
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <HandCoins className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  توزيعة الأرباح على الشركاء
                </h3>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setNewRoundOpen(true)}
                  className={outlineBtn}
                >
                  <RotateCcw className="h-5 w-5" />
                  توزيعة جديدة
                </button>
              )}
            </div>
            <p className="mt-1.5 text-sm font-semibold leading-relaxed text-slate-500 dark:text-slate-400">
              التوزيع على الفلوس اللي دخلت المصنع فعلًا واتحصّلت، مش على اللي لسه بره عند العملاء.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
              <ChoiceField label="فترة التوزيع">
                <BigChoice
                  value={round.period}
                  onChange={changePeriod}
                  options={[
                    { value: 'weekly', label: 'أسبوعي', hint: 'توزيعة كل أسبوع' },
                    { value: 'monthly', label: 'شهري', hint: 'توزيعة كل شهر' },
                  ]}
                />
              </ChoiceField>
              <Field
                label="المبلغ القابل للتوزيع (ج.م)"
                hint="ده اقتراح: المحصل من العملاء ناقص المصروفات المدفوعة، عدّله زي ما تحب"
              >
                <NumberInput
                  value={amountStr}
                  onChange={(e) => changeAmount(e.target.value)}
                  placeholder="0"
                  disabled={!canEdit || roundStarted}
                  aria-label="المبلغ القابل للتوزيع"
                />
              </Field>
            </div>

            <div className="mt-4">
              <SummaryBox>
                <p>
                  المحصل من العملاء {fmtMoney(suggestion.collected)} − المصروفات المدفوعة{' '}
                  {fmtMoney(suggestion.paidExpenses)} − اللي اتوزع قبل كده{' '}
                  {fmtMoney(suggestion.alreadyDistributed)} = الاقتراح{' '}
                  <span className="font-black">{fmtMoney(suggestion.suggested)}</span>
                </p>
                {roundAmount !== suggestion.suggested && !roundStarted && (
                  <button
                    type="button"
                    onClick={useSuggestion}
                    className="mt-1 font-black text-blue-700 underline underline-offset-4 hover:text-blue-900 dark:text-blue-300 dark:hover:text-blue-100"
                  >
                    رجّع المبلغ للاقتراح المحسوب
                  </button>
                )}
                {roundStarted && (
                  <p>
                    فيه شريك قبض في التوزيعة دي خلاص، فالمبلغ والفترة ثابتين لحد ما تكمّلها
                    أو تبدأ «توزيعة جديدة».
                  </p>
                )}
              </SummaryBox>
            </div>

            {/* نصيب كل شريك وتأكيد الصرف */}
            <ul className="mt-4 space-y-3">
              {partners.map((p) => {
                const paid = round.paidPartnerIds.includes(p.id);
                const share = partnerShare(roundAmount, p.percent);
                return (
                  <li
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 px-4 py-3.5 dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <p className="text-base font-black text-slate-900 dark:text-white">
                        {p.name}
                        <span className="ms-2 text-sm font-bold text-slate-500 dark:text-slate-400">
                          نسبته {fmtNum(p.percent)}%
                        </span>
                      </p>
                      <p className="mt-0.5 text-lg font-black text-emerald-600 dark:text-emerald-400">
                        {fmtMoney(share)}
                      </p>
                    </div>
                    {paid ? (
                      <span className="flex min-h-12 items-center gap-2 rounded-xl bg-emerald-100 px-4 py-2.5 text-base font-black text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                        <CheckCircle2 className="h-5 w-5" />
                        اتصرف واتسجل
                      </span>
                    ) : (
                      <div className="flex flex-col items-stretch gap-1.5">
                        <button
                          type="button"
                          disabled={!canEdit || roundAmount <= 0}
                          onClick={() => setPayTarget(p)}
                          className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-base font-black text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 dark:disabled:bg-slate-700 dark:disabled:text-slate-400"
                        >
                          <Banknote className="h-5 w-5" />
                          تأكيد الصرف
                        </button>
                        {isAccountant && (
                          <span className="text-center text-sm font-bold text-slate-500 dark:text-slate-400">
                            اعتماد الصرف للشركاء بس
                          </span>
                        )}
                        {canEdit && roundAmount <= 0 && (
                          <span className="text-center text-sm font-bold text-slate-500 dark:text-slate-400">
                            اكتب مبلغ التوزيع الأول
                          </span>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
              {partners.length === 0 && (
                <li className="py-4 text-center text-base font-bold text-slate-500 dark:text-slate-400">
                  سجّل الشركاء الأول عشان تقدر توزع الأرباح.
                </li>
              )}
            </ul>
          </Card>

          {/* سجل التوزيعات */}
          <Card className="overflow-hidden">
            <h3 className="px-5 pt-5 text-lg font-black text-slate-900 dark:text-white">
              سجل صرف التوزيعات
            </h3>
            <div className="hidden overflow-x-auto p-2 sm:p-3 md:block">
              <table className="w-full min-w-[720px] border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className={thClass}>التاريخ</th>
                    <th className={thClass}>الفترة</th>
                    <th className={thClass}>الشريك</th>
                    <th className={thClass}>المبلغ اللي قبضه</th>
                    <th className={thClass}>إجمالي التوزيعة</th>
                    <th className={thClass}>أكّد الصرف</th>
                    {canEdit && <th className={thClass}>إجراءات</th>}
                  </tr>
                </thead>
                <tbody>
                  {sortedDistributions.map((d) => (
                    <tr
                      key={d.id}
                      className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/50"
                    >
                      <td className={tdClass}>{fmtDate(d.date)}</td>
                      <td className={tdClass}>{periodLabels[d.period]}</td>
                      <td className={`${tdClass} whitespace-normal font-black`}>{d.partnerName}</td>
                      <td className={`${tdClass} font-black text-emerald-600 dark:text-emerald-400`}>
                        {fmtMoney(d.amount)}
                      </td>
                      <td className={tdClass}>{fmtMoney(d.totalAmount)}</td>
                      <td className={`${tdClass} whitespace-normal`}>{d.confirmedBy ?? '—'}</td>
                      {canEdit && (
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            onClick={() => setDeleteDistId(d.id)}
                            className={smallRedBtn}
                          >
                            <Trash2 className="h-4 w-4" />
                            حذف
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {sortedDistributions.length === 0 && (
                    <tr>
                      <td
                        colSpan={canEdit ? 7 : 6}
                        className="px-4 py-10 text-center text-base font-bold text-slate-500 dark:text-slate-400"
                      >
                        لسه ما اتصرفتش أي توزيعة. أول صرف هيتسجل هنا.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="space-y-3 p-4 md:hidden">
              {sortedDistributions.map((d) => (
                <div
                  key={d.id}
                  className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-base font-black text-slate-900 dark:text-white">
                        {d.partnerName}
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-slate-500 dark:text-slate-400">
                        {fmtDate(d.date)} · توزيعة {periodLabels[d.period]} · أكّد الصرف {d.confirmedBy ?? '—'}
                      </p>
                    </div>
                    <p className="shrink-0 text-base font-black text-emerald-600 dark:text-emerald-400">
                      {fmtMoney(d.amount)}
                    </p>
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-slate-500 dark:text-slate-400">
                    من إجمالي توزيعة {fmtMoney(d.totalAmount)}
                  </p>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setDeleteDistId(d.id)}
                      className={`${smallRedBtn} mt-3`}
                    >
                      <Trash2 className="h-4 w-4" />
                      حذف السجل
                    </button>
                  )}
                </div>
              ))}
              {sortedDistributions.length === 0 && (
                <p className="py-6 text-center text-base font-bold text-slate-500 dark:text-slate-400">
                  لسه ما اتصرفتش أي توزيعة. أول صرف هيتسجل هنا.
                </p>
              )}
            </div>
          </Card>
        </>
      )}

      {/* إضافة / تعديل عامل */}
      <Modal
        open={workerFormOpen}
        title={editingWorkerId ? 'تعديل بيانات العامل' : 'إضافة عامل جديد'}
        onClose={() => setWorkerFormOpen(false)}
        footer={
          <>
            <button type="button" onClick={saveWorker} className={modalSaveBtn}>
              {editingWorkerId ? 'حفظ التعديل' : 'تسجيل العامل'}
            </button>
            <button
              type="button"
              onClick={() => setWorkerFormOpen(false)}
              className={modalCancelBtn}
            >
              إلغاء
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="اسم العامل">
            <TextInput
              value={workerName}
              onChange={(e) => setWorkerName(e.target.value)}
              placeholder="مثال: أحمد جابر الصاوي"
            />
          </Field>
          <Field label="الوظيفة / التصنيف">
            <TextInput
              value={workerJob}
              onChange={(e) => setWorkerJob(e.target.value)}
              placeholder="مثال: فني ماكينة ليزر أساسي"
            />
          </Field>
          <Field label="تاريخ بدء العمل">
            <DateInput value={workerStart} onChange={(e) => setWorkerStart(e.target.value)} />
          </Field>
          <Field label="الأجر الأسبوعي (ج.م)">
            <NumberInput
              value={workerWage}
              onChange={(e) => setWorkerWage(e.target.value)}
              placeholder="0"
            />
          </Field>
          <SummaryBox>
            <p>
              الأجر الشهري هيتحسب لوحده: الأسبوعي × 4 ={' '}
              <span className="font-black">{fmtMoney((Number(workerWage) || 0) * 4)}</span>
            </p>
          </SummaryBox>
          <FormError message={workerError} />
        </div>
      </Modal>

      {/* تقييم عامل */}
      <Modal
        open={evalTarget !== null}
        title={evalTarget ? `تقييم ${evalTarget.name}` : 'تقييم عامل'}
        onClose={() => setEvalTarget(null)}
        footer={
          <>
            <button type="button" onClick={saveEvaluation} className={modalSaveBtn}>
              حفظ التقييم
            </button>
            <button type="button" onClick={() => setEvalTarget(null)} className={modalCancelBtn}>
              إلغاء
            </button>
          </>
        }
      >
        {evalTarget && (
          <div className="space-y-4">
            <ChoiceField label="التقييم بالنجوم — دوس على عدد النجوم">
              <div className="flex items-center justify-center gap-1.5" dir="ltr">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setEvalStars(n)}
                    aria-label={`${n} ${n === 1 ? 'نجمة' : 'نجوم'}`}
                    aria-pressed={evalStars === n}
                    className={`flex h-14 w-14 items-center justify-center rounded-2xl border-2 transition ${
                      n <= evalStars
                        ? 'border-amber-400 bg-amber-50 dark:border-amber-500 dark:bg-amber-950'
                        : 'border-slate-300 bg-white hover:border-amber-300 dark:border-slate-700 dark:bg-slate-800'
                    }`}
                  >
                    <Star
                      className={`h-8 w-8 ${
                        n <= evalStars
                          ? 'fill-amber-400 text-amber-400'
                          : 'fill-slate-200 text-slate-200 dark:fill-slate-700 dark:text-slate-700'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <p className="mt-2 text-center text-base font-black text-slate-700 dark:text-slate-200">
                {evalStars > 0 ? `التقييم: ${evalStars} من 5` : 'لسه ما اخترتش نجوم'}
              </p>
            </ChoiceField>
            <Field label="ملاحظة الشركاء">
              <textarea
                value={evalNote}
                onChange={(e) => setEvalNote(e.target.value)}
                placeholder="مثال: ملتزم بالمواعيد، كفاءة عالية في تشغيل الليزر"
                className={textareaClass}
              />
            </Field>
            <Field label="تاريخ التقييم">
              <DateInput value={evalDate} onChange={(e) => setEvalDate(e.target.value)} />
            </Field>
            <FormError message={evalError} />
            {evalTarget.evaluations.length > 0 && (
              <div>
                <p className="mb-2 text-base font-black text-slate-800 dark:text-slate-100">
                  التقييمات اللي فاتت ({evalTarget.evaluations.length}{' '}
                  {evalTarget.evaluations.length === 1 ? 'مرة' : 'مرات'})
                </p>
                <ul className="space-y-2">
                  {[...evalTarget.evaluations].reverse().map((ev) => (
                    <li
                      key={ev.id}
                      className="rounded-2xl bg-slate-50 px-4 py-3 dark:bg-slate-800"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <StarsDisplay stars={ev.stars} />
                        <span className="text-sm font-bold text-slate-500 dark:text-slate-400">
                          {fmtDate(ev.date)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-base font-bold leading-relaxed text-slate-700 dark:text-slate-200">
                        {ev.note}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* أرشفة عامل */}
      <Modal
        open={archiveTarget !== null}
        title={archiveTarget ? `أرشفة ${archiveTarget.name}` : 'أرشفة عامل'}
        onClose={() => setArchiveTarget(null)}
        footer={
          <>
            <button
              type="button"
              onClick={saveArchive}
              className="min-h-12 flex-1 rounded-xl bg-red-600 px-5 py-2.5 text-base font-black text-white transition hover:bg-red-700"
            >
              أيوه، انقله للأرشيف
            </button>
            <button
              type="button"
              onClick={() => setArchiveTarget(null)}
              className={modalCancelBtn}
            >
              لا، رجوع
            </button>
          </>
        }
      >
        {archiveTarget && (
          <div className="space-y-4">
            <p className="text-base font-bold leading-relaxed text-slate-700 dark:text-slate-200">
              العامل ده مشي من المصنع؟ هيتنقل لأرشيف العمالة السابقة وبياناته هتفضل محفوظة،
              وتقدر ترجّعه في أي وقت من الأرشيف.
            </p>
            <Field label="تاريخ المغادرة">
              <DateInput value={leaveDate} onChange={(e) => setLeaveDate(e.target.value)} />
            </Field>
            <Field label="سبب المغادرة (اختياري)">
              <TextInput
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                placeholder="مثال: سافر يشتغل بره"
              />
            </Field>
            <FormError message={archiveError} />
          </div>
        )}
      </Modal>

      {/* إضافة / تعديل شريك */}
      <Modal
        open={partnerFormOpen}
        title={editingPartnerId ? 'تعديل بيانات الشريك' : 'إضافة شريك جديد'}
        onClose={() => setPartnerFormOpen(false)}
        footer={
          <>
            <button type="button" onClick={savePartner} className={modalSaveBtn}>
              {editingPartnerId ? 'حفظ التعديل' : 'تسجيل الشريك'}
            </button>
            <button
              type="button"
              onClick={() => setPartnerFormOpen(false)}
              className={modalCancelBtn}
            >
              إلغاء
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="اسم الشريك">
            <TextInput
              value={partnerName}
              onChange={(e) => setPartnerName(e.target.value)}
              placeholder="مثال: الحاج محمد عبد العزيز"
            />
          </Field>
          <Field label="نسبته في الأرباح (%)">
            <NumberInput
              value={partnerPercent}
              onChange={(e) => setPartnerPercent(e.target.value)}
              placeholder="0"
            />
          </Field>
          <SummaryBox>
            <p>
              مجموع نسب كل الشركاء بعد الحفظ هيبقى{' '}
              <span className="font-black">{fmtNum(formPercentTotal)}%</span>
              {formPercentTotal === 100
                ? ' — تمام، كده المجموع مظبوط.'
                : ' — والمفروض يبقى 100% بالظبط.'}
            </p>
          </SummaryBox>
          <FormError message={partnerError} />
        </div>
      </Modal>

      {/* تأكيدات الحذف والصرف */}
      <ConfirmDialog
        open={deleteWorkerTarget !== null}
        message={
          deleteWorkerTarget
            ? `هتحذف ${deleteWorkerTarget.name} نهائيًا من الأرشيف، وبياناته وتقييماته هتتمسح ومش هتقدر ترجعها. متأكد؟`
            : ''
        }
        confirmLabel="أيوه، احذف نهائيًا"
        onConfirm={deleteWorker}
        onCancel={() => setDeleteWorkerTarget(null)}
      />
      <ConfirmDialog
        open={deletePartnerTarget !== null}
        message={
          deletePartnerTarget
            ? `هتحذف الشريك ${deletePartnerTarget.name} ونسبته ${fmtNum(deletePartnerTarget.percent)}% هتتشال، ومجموع النسب هيتغير. سجل التوزيعات اللي فاتت هيفضل زي ما هو. متأكد؟`
            : ''
        }
        confirmLabel="أيوه، احذف الشريك"
        onConfirm={deletePartner}
        onCancel={() => setDeletePartnerTarget(null)}
      />
      <ConfirmDialog
        open={payTarget !== null}
        message={
          payTarget
            ? `تأكد إن ${payTarget.name} قبض نصيبه ${fmtMoney(partnerShare(roundAmount, payTarget.percent))} من توزيعة ${periodLabels[round.period]} إجماليها ${fmtMoney(roundAmount)}؟ هيتسجل في سجل الصرف باسمك.`
            : ''
        }
        confirmLabel="أيوه، قبض واتسجل"
        onConfirm={confirmPayout}
        onCancel={() => setPayTarget(null)}
      />
      <ConfirmDialog
        open={newRoundOpen}
        message="تبدأ توزيعة أرباح جديدة؟ اللي اتصرف قبل كده متسجل في سجل الصرف تحت ومش هيتمسح، بس علامات «اتصرف» بتاعة التوزيعة الحالية هتتشال والمبلغ هيتحسب من جديد."
        confirmLabel="أيوه، توزيعة جديدة"
        onConfirm={startNewRound}
        onCancel={() => setNewRoundOpen(false)}
      />
      <ConfirmDialog
        open={deleteDistId !== null}
        message="هتحذف سجل الصرف ده، والمبلغ بتاعه هيرجع يتحسب في اقتراح التوزيعة الجاية. متأكد؟"
        confirmLabel="أيوه، احذف السجل"
        onConfirm={deleteDistribution}
        onCancel={() => setDeleteDistId(null)}
      />

      {toastNode}
    </div>
  );
}
