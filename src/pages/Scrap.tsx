import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Bookmark,
  BookmarkX,
  CircleCheck,
  Download,
  Package,
  Pencil,
  Plus,
  Recycle,
  Scale,
  Trash2,
} from 'lucide-react';
import Card from '../components/Card';
import ConfirmDialog from '../components/ConfirmDialog';
import KpiCard from '../components/KpiCard';
import Modal from '../components/Modal';
import PageHeader from '../components/PageHeader';
import RowActions from '../components/RowActions';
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
import { downloadCsv, fmtDate, fmtMoney, fmtNum, todayISO } from '../lib/format';
import { ApiError, api } from '../lib/api';
import { useAuth } from '../auth/AuthContext';
import { fetchOrderOptions, fmtThickness, type OrderOption } from '../data/inventory';
import {
  SCRAP_MATERIALS,
  remnantValue,
  type Remnant,
  type ScrapLogEntry,
  type ScrapSale,
  type ScrapState,
} from '../data/scrap';

const thClass =
  'whitespace-nowrap px-3 py-3 text-right text-sm font-black text-slate-500 dark:text-slate-400';
const tdClass =
  'whitespace-nowrap px-3 py-3.5 text-[15px] font-bold text-slate-800 dark:text-slate-100';
const primaryBtn =
  'flex min-h-12 items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white shadow-sm transition hover:bg-blue-700';
const secondaryBtn =
  'flex min-h-12 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base font-black text-slate-700 transition hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';
const cancelBtn =
  'min-h-12 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-base font-black text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200';
const smallBtn =
  'flex min-h-10 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-bold text-slate-700 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700';

const round2 = (n: number) => Math.round(n * 100) / 100;
const remnantLabel = (r: Remnant) => `${r.material} ${fmtThickness(r.thickness)} مم`;
const dimsLabel = (r: Remnant) => `${fmtNum(r.lengthCm)}×${fmtNum(r.widthCm)} سم`;

type DeleteTarget =
  | { kind: 'remnant'; item: Remnant }
  | { kind: 'scrap'; entry: ScrapLogEntry }
  | { kind: 'sale'; sale: ScrapSale }
  | null;

export default function Scrap() {
  const { role } = useAuth();
  // الفني بيشوف الفضلات والهالك ويسجلهم، بس الفلوس مش بتاعته: لا قيمة ولا مبيعات
  const isTechnician = role === 'technician';

  const { showToast, toastNode } = useToast();
  const today = todayISO();

  // البيانات من الباك إند: فضلات + سجل هالك + مبيعات (المبيعات ما بتجيش للفني أصلًا)
  const [data, setData] = useState<ScrapState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // طلبيات للاختيار في حجز الفضلات، من غير أسعار — ولو ما جتش الحجز اليدوي شغال
  const [orders, setOrders] = useState<OrderOption[]>([]);

  const load = useCallback(async () => {
    try {
      const res = await api.get<{
        remnants: Remnant[];
        scrapLog: ScrapLogEntry[];
        sales: ScrapSale[] | null;
      }>('/scrap');
      setData({ remnants: res.remnants, scrapLog: res.scrapLog, sales: res.sales ?? [] });
      setLoadError(null);
    } catch (e) {
      setLoadError(
        e instanceof ApiError ? e.message : 'حصلت مشكلة واحنا بنجيب البيانات، جرّب تاني.',
      );
    }
  }, []);

  useEffect(() => {
    void load();
    fetchOrderOptions()
      .then(setOrders)
      .catch(() => setOrders([]));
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

  const remnants = data?.remnants ?? [];
  const scrapLog = data?.scrapLog ?? [];
  const sales = data?.sales ?? [];

  // نموذج إضافة / تعديل فضلة
  const [remFormOpen, setRemFormOpen] = useState(false);
  const [editingRemId, setEditingRemId] = useState<string | null>(null);
  const [remChoice, setRemChoice] = useState<string>(SCRAP_MATERIALS[0]);
  const [remOther, setRemOther] = useState('');
  const [remThickness, setRemThickness] = useState('1');
  const [remLength, setRemLength] = useState('');
  const [remWidth, setRemWidth] = useState('');
  const [remWeight, setRemWeight] = useState('');
  const [remShelf, setRemShelf] = useState('');
  const [remSource, setRemSource] = useState('');
  const [remError, setRemError] = useState<string | null>(null);

  // حجز فضلة لطلبية
  const [reserveTarget, setReserveTarget] = useState<Remnant | null>(null);
  const [reserveChoice, setReserveChoice] = useState('أخرى');
  const [reserveText, setReserveText] = useState('');
  const [reserveError, setReserveError] = useState<string | null>(null);

  // استخدام فضلة (بتتشال من المخزون)
  const [useTarget, setUseTarget] = useState<Remnant | null>(null);

  // نموذج تسجيل / تعديل هالك
  const [scrapFormOpen, setScrapFormOpen] = useState(false);
  const [editingScrapId, setEditingScrapId] = useState<string | null>(null);
  const [scrapType, setScrapType] = useState('');
  const [scrapReason, setScrapReason] = useState('');
  const [scrapWeight, setScrapWeight] = useState('');
  const [scrapDate, setScrapDate] = useState(today);
  const [scrapSource, setScrapSource] = useState('');
  const [scrapError, setScrapError] = useState<string | null>(null);

  // نموذج تسجيل / تعديل بيع خردة
  const [saleFormOpen, setSaleFormOpen] = useState(false);
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
  const [saleType, setSaleType] = useState('');
  const [saleWeight, setSaleWeight] = useState('');
  const [saleTrader, setSaleTrader] = useState('');
  const [saleAmount, setSaleAmount] = useState('');
  const [saleDate, setSaleDate] = useState(today);
  const [saleError, setSaleError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);

  const totals = useMemo(() => {
    const available = remnants.filter((r) => r.status === 'available');
    const monthPrefix = today.slice(0, 7); // سنة-شهر
    return {
      availableCount: available.length,
      reservedCount: remnants.length - available.length,
      estimatedValue: round2(available.reduce((s, r) => s + remnantValue(r), 0)),
      scrapThisMonth: round2(
        scrapLog
          .filter((e) => e.date.startsWith(monthPrefix))
          .reduce((s, e) => s + e.weightKg, 0),
      ),
      salesRevenue: round2(sales.reduce((s, e) => s + e.amount, 0)),
    };
  }, [remnants, scrapLog, sales, today]);

  const sortedScrapLog = useMemo(
    () => [...scrapLog].sort((a, b) => b.date.localeCompare(a.date)),
    [scrapLog],
  );
  const sortedSales = useMemo(
    () => [...sales].sort((a, b) => b.date.localeCompare(a.date)),
    [sales],
  );

  // ——— الفضلات ———
  function openAddRemnant() {
    setEditingRemId(null);
    setRemChoice(SCRAP_MATERIALS[0]);
    setRemOther('');
    setRemThickness('1');
    setRemLength('');
    setRemWidth('');
    setRemWeight('');
    setRemShelf('');
    setRemSource('');
    setRemError(null);
    setRemFormOpen(true);
  }

  function openEditRemnant(r: Remnant) {
    setEditingRemId(r.id);
    if ((SCRAP_MATERIALS as readonly string[]).includes(r.material)) {
      setRemChoice(r.material);
      setRemOther('');
    } else {
      setRemChoice('أخرى');
      setRemOther(r.material);
    }
    setRemThickness(String(r.thickness));
    setRemLength(String(r.lengthCm));
    setRemWidth(String(r.widthCm));
    setRemWeight(String(r.weightKg));
    setRemShelf(r.shelf);
    setRemSource(r.source);
    setRemError(null);
    setRemFormOpen(true);
  }

  async function saveRemnant() {
    const material = remChoice === 'أخرى' ? remOther.trim() : remChoice;
    const thickness = Number(remThickness);
    const lengthCm = Number(remLength);
    const widthCm = Number(remWidth);
    const weightKg = Number(remWeight);
    if (!material) return setRemError('اكتب اسم الخامة الأول.');
    if (!thickness || thickness <= 0) return setRemError('اكتب تخن الفضلة بالملي، زي 1.5.');
    if (!lengthCm || lengthCm <= 0 || !widthCm || widthCm <= 0)
      return setRemError('اكتب أبعاد الفضلة بالسنتيمتر: الطول والعرض.');
    if (!weightKg || weightKg <= 0) return setRemError('اكتب الوزن التقريبي بالكيلو.');
    if (!remShelf.trim()) return setRemError('اكتب مكان التخزين، زي: رف الفضلات أ-1.');

    const fields = {
      material,
      thickness,
      lengthCm,
      widthCm,
      weightKg: round2(weightKg),
      shelf: remShelf.trim(),
      source: remSource.trim() || '—',
    };
    const ok = await run(
      async () => {
        if (editingRemId) await api.patch(`/scrap/remnants/${editingRemId}`, fields);
        else await api.post('/scrap/remnants', fields);
      },
      editingRemId ? 'اتعدلت الفضلة بنجاح' : 'اتسجلت الفضلة في المخزون',
    );
    if (ok) setRemFormOpen(false);
  }

  function openReserve(r: Remnant) {
    setReserveTarget(r);
    setReserveChoice(orders[0]?.clientName ?? 'أخرى');
    setReserveText('');
    setReserveError(null);
  }

  async function saveReserve() {
    if (!reserveTarget) return;
    const label = reserveChoice === 'أخرى' ? reserveText.trim() : reserveChoice;
    if (!label) return setReserveError('اكتب الفضلة دي محجوزة لطلبية إيه، زي: طلبية #1031.');
    const ok = await run(
      async () => {
        await api.post(`/scrap/remnants/${reserveTarget.id}/reserve`, { reservedFor: label });
      },
      `اتحجزت الفضلة لـ«${label}»`,
    );
    if (ok) setReserveTarget(null);
  }

  function cancelReserve(r: Remnant) {
    void run(async () => {
      await api.post(`/scrap/remnants/${r.id}/unreserve`);
    }, 'اتلغى الحجز، الفضلة بقت متاحة للاستخدام');
  }

  async function confirmUse() {
    if (!useTarget) return;
    const ok = await run(async () => {
      await api.post(`/scrap/remnants/${useTarget.id}/use`);
    }, 'اتسجل استخدام الفضلة واتشالت من المخزون');
    if (ok) setUseTarget(null);
  }

  function exportRemnants() {
    const rows: (string | number)[][] = [
      ['الخامة', 'التخن (مم)', 'الأبعاد (سم)', 'الوزن التقريبي (كجم)', 'مكان التخزين', 'طلبية المصدر', 'الحالة', 'القيمة التقديرية (ج.م)'],
      ...remnants.map((r) => [
        r.material,
        fmtThickness(r.thickness),
        `${fmtNum(r.lengthCm)}×${fmtNum(r.widthCm)}`,
        r.weightKg,
        r.shelf,
        r.source,
        r.status === 'available' ? 'متاح للاستخدام' : `محجوز لـ${r.reservedFor ?? ''}`,
        round2(remnantValue(r)),
      ]),
    ];
    downloadCsv('فضلات-الألواح-ليزر-زوم.csv', rows);
    showToast('نزل كشف فضلات الألواح');
  }

  // ——— سجل الهالك ———
  function openAddScrap() {
    setEditingScrapId(null);
    setScrapType('');
    setScrapReason('');
    setScrapWeight('');
    setScrapDate(todayISO());
    setScrapSource('');
    setScrapError(null);
    setScrapFormOpen(true);
  }

  function openEditScrap(e: ScrapLogEntry) {
    setEditingScrapId(e.id);
    setScrapType(e.type);
    setScrapReason(e.reason);
    setScrapWeight(String(e.weightKg));
    setScrapDate(e.date);
    setScrapSource(e.source);
    setScrapError(null);
    setScrapFormOpen(true);
  }

  async function saveScrap() {
    const weightKg = Number(scrapWeight);
    if (!scrapType.trim()) return setScrapError('اكتب نوع الهالك، زي: خردة صاج 2 مم.');
    if (!scrapReason.trim()) return setScrapError('اكتب سبب الهالك، زي: خطأ في قص الرسمة.');
    if (!weightKg || weightKg <= 0) return setScrapError('اكتب وزن الهالك بالكيلو.');
    if (!scrapDate) return setScrapError('حدد تاريخ الهالك.');

    const body = {
      type: scrapType.trim(),
      reason: scrapReason.trim(),
      weightKg: round2(weightKg),
      date: scrapDate,
      source: scrapSource.trim() || '—',
    };
    const ok = await run(
      async () => {
        if (editingScrapId) await api.patch(`/scrap/log/${editingScrapId}`, body);
        else await api.post('/scrap/log', body);
      },
      editingScrapId ? 'اتعدل سجل الهالك بنجاح' : 'اتسجل الهالك بنجاح',
    );
    if (ok) setScrapFormOpen(false);
  }

  // ——— مبيعات الخردة ———
  function openAddSale() {
    setEditingSaleId(null);
    setSaleType('');
    setSaleWeight('');
    setSaleTrader('');
    setSaleAmount('');
    setSaleDate(todayISO());
    setSaleError(null);
    setSaleFormOpen(true);
  }

  function openEditSale(s: ScrapSale) {
    setEditingSaleId(s.id);
    setSaleType(s.type);
    setSaleWeight(String(s.weightKg));
    setSaleTrader(s.trader);
    setSaleAmount(String(s.amount));
    setSaleDate(s.date);
    setSaleError(null);
    setSaleFormOpen(true);
  }

  async function saveSale() {
    const weightKg = Number(saleWeight);
    const amount = Number(saleAmount);
    if (!saleType.trim()) return setSaleError('اكتب نوع الخردة، زي: خردة حديد / صاج.');
    if (!weightKg || weightKg <= 0) return setSaleError('اكتب وزن الخردة بالكيلو.');
    if (!saleTrader.trim()) return setSaleError('اكتب اسم التاجر اللي اشترى الخردة.');
    if (!amount || amount <= 0) return setSaleError('اكتب المبلغ اللي اتباع بيه بالجنيه.');
    if (!saleDate) return setSaleError('حدد تاريخ البيع.');

    const body = {
      type: saleType.trim(),
      weightKg: round2(weightKg),
      trader: saleTrader.trim(),
      amount: round2(amount),
      date: saleDate,
    };
    const ok = await run(
      async () => {
        if (editingSaleId) await api.patch(`/scrap/sales/${editingSaleId}`, body);
        else await api.post('/scrap/sales', body);
      },
      editingSaleId ? 'اتعدل بيع الخردة بنجاح' : 'اتسجل بيع الخردة بنجاح',
    );
    if (ok) setSaleFormOpen(false);
  }

  // ——— حذف ———
  async function confirmDelete() {
    if (!deleteTarget) return;
    let ok = false;
    if (deleteTarget.kind === 'remnant') {
      ok = await run(async () => {
        await api.del(`/scrap/remnants/${deleteTarget.item.id}`);
      }, 'اتحذفت الفضلة بنجاح');
    } else if (deleteTarget.kind === 'scrap') {
      ok = await run(async () => {
        await api.del(`/scrap/log/${deleteTarget.entry.id}`);
      }, 'اتحذف سجل الهالك بنجاح');
    } else {
      ok = await run(async () => {
        await api.del(`/scrap/sales/${deleteTarget.sale.id}`);
      }, 'اتحذف بيع الخردة بنجاح');
    }
    if (ok) setDeleteTarget(null);
  }

  const deleteMessage =
    deleteTarget?.kind === 'remnant'
      ? `متأكد إنك عايز تحذف فضلة «${remnantLabel(deleteTarget.item)} ${dimsLabel(deleteTarget.item)}»؟ الحذف ده مش هيترجع فيه.`
      : deleteTarget?.kind === 'scrap'
        ? `متأكد إنك عايز تحذف سجل هالك «${deleteTarget.entry.type}»؟ الحذف ده مش هيترجع فيه.`
        : deleteTarget?.kind === 'sale'
          ? `متأكد إنك عايز تحذف بيع خردة «${deleteTarget.sale.type}» بمبلغ ${fmtMoney(deleteTarget.sale.amount)}؟ الحذف ده مش هيترجع فيه.`
          : '';

  function remnantStatusChip(r: Remnant) {
    return r.status === 'available' ? (
      <span className="whitespace-nowrap rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-black text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
        متاح للاستخدام
      </span>
    ) : (
      <span className="whitespace-nowrap rounded-full bg-amber-100 px-2.5 py-1 text-xs font-black text-amber-700 dark:bg-amber-950 dark:text-amber-300">
        محجوز لـ{r.reservedFor ?? 'طلبية'}
      </span>
    );
  }

  function remnantActions(r: Remnant) {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {r.status === 'available' ? (
          <button type="button" onClick={() => openReserve(r)} className={smallBtn}>
            <Bookmark className="h-4 w-4" />
            حجز
          </button>
        ) : (
          <button type="button" onClick={() => cancelReserve(r)} className={smallBtn}>
            <BookmarkX className="h-4 w-4" />
            إلغاء الحجز
          </button>
        )}
        <button
          type="button"
          onClick={() => setUseTarget(r)}
          className="flex min-h-10 items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-600 px-2.5 py-1.5 text-sm font-black text-white transition hover:bg-emerald-700"
        >
          <CircleCheck className="h-4 w-4" />
          استخدام
        </button>
        <button type="button" onClick={() => openEditRemnant(r)} aria-label="تعديل" className={smallBtn}>
          <Pencil className="h-4 w-4" />
          تعديل
        </button>
        <button
          type="button"
          onClick={() => setDeleteTarget({ kind: 'remnant', item: r })}
          aria-label="حذف"
          className="flex min-h-10 items-center gap-1 whitespace-nowrap rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-sm font-bold text-red-600 transition hover:border-red-400 hover:bg-red-50 dark:border-red-900 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950"
        >
          <Trash2 className="h-4 w-4" />
          حذف
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="page-enter space-y-5">
        <PageHeader
          title="الهالك وبقايا الألواح"
          description="هنا فضلات الألواح اللي تنفع تتشغل تاني، وسجل الهالك الفعلي ومبيعات الخردة."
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
        title="الهالك وبقايا الألواح"
        description="هنا فضلات الألواح اللي تنفع تتشغل تاني، وسجل الهالك الفعلي ومبيعات الخردة."
        action={
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={openAddRemnant} className={primaryBtn}>
              <Plus className="h-5 w-5" />
              تسجيل بقايا لوح (فضلة)
            </button>
            {!isTechnician && (
              <button type="button" onClick={exportRemnants} className={secondaryBtn}>
                <Download className="h-5 w-5" />
                تصدير كشف الفضلات
              </button>
            )}
          </div>
        }
      />

      {/* كروت الأرقام — الفني مش بيشوف كروت الفلوس */}
      <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${isTechnician ? '' : 'xl:grid-cols-4'}`}>
        <KpiCard
          title="إجمالي الفضلات المتاحة"
          value={fmtNum(totals.availableCount)}
          unit="قطعة"
          subtitle={
            totals.reservedCount > 0
              ? `وفيه ${fmtNum(totals.reservedCount)} قطعة محجوزة لطلبيات`
              : 'ما فيش حاجة محجوزة دلوقتي'
          }
          icon={Package}
          iconClass="bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400"
        />
        {!isTechnician && (
          <KpiCard
            title="قيمة الفضلات التقديرية"
            value={fmtNum(totals.estimatedValue)}
            unit="ج.م"
            subtitle="قيمة المتاح بس، بسعر كيلو الخردة"
            icon={Scale}
            iconClass="bg-blue-100 text-blue-600 dark:bg-blue-950 dark:text-blue-400"
          />
        )}
        <KpiCard
          title="إجمالي الهالك هذا الشهر"
          value={fmtNum(totals.scrapThisMonth)}
          unit="كجم"
          subtitle="من سجل الهالك الفعلي تحت"
          icon={Recycle}
          iconClass="bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400"
        />
        {!isTechnician && (
          <KpiCard
            title="إيرادات بيع الخردة"
            value={fmtNum(totals.salesRevenue)}
            unit="ج.م"
            subtitle="فلوس دخلت من بيع الخردة"
            icon={Banknote}
            iconClass="bg-violet-100 text-violet-600 dark:bg-violet-950 dark:text-violet-400"
          />
        )}
      </div>

      {/* جدول الفضلات — كمبيوتر */}
      <Card className="hidden overflow-hidden md:block">
        <h3 className="px-5 pt-5 text-lg font-black text-slate-900 dark:text-white">
          بقايا الألواح (الفضلات)
        </h3>
        <div className="overflow-x-auto p-2 sm:p-3">
          <table className="w-full min-w-[980px] border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className={thClass}>نوع الخامة</th>
                <th className={thClass}>التخن (مم)</th>
                <th className={thClass}>الأبعاد (سم)</th>
                <th className={thClass}>الوزن التقريبي (كجم)</th>
                <th className={thClass}>مكان التخزين</th>
                <th className={thClass}>طلبية المصدر</th>
                <th className={thClass}>الحالة</th>
                <th className={thClass}>إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {remnants.map((r) => (
                <tr
                  key={r.id}
                  className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/50"
                >
                  <td className={`${tdClass} font-black`}>{r.material}</td>
                  <td className={tdClass}>{fmtThickness(r.thickness)}</td>
                  <td className={tdClass}>{dimsLabel(r)}</td>
                  <td className={tdClass}>{fmtNum(r.weightKg)}</td>
                  <td className={tdClass}>{r.shelf}</td>
                  <td className={`${tdClass} whitespace-normal`}>{r.source}</td>
                  <td className="px-3 py-3.5">{remnantStatusChip(r)}</td>
                  <td className="px-3 py-3">{remnantActions(r)}</td>
                </tr>
              ))}
              {remnants.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-base font-bold text-slate-500 dark:text-slate-400">
                    ما فيش فضلات مسجلة. لما يتبقى حتة لوح تنفع، سجلها من زرار «تسجيل بقايا لوح».
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* كروت الفضلات — موبايل */}
      <div className="space-y-3 md:hidden">
        <h3 className="text-lg font-black text-slate-900 dark:text-white">بقايا الألواح (الفضلات)</h3>
        {remnants.map((r) => (
          <Card key={r.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <p className="text-base font-black text-slate-900 dark:text-white">{remnantLabel(r)}</p>
              {remnantStatusChip(r)}
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-slate-50 px-2 py-2 dark:bg-slate-800">
                <dt className="text-xs font-bold text-slate-500 dark:text-slate-400">الأبعاد (سم)</dt>
                <dd className="text-base font-black text-slate-900 dark:text-white">
                  {fmtNum(r.lengthCm)}×{fmtNum(r.widthCm)}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 px-2 py-2 dark:bg-slate-800">
                <dt className="text-xs font-bold text-slate-500 dark:text-slate-400">الوزن (كجم)</dt>
                <dd className="text-base font-black text-slate-900 dark:text-white">{fmtNum(r.weightKg)}</dd>
              </div>
              <div className="rounded-xl bg-slate-50 px-2 py-2 dark:bg-slate-800">
                <dt className="text-xs font-bold text-slate-500 dark:text-slate-400">مكانها</dt>
                <dd className="text-sm font-black text-slate-900 dark:text-white">{r.shelf}</dd>
              </div>
            </dl>
            <p className="mt-2.5 text-sm font-bold text-slate-500 dark:text-slate-400">
              جاية من: {r.source}
            </p>
            <div className="mt-3">{remnantActions(r)}</div>
          </Card>
        ))}
        {remnants.length === 0 && (
          <Card className="p-8 text-center text-base font-bold text-slate-500 dark:text-slate-400">
            ما فيش فضلات مسجلة. لما يتبقى حتة لوح تنفع، سجلها من زرار «تسجيل بقايا لوح».
          </Card>
        )}
      </div>

      {/* سجل الهالك الفعلي */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
          <div className="flex items-center gap-2.5">
            <Recycle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            <h3 className="text-lg font-black text-slate-900 dark:text-white">سجل الهالك الفعلي</h3>
          </div>
          <button
            type="button"
            onClick={openAddScrap}
            className="flex min-h-11 items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-base font-black text-white transition hover:bg-blue-700"
          >
            <Plus className="h-5 w-5" />
            تسجيل هالك
          </button>
        </div>
        <div className="hidden overflow-x-auto p-2 sm:p-3 md:block">
          <table className="w-full min-w-[760px] border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className={thClass}>نوع الهالك</th>
                <th className={thClass}>السبب</th>
                <th className={thClass}>الوزن (كجم)</th>
                <th className={thClass}>التاريخ</th>
                <th className={thClass}>المصدر</th>
                <th className={thClass}>إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {sortedScrapLog.map((e) => (
                <tr
                  key={e.id}
                  className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/50"
                >
                  <td className={`${tdClass} whitespace-normal font-black`}>{e.type}</td>
                  <td className={`${tdClass} whitespace-normal`}>{e.reason}</td>
                  <td className={`${tdClass} font-black`}>{fmtNum(e.weightKg)}</td>
                  <td className={tdClass}>{fmtDate(e.date)}</td>
                  <td className={`${tdClass} whitespace-normal`}>{e.source}</td>
                  <td className="px-3 py-3">
                    <RowActions
                      onEdit={() => openEditScrap(e)}
                      onDelete={() => setDeleteTarget({ kind: 'scrap', entry: e })}
                    />
                  </td>
                </tr>
              ))}
              {sortedScrapLog.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-base font-bold text-slate-500 dark:text-slate-400">
                    ما فيش هالك مسجل لسه، وده خبر حلو.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="space-y-3 p-4 md:hidden">
          {sortedScrapLog.map((e) => (
            <div key={e.id} className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
              <p className="text-base font-black text-slate-900 dark:text-white">
                {e.type} — {fmtNum(e.weightKg)} كجم
              </p>
              <p className="mt-1.5 text-sm font-bold text-slate-500 dark:text-slate-400">
                السبب: {e.reason} · {fmtDate(e.date)} · المصدر: {e.source}
              </p>
              <div className="mt-3">
                <RowActions
                  onEdit={() => openEditScrap(e)}
                  onDelete={() => setDeleteTarget({ kind: 'scrap', entry: e })}
                />
              </div>
            </div>
          ))}
          {sortedScrapLog.length === 0 && (
            <p className="py-6 text-center text-base font-bold text-slate-500 dark:text-slate-400">
              ما فيش هالك مسجل لسه، وده خبر حلو.
            </p>
          )}
        </div>
      </Card>

      {/* مبيعات الخردة — مش بتظهر للفني خالص */}
      {!isTechnician && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
            <div className="flex items-center gap-2.5">
              <Banknote className="h-5 w-5 text-violet-600 dark:text-violet-400" />
              <h3 className="text-lg font-black text-slate-900 dark:text-white">مبيعات الخردة</h3>
            </div>
            <button
              type="button"
              onClick={openAddSale}
              className="flex min-h-11 items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-base font-black text-white transition hover:bg-blue-700"
            >
              <Plus className="h-5 w-5" />
              تسجيل بيع خردة
            </button>
          </div>
          <div className="hidden overflow-x-auto p-2 sm:p-3 md:block">
            <table className="w-full min-w-[760px] border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className={thClass}>نوع الخردة</th>
                  <th className={thClass}>الوزن (كجم)</th>
                  <th className={thClass}>التاجر</th>
                  <th className={thClass}>المبلغ (ج.م)</th>
                  <th className={thClass}>التاريخ</th>
                  <th className={thClass}>إجراءات</th>
                </tr>
              </thead>
              <tbody>
                {sortedSales.map((s) => (
                  <tr
                    key={s.id}
                    className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/50"
                  >
                    <td className={`${tdClass} whitespace-normal font-black`}>{s.type}</td>
                    <td className={tdClass}>{fmtNum(s.weightKg)}</td>
                    <td className={`${tdClass} whitespace-normal`}>{s.trader}</td>
                    <td className={`${tdClass} font-black text-emerald-600 dark:text-emerald-400`}>
                      {fmtNum(s.amount)}
                    </td>
                    <td className={tdClass}>{fmtDate(s.date)}</td>
                    <td className="px-3 py-3">
                      <RowActions
                        onEdit={() => openEditSale(s)}
                        onDelete={() => setDeleteTarget({ kind: 'sale', sale: s })}
                      />
                    </td>
                  </tr>
                ))}
                {sortedSales.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-base font-bold text-slate-500 dark:text-slate-400">
                      لسه ما اتباعتش خردة. لما تبيع، سجلها من زرار «تسجيل بيع خردة».
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="space-y-3 p-4 md:hidden">
            {sortedSales.map((s) => (
              <div key={s.id} className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-base font-black text-slate-900 dark:text-white">{s.type}</p>
                  <p className="shrink-0 text-base font-black text-emerald-600 dark:text-emerald-400">
                    {fmtMoney(s.amount)}
                  </p>
                </div>
                <p className="mt-1.5 text-sm font-bold text-slate-500 dark:text-slate-400">
                  {fmtNum(s.weightKg)} كجم · التاجر: {s.trader} · {fmtDate(s.date)}
                </p>
                <div className="mt-3">
                  <RowActions
                    onEdit={() => openEditSale(s)}
                    onDelete={() => setDeleteTarget({ kind: 'sale', sale: s })}
                  />
                </div>
              </div>
            ))}
            {sortedSales.length === 0 && (
              <p className="py-6 text-center text-base font-bold text-slate-500 dark:text-slate-400">
                لسه ما اتباعتش خردة. لما تبيع، سجلها من زرار «تسجيل بيع خردة».
              </p>
            )}
          </div>
        </Card>
      )}

      {/* نافذة إضافة / تعديل فضلة */}
      <Modal
        open={remFormOpen}
        title={editingRemId ? 'تعديل الفضلة' : 'تسجيل بقايا لوح (فضلة)'}
        onClose={() => setRemFormOpen(false)}
        footer={
          <>
            <button type="button" onClick={saveRemnant} className={`${primaryBtn} flex-1 justify-center`}>
              {editingRemId ? 'حفظ التعديل' : 'تسجيل الفضلة'}
            </button>
            <button type="button" onClick={() => setRemFormOpen(false)} className={cancelBtn}>
              إلغاء
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="الخامة">
            <SelectInput value={remChoice} onChange={(e) => setRemChoice(e.target.value)}>
              {SCRAP_MATERIALS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
              <option value="أخرى">أخرى — هكتب اسمها بنفسي</option>
            </SelectInput>
          </Field>
          {remChoice === 'أخرى' && (
            <Field label="اسم الخامة">
              <TextInput
                value={remOther}
                onChange={(e) => setRemOther(e.target.value)}
                placeholder="مثال: صاج أسود"
                autoFocus
              />
            </Field>
          )}
          <div className="grid grid-cols-3 gap-3">
            <Field label="التخن (مم)">
              <NumberInput value={remThickness} onChange={(e) => setRemThickness(e.target.value)} step="0.5" placeholder="1.5" />
            </Field>
            <Field label="الطول (سم)">
              <NumberInput value={remLength} onChange={(e) => setRemLength(e.target.value)} placeholder="80" />
            </Field>
            <Field label="العرض (سم)">
              <NumberInput value={remWidth} onChange={(e) => setRemWidth(e.target.value)} placeholder="100" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="الوزن التقريبي (كجم)">
              <NumberInput value={remWeight} onChange={(e) => setRemWeight(e.target.value)} step="0.1" placeholder="9.5" />
            </Field>
            <Field label="مكان التخزين (رف)">
              <TextInput value={remShelf} onChange={(e) => setRemShelf(e.target.value)} placeholder="رف الفضلات أ-1" />
            </Field>
          </div>
          <Field label="جاية من طلبية إيه؟" hint="مثال: طلبية #1024 (النور)">
            <TextInput value={remSource} onChange={(e) => setRemSource(e.target.value)} placeholder="طلبية المصدر" />
          </Field>
          <FormError message={remError} />
        </div>
      </Modal>

      {/* نافذة حجز فضلة */}
      <Modal
        open={reserveTarget !== null}
        title="حجز الفضلة لطلبية"
        onClose={() => setReserveTarget(null)}
        footer={
          <>
            <button type="button" onClick={saveReserve} className={`${primaryBtn} flex-1 justify-center`}>
              <Bookmark className="h-5 w-5" />
              تأكيد الحجز
            </button>
            <button type="button" onClick={() => setReserveTarget(null)} className={cancelBtn}>
              إلغاء
            </button>
          </>
        }
      >
        {reserveTarget && (
          <div className="space-y-4">
            <SummaryBox>
              <p>
                الفضلة: <strong>{remnantLabel(reserveTarget)} — {dimsLabel(reserveTarget)}</strong>
              </p>
              <p>مكانها: <strong>{reserveTarget.shelf}</strong></p>
            </SummaryBox>
            <Field label="محجوزة لطلبية مين؟">
              <SelectInput value={reserveChoice} onChange={(e) => setReserveChoice(e.target.value)}>
                {orders.map((o) => (
                  <option key={o.id} value={o.clientName}>
                    {o.clientName} — {o.details}
                  </option>
                ))}
                <option value="أخرى">طلبية برقم — هكتبها بنفسي</option>
              </SelectInput>
            </Field>
            {reserveChoice === 'أخرى' && (
              <Field label="رقم الطلبية">
                <TextInput
                  value={reserveText}
                  onChange={(e) => setReserveText(e.target.value)}
                  placeholder="مثال: طلبية #1031"
                  autoFocus
                />
              </Field>
            )}
            <FormError message={reserveError} />
          </div>
        )}
      </Modal>

      {/* نافذة تسجيل / تعديل هالك */}
      <Modal
        open={scrapFormOpen}
        title={editingScrapId ? 'تعديل سجل الهالك' : 'تسجيل هالك'}
        onClose={() => setScrapFormOpen(false)}
        footer={
          <>
            <button type="button" onClick={saveScrap} className={`${primaryBtn} flex-1 justify-center`}>
              {editingScrapId ? 'حفظ التعديل' : 'تسجيل الهالك'}
            </button>
            <button type="button" onClick={() => setScrapFormOpen(false)} className={cancelBtn}>
              إلغاء
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="نوع الهالك">
            <TextInput
              value={scrapType}
              onChange={(e) => setScrapType(e.target.value)}
              placeholder="مثال: خردة صاج 2 مم"
              autoFocus
            />
          </Field>
          <Field label="السبب">
            <TextInput
              value={scrapReason}
              onChange={(e) => setScrapReason(e.target.value)}
              placeholder="مثال: خطأ في قص الرسمة"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="الوزن (كجم)">
              <NumberInput value={scrapWeight} onChange={(e) => setScrapWeight(e.target.value)} step="0.5" placeholder="10" />
            </Field>
            <Field label="التاريخ">
              <DateInput value={scrapDate} onChange={(e) => setScrapDate(e.target.value)} />
            </Field>
          </div>
          <Field label="المصدر" hint="طلبية مين أو شغلانة إيه">
            <TextInput value={scrapSource} onChange={(e) => setScrapSource(e.target.value)} placeholder="مثال: طلبية النور" />
          </Field>
          <FormError message={scrapError} />
        </div>
      </Modal>

      {/* نافذة تسجيل / تعديل بيع خردة */}
      <Modal
        open={saleFormOpen}
        title={editingSaleId ? 'تعديل بيع الخردة' : 'تسجيل بيع خردة'}
        onClose={() => setSaleFormOpen(false)}
        footer={
          <>
            <button type="button" onClick={saveSale} className={`${primaryBtn} flex-1 justify-center`}>
              {editingSaleId ? 'حفظ التعديل' : 'تسجيل البيع'}
            </button>
            <button type="button" onClick={() => setSaleFormOpen(false)} className={cancelBtn}>
              إلغاء
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="نوع الخردة">
            <TextInput
              value={saleType}
              onChange={(e) => setSaleType(e.target.value)}
              placeholder="مثال: خردة حديد / صاج"
              autoFocus
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="الوزن (كجم)">
              <NumberInput value={saleWeight} onChange={(e) => setSaleWeight(e.target.value)} step="0.5" placeholder="35" />
            </Field>
            <Field label="المبلغ (جنيه)">
              <NumberInput value={saleAmount} onChange={(e) => setSaleAmount(e.target.value)} placeholder="1400" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="التاجر">
              <TextInput value={saleTrader} onChange={(e) => setSaleTrader(e.target.value)} placeholder="مثال: الحاج رجب" />
            </Field>
            <Field label="التاريخ">
              <DateInput value={saleDate} onChange={(e) => setSaleDate(e.target.value)} />
            </Field>
          </div>
          {Number(saleWeight) > 0 && Number(saleAmount) > 0 && (
            <SummaryBox>
              <p>
                سعر الكيلو في البيع ده:{' '}
                <strong>{fmtMoney(round2(Number(saleAmount) / Number(saleWeight)))} / كجم</strong>
              </p>
            </SummaryBox>
          )}
          <FormError message={saleError} />
        </div>
      </Modal>

      {/* تأكيد استخدام فضلة */}
      <ConfirmDialog
        open={useTarget !== null}
        confirmLabel="أيوه، استخدمها"
        message={
          useTarget
            ? `هتستخدم فضلة «${remnantLabel(useTarget)} ${dimsLabel(useTarget)}» من ${useTarget.shelf}؟ هتتشال من المخزون على طول.`
            : ''
        }
        onConfirm={confirmUse}
        onCancel={() => setUseTarget(null)}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        message={deleteMessage}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
      {toastNode}
    </div>
  );
}
