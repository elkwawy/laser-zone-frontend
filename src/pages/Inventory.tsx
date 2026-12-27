import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  CircleCheck,
  History,
  Layers,
  Minus,
  PackageMinus,
  Plus,
  Trash2,
  Wrench,
} from 'lucide-react';
import Card from '../components/Card';
import ConfirmDialog from '../components/ConfirmDialog';
import KpiCard from '../components/KpiCard';
import Modal from '../components/Modal';
import PageHeader from '../components/PageHeader';
import RowActions from '../components/RowActions';
import { useToast } from '../components/Toast';
import {
  Field,
  FormError,
  NumberInput,
  SelectInput,
  SummaryBox,
  TextInput,
} from '../components/FormFields';
import { fmtDate, fmtNum } from '../lib/format';
import { ApiError, api } from '../lib/api';
import { useAuth } from '../auth/AuthContext';
import {
  INVENTORY_MATERIALS,
  fetchOrderOptions,
  fmtThickness,
  spareStatusChip,
  stockLabel,
  stockStatus,
  stockStatusChip,
  type InventoryState,
  type OrderOption,
  type SparePart,
  type StockItem,
  type Withdrawal,
} from '../data/inventory';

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

const round2 = (n: number) => Math.round(n * 100) / 100;

export default function Inventory() {
  const { role } = useAuth();
  // الفني بيشوف الكميات ويسحب خامات، والإضافة والتعديل والحذف للشريك والمحاسب
  const canManage = role !== 'technician';

  const { showToast, toastNode } = useToast();

  // البيانات من الباك إند: خامات + قطع غيار + سحوبات (كميات بس، من غير أسعار)
  const [data, setData] = useState<InventoryState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // طلبيات للاختيار في السحب، من غير أسعار — ولو ما جتش الصفحة تشتغل عادي
  const [orders, setOrders] = useState<OrderOption[]>([]);

  const load = useCallback(async () => {
    try {
      const res = await api.get<InventoryState>('/inventory');
      setData(res);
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

  const materials = data?.materials ?? [];
  const spareParts = data?.spareParts ?? [];
  const withdrawals = data?.withdrawals ?? [];

  // نموذج إضافة / تعديل خامة
  const [matFormOpen, setMatFormOpen] = useState(false);
  const [editingMatId, setEditingMatId] = useState<string | null>(null);
  const [matChoice, setMatChoice] = useState<string>(INVENTORY_MATERIALS[0]);
  const [matOther, setMatOther] = useState('');
  const [matThickness, setMatThickness] = useState('1');
  const [matSheets, setMatSheets] = useState('');
  const [matWeight, setMatWeight] = useState('');
  const [matMin, setMatMin] = useState('');
  const [matError, setMatError] = useState<string | null>(null);

  // نموذج تسجيل سحب
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawItemId, setWithdrawItemId] = useState('');
  const [withdrawQty, setWithdrawQty] = useState('1');
  const [withdrawFor, setWithdrawFor] = useState('شغل داخلي');
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  // نموذج إضافة / تعديل قطعة غيار
  const [spareFormOpen, setSpareFormOpen] = useState(false);
  const [editingSpareId, setEditingSpareId] = useState<string | null>(null);
  const [spareName, setSpareName] = useState('');
  const [spareQty, setSpareQty] = useState('');
  const [spareUnit, setSpareUnit] = useState('قطعة');
  const [spareMin, setSpareMin] = useState('');
  const [spareError, setSpareError] = useState<string | null>(null);

  // تأكيد الحذف
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'material'; item: StockItem }
    | { kind: 'spare'; part: SparePart }
    | { kind: 'withdrawal'; entry: Withdrawal }
    | null
  >(null);

  const totals = useMemo(() => {
    const sum = (pred: (m: StockItem) => boolean) => {
      const list = materials.filter(pred);
      return {
        sheets: round2(list.reduce((s, m) => s + m.sheets, 0)),
        kg: round2(list.reduce((s, m) => s + m.weightKg, 0)),
      };
    };
    const criticalMaterials = materials.filter((m) => stockStatus(m.sheets, m.minSheets) === 'critical');
    const criticalSpares = spareParts.filter((p) => stockStatus(p.qty, p.minQty) === 'critical');
    return {
      steel: sum((m) => m.material.includes('صاج')),
      stainless: sum((m) => m.material.includes('ستانلس')),
      aluCopper: sum((m) => m.material.includes('ألمونيوم') || m.material.includes('نحاس')),
      criticalMaterials,
      criticalSpares,
      criticalCount: criticalMaterials.length + criticalSpares.length,
    };
  }, [materials, spareParts]);

  /** آخر سحب لكل خامة، من سجل السحب نفسه */
  const lastWithdrawalOf = (itemId: string) => {
    const dates = withdrawals.filter((w) => w.itemId === itemId).map((w) => w.date);
    return dates.length ? dates.sort().at(-1)! : null;
  };

  const sortedWithdrawals = useMemo(
    () => [...withdrawals].sort((a, b) => b.date.localeCompare(a.date)),
    [withdrawals],
  );

  // ——— خامات ———
  function openAddMaterial() {
    setEditingMatId(null);
    setMatChoice(INVENTORY_MATERIALS[0]);
    setMatOther('');
    setMatThickness('1');
    setMatSheets('');
    setMatWeight('');
    setMatMin('');
    setMatError(null);
    setMatFormOpen(true);
  }

  function openEditMaterial(item: StockItem) {
    setEditingMatId(item.id);
    if ((INVENTORY_MATERIALS as readonly string[]).includes(item.material)) {
      setMatChoice(item.material);
      setMatOther('');
    } else {
      setMatChoice('أخرى');
      setMatOther(item.material);
    }
    setMatThickness(String(item.thickness));
    setMatSheets(String(item.sheets));
    setMatWeight(String(item.weightKg));
    setMatMin(String(item.minSheets));
    setMatError(null);
    setMatFormOpen(true);
  }

  async function saveMaterial() {
    const material = matChoice === 'أخرى' ? matOther.trim() : matChoice;
    const thickness = Number(matThickness);
    const sheets = Number(matSheets);
    const weightKg = Number(matWeight) || 0;
    const minSheets = Number(matMin) || 0;
    if (!material) return setMatError('اكتب اسم الخامة الأول.');
    if (!thickness || thickness <= 0) return setMatError('اكتب تخن اللوح بالملي، زي 1.5.');
    if (!matSheets || sheets < 0 || (!editingMatId && sheets <= 0))
      return setMatError('اكتب عدد الألواح اللي داخلة المخزون.');
    if (weightKg < 0 || minSheets < 0)
      return setMatError('الوزن والحد الأدنى ما ينفعش يبقوا بالسالب.');

    const body = {
      material,
      thickness,
      sheets: round2(sheets),
      weightKg: round2(weightKg),
      minSheets,
    };
    try {
      if (editingMatId) {
        await api.patch(`/inventory/materials/${editingMatId}`, body);
        await load();
        showToast('اتعدلت الخامة بنجاح');
      } else {
        // لو نفس الخامة والتخن موجودين، السيرفر بيضيف الشحنة على الموجود
        const res = await api.post<{ item: StockItem; merged: boolean }>(
          '/inventory/materials',
          body,
        );
        await load();
        showToast(
          res.merged
            ? `اتضافت الشحنة على الموجود: ${stockLabel(res.item)} بقى ${fmtNum(res.item.sheets)} لوح`
            : 'اتضافت الخامة للمخزون بنجاح',
        );
      }
      setMatFormOpen(false);
    } catch (e) {
      showToast(e instanceof ApiError ? e.message : 'حصلت مشكلة، جرّب تاني على مهلك.');
    }
  }

  // ——— سحب خامات ———
  const withdrawItem = materials.find((m) => m.id === withdrawItemId) ?? null;

  function openWithdraw(preselectId?: string) {
    const first = materials.find((m) => m.sheets > 0) ?? materials[0];
    setWithdrawItemId(preselectId ?? first?.id ?? '');
    setWithdrawQty('1');
    setWithdrawFor('شغل داخلي');
    setWithdrawError(null);
    setWithdrawOpen(true);
  }

  function stepWithdrawQty(delta: number) {
    const next = round2((Number(withdrawQty) || 0) + delta);
    setWithdrawQty(String(Math.max(0.25, next)));
  }

  async function saveWithdrawal() {
    if (!withdrawItem) return setWithdrawError('اختار الخامة اللي هتسحب منها الأول.');
    const qty = Number(withdrawQty);
    if (!qty || qty <= 0)
      return setWithdrawError('اكتب الكمية المسحوبة باللوح، وممكن تبقى كسر زي 0.5 أو 1.25.');
    if (qty > withdrawItem.sheets)
      return setWithdrawError(
        `الكمية أكبر من الموجود. المتاح من ${stockLabel(withdrawItem)} هو ${fmtNum(withdrawItem.sheets)} لوح بس.`,
      );

    // السيرفر بينقص الكمية والوزن بنفس النسبة وبيسجل مين سحب
    const ok = await run(
      async () => {
        await api.post('/inventory/withdrawals', {
          itemId: withdrawItem.id,
          qty: round2(qty),
          orderLabel: withdrawFor,
        });
      },
      `اتسجل سحب ${fmtNum(qty)} لوح من ${stockLabel(withdrawItem)} — المتبقي ${fmtNum(round2(withdrawItem.sheets - qty))} لوح`,
    );
    if (ok) setWithdrawOpen(false);
  }

  // ——— قطع غيار ———
  function openAddSpare() {
    setEditingSpareId(null);
    setSpareName('');
    setSpareQty('');
    setSpareUnit('قطعة');
    setSpareMin('');
    setSpareError(null);
    setSpareFormOpen(true);
  }

  function openEditSpare(part: SparePart) {
    setEditingSpareId(part.id);
    setSpareName(part.name);
    setSpareQty(String(part.qty));
    setSpareUnit(part.unit);
    setSpareMin(String(part.minQty));
    setSpareError(null);
    setSpareFormOpen(true);
  }

  async function saveSpare() {
    const qty = Number(spareQty);
    const minQty = Number(spareMin) || 0;
    if (!spareName.trim()) return setSpareError('اكتب اسم القطعة الأول.');
    if (!spareQty || qty < 0) return setSpareError('اكتب المتبقي من القطعة دلوقتي.');
    if (!spareUnit.trim()) return setSpareError('اكتب الوحدة، زي قطعة أو لتر.');
    if (minQty < 0) return setSpareError('الحد الأدنى ما ينفعش يبقى بالسالب.');

    const body = { name: spareName.trim(), qty: round2(qty), unit: spareUnit.trim(), minQty };
    const ok = await run(
      async () => {
        if (editingSpareId) await api.patch(`/inventory/spare-parts/${editingSpareId}`, body);
        else await api.post('/inventory/spare-parts', body);
      },
      editingSpareId ? 'اتعدلت القطعة بنجاح' : 'اتضافت القطعة بنجاح',
    );
    if (ok) setSpareFormOpen(false);
  }

  // ——— حذف ———
  async function confirmDelete() {
    if (!deleteTarget) return;
    let ok = false;
    if (deleteTarget.kind === 'material') {
      ok = await run(async () => {
        await api.del(`/inventory/materials/${deleteTarget.item.id}`);
      }, 'اتحذفت الخامة من المخزون');
    } else if (deleteTarget.kind === 'spare') {
      ok = await run(async () => {
        await api.del(`/inventory/spare-parts/${deleteTarget.part.id}`);
      }, 'اتحذفت القطعة بنجاح');
    } else {
      // حذف سجل السحب بيرجّع الكمية والوزن للمخزون في السيرفر
      const entry = deleteTarget.entry;
      ok = await run(async () => {
        await api.del(`/inventory/withdrawals/${entry.id}`);
      }, `اتحذف سجل السحب ورجعت ${fmtNum(entry.qty)} لوح للمخزون`);
    }
    if (ok) setDeleteTarget(null);
  }

  const deleteMessage =
    deleteTarget?.kind === 'material'
      ? `متأكد إنك عايز تحذف «${stockLabel(deleteTarget.item)}» من المخزون؟ الحذف ده مش هيترجع فيه.`
      : deleteTarget?.kind === 'spare'
        ? `متأكد إنك عايز تحذف «${deleteTarget.part.name}»؟ الحذف ده مش هيترجع فيه.`
        : deleteTarget?.kind === 'withdrawal'
          ? `متأكد إنك عايز تحذف سجل سحب ${fmtNum(deleteTarget.entry.qty)} لوح من «${deleteTarget.entry.itemLabel}»؟ الكمية دي هترجع للمخزون تاني.`
          : '';

  function materialActions(item: StockItem) {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => openWithdraw(item.id)}
          className="flex min-h-10 items-center gap-1 whitespace-nowrap rounded-lg bg-blue-600 px-2.5 py-1.5 text-sm font-black text-white transition hover:bg-blue-700"
        >
          <PackageMinus className="h-4 w-4" />
          سحب
        </button>
        {canManage && (
          <RowActions
            onEdit={() => openEditMaterial(item)}
            onDelete={() => setDeleteTarget({ kind: 'material', item })}
          />
        )}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="page-enter space-y-5">
        <PageHeader
          title="المخزون والنواقص"
          description="هنا ألواح الخامات وقطع الغيار: الموجود قد إيه، وإيه قرب يخلص ومحتاج طلب."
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
        title="المخزون والنواقص"
        description="هنا ألواح الخامات وقطع الغيار: الموجود قد إيه، وإيه قرب يخلص ومحتاج طلب."
        action={
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={() => openWithdraw()} className={primaryBtn}>
              <PackageMinus className="h-5 w-5" />
              تسجيل سحب خامات
            </button>
            {canManage && (
              <button type="button" onClick={openAddMaterial} className={secondaryBtn}>
                <Plus className="h-5 w-5" />
                إضافة خامة / شحنة جديدة
              </button>
            )}
          </div>
        }
      />

      {/* كروت الأرقام */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="إجمالي ألواح الصاج"
          value={fmtNum(totals.steel.sheets)}
          unit="لوح"
          subtitle={`الوزن التقريبي ${fmtNum(totals.steel.kg)} كجم`}
          icon={Layers}
          iconClass="bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
        />
        <KpiCard
          title="ألواح ستانلس ستيل"
          value={fmtNum(totals.stainless.sheets)}
          unit="لوح"
          subtitle={`الوزن التقريبي ${fmtNum(totals.stainless.kg)} كجم`}
          icon={Layers}
          iconClass="bg-blue-100 text-blue-600 dark:bg-blue-950 dark:text-blue-400"
        />
        <KpiCard
          title="ألمونيوم ونحاس"
          value={fmtNum(totals.aluCopper.sheets)}
          unit="لوح"
          subtitle={`الوزن التقريبي ${fmtNum(totals.aluCopper.kg)} كجم`}
          icon={Boxes}
          iconClass="bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400"
        />
        <KpiCard
          title="النواقص الحرجة"
          value={fmtNum(totals.criticalCount)}
          unit="صنف"
          subtitle={
            totals.criticalCount > 0
              ? 'أقل من الحد الأدنى ومحتاجة طلب بسرعة'
              : 'كل حاجة فوق الحد الأدنى'
          }
          icon={AlertTriangle}
          iconClass="bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400"
          badge={
            totals.criticalCount > 0
              ? { text: 'محتاجة طلب', className: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' }
              : { text: 'تمام', className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' }
          }
        />
      </div>

      {/* تنبيه النواقص الحرجة */}
      {totals.criticalCount > 0 && (
        <Card className="border-red-300 bg-red-50 p-5 dark:border-red-900 dark:bg-red-950/40">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-6 w-6 text-red-600 dark:text-red-400" />
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              تنبيه: حاجات ناقصة ومحتاجة طلب
            </h3>
          </div>
          <ul className="mt-4 space-y-2.5">
            {totals.criticalMaterials.map((m) => (
              <li
                key={m.id}
                className="rounded-2xl bg-white px-4 py-3 text-base font-bold text-slate-800 dark:bg-slate-900 dark:text-slate-100"
              >
                {stockLabel(m)}: باقي {fmtNum(m.sheets)} لوح بس، والحد الأدنى{' '}
                {fmtNum(m.minSheets)} لوح — اطلب شحنة.
              </li>
            ))}
            {totals.criticalSpares.map((p) => (
              <li
                key={p.id}
                className="rounded-2xl bg-white px-4 py-3 text-base font-bold text-slate-800 dark:bg-slate-900 dark:text-slate-100"
              >
                {p.name}: باقي {fmtNum(p.qty)} {p.unit} بس، والحد الأدنى {fmtNum(p.minQty)}{' '}
                {p.unit} — اطلب منها.
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* جدول الخامات — كمبيوتر */}
      <Card className="hidden overflow-hidden md:block">
        <h3 className="px-5 pt-5 text-lg font-black text-slate-900 dark:text-white">
          ألواح الخامات في المخزون
        </h3>
        <div className="overflow-x-auto p-2 sm:p-3">
          <table className="w-full min-w-[880px] border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className={thClass}>نوع الخامة</th>
                <th className={thClass}>التخن (مم)</th>
                <th className={thClass}>العدد الحالي (لوح)</th>
                <th className={thClass}>الوزن التقريبي (كجم)</th>
                <th className={thClass}>الحد الأدنى (لوح)</th>
                <th className={thClass}>آخر سحب</th>
                <th className={thClass}>حالة المخزون</th>
                <th className={thClass}>إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {materials.map((m) => {
                const chip = stockStatusChip[stockStatus(m.sheets, m.minSheets)];
                return (
                  <tr
                    key={m.id}
                    className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/50"
                  >
                    <td className={`${tdClass} font-black`}>{m.material}</td>
                    <td className={tdClass}>{fmtThickness(m.thickness)}</td>
                    <td className={`${tdClass} font-black`}>{fmtNum(m.sheets)}</td>
                    <td className={tdClass}>{fmtNum(m.weightKg)}</td>
                    <td className={tdClass}>{fmtNum(m.minSheets)}</td>
                    <td className={tdClass}>{fmtDate(lastWithdrawalOf(m.id))}</td>
                    <td className="px-3 py-3.5">
                      <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-black ${chip.className}`}>
                        {chip.label}
                      </span>
                    </td>
                    <td className="px-3 py-3">{materialActions(m)}</td>
                  </tr>
                );
              })}
              {materials.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-base font-bold text-slate-500 dark:text-slate-400">
                    المخزون فاضي. اضغط «إضافة خامة / شحنة جديدة» وابدأ.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* كروت الخامات — موبايل */}
      <div className="space-y-3 md:hidden">
        <h3 className="text-lg font-black text-slate-900 dark:text-white">ألواح الخامات في المخزون</h3>
        {materials.map((m) => {
          const chip = stockStatusChip[stockStatus(m.sheets, m.minSheets)];
          return (
            <Card key={m.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="text-base font-black text-slate-900 dark:text-white">{stockLabel(m)}</p>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-black ${chip.className}`}>
                  {chip.label}
                </span>
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-50 px-2 py-2 dark:bg-slate-800">
                  <dt className="text-xs font-bold text-slate-500 dark:text-slate-400">الموجود (لوح)</dt>
                  <dd className="text-base font-black text-slate-900 dark:text-white">{fmtNum(m.sheets)}</dd>
                </div>
                <div className="rounded-xl bg-slate-50 px-2 py-2 dark:bg-slate-800">
                  <dt className="text-xs font-bold text-slate-500 dark:text-slate-400">الوزن (كجم)</dt>
                  <dd className="text-base font-black text-slate-900 dark:text-white">{fmtNum(m.weightKg)}</dd>
                </div>
                <div className="rounded-xl bg-slate-50 px-2 py-2 dark:bg-slate-800">
                  <dt className="text-xs font-bold text-slate-500 dark:text-slate-400">الحد الأدنى</dt>
                  <dd className="text-base font-black text-slate-900 dark:text-white">{fmtNum(m.minSheets)}</dd>
                </div>
              </dl>
              <p className="mt-2.5 text-sm font-bold text-slate-500 dark:text-slate-400">
                آخر سحب: {fmtDate(lastWithdrawalOf(m.id))}
              </p>
              <div className="mt-3">{materialActions(m)}</div>
            </Card>
          );
        })}
        {materials.length === 0 && (
          <Card className="p-8 text-center text-base font-bold text-slate-500 dark:text-slate-400">
            المخزون فاضي. اضغط «إضافة خامة / شحنة جديدة» وابدأ.
          </Card>
        )}
      </div>

      {/* قطع الغيار والمستهلكات */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
          <div className="flex items-center gap-2.5">
            <Wrench className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              قطع الغيار والمستهلكات
            </h3>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={openAddSpare}
              className="flex min-h-11 items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-base font-black text-white transition hover:bg-blue-700"
            >
              <Plus className="h-5 w-5" />
              إضافة قطعة
            </button>
          )}
        </div>

        {/* جدول — كمبيوتر */}
        <div className="hidden overflow-x-auto p-2 sm:p-3 md:block">
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className={thClass}>الاسم</th>
                <th className={thClass}>المتبقي</th>
                <th className={thClass}>الوحدة</th>
                <th className={thClass}>الحد الأدنى</th>
                <th className={thClass}>الحالة</th>
                {canManage && <th className={thClass}>إجراءات</th>}
              </tr>
            </thead>
            <tbody>
              {spareParts.map((p) => {
                const chip = spareStatusChip[stockStatus(p.qty, p.minQty)];
                return (
                  <tr
                    key={p.id}
                    className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/50"
                  >
                    <td className={`${tdClass} whitespace-normal font-black`}>{p.name}</td>
                    <td className={`${tdClass} font-black`}>{fmtNum(p.qty)}</td>
                    <td className={tdClass}>{p.unit}</td>
                    <td className={tdClass}>{fmtNum(p.minQty)}</td>
                    <td className="px-3 py-3.5">
                      <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-black ${chip.className}`}>
                        {chip.label}
                      </span>
                    </td>
                    {canManage && (
                      <td className="px-3 py-3">
                        <RowActions
                          onEdit={() => openEditSpare(p)}
                          onDelete={() => setDeleteTarget({ kind: 'spare', part: p })}
                        />
                      </td>
                    )}
                  </tr>
                );
              })}
              {spareParts.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-base font-bold text-slate-500 dark:text-slate-400">
                    ما فيش قطع غيار مسجلة لسه.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* كروت — موبايل */}
        <div className="space-y-3 p-4 md:hidden">
          {spareParts.map((p) => {
            const chip = spareStatusChip[stockStatus(p.qty, p.minQty)];
            return (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-base font-black text-slate-900 dark:text-white">{p.name}</p>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-black ${chip.className}`}>
                    {chip.label}
                  </span>
                </div>
                <p className="mt-2 text-base font-bold text-slate-700 dark:text-slate-200">
                  المتبقي: {fmtNum(p.qty)} {p.unit}
                  <span className="text-sm text-slate-500 dark:text-slate-400">
                    {' '}· الحد الأدنى {fmtNum(p.minQty)} {p.unit}
                  </span>
                </p>
                {canManage && (
                  <div className="mt-3">
                    <RowActions
                      onEdit={() => openEditSpare(p)}
                      onDelete={() => setDeleteTarget({ kind: 'spare', part: p })}
                    />
                  </div>
                )}
              </div>
            );
          })}
          {spareParts.length === 0 && (
            <p className="py-6 text-center text-base font-bold text-slate-500 dark:text-slate-400">
              ما فيش قطع غيار مسجلة لسه.
            </p>
          )}
        </div>
      </Card>

      {/* سجل السحب */}
      <Card className="overflow-hidden">
        <div className="flex items-center gap-2.5 px-5 pt-5">
          <History className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          <h3 className="text-lg font-black text-slate-900 dark:text-white">سجل سحب الخامات</h3>
        </div>
        {sortedWithdrawals.length === 0 ? (
          <p className="px-5 py-8 text-center text-base font-bold text-slate-500 dark:text-slate-400">
            لسه ما اتسجلش أي سحب. لما تسحب ألواح لشغلانة، سجلها من زرار «تسجيل سحب خامات».
          </p>
        ) : (
          <>
            <div className="hidden overflow-x-auto p-2 sm:p-3 md:block">
              <table className="w-full min-w-[720px] border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className={thClass}>التاريخ</th>
                    <th className={thClass}>الخامة</th>
                    <th className={thClass}>الكمية (لوح)</th>
                    <th className={thClass}>لطلبية مين؟</th>
                    <th className={thClass}>سجّلها</th>
                    {canManage && <th className={thClass}>إجراءات</th>}
                  </tr>
                </thead>
                <tbody>
                  {sortedWithdrawals.map((w) => (
                    <tr
                      key={w.id}
                      className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/50"
                    >
                      <td className={tdClass}>{fmtDate(w.date)}</td>
                      <td className={`${tdClass} font-black`}>{w.itemLabel}</td>
                      <td className={`${tdClass} font-black`}>{fmtNum(w.qty)}</td>
                      <td className={`${tdClass} whitespace-normal`}>{w.orderLabel}</td>
                      <td className={tdClass}>{w.by}</td>
                      {canManage && (
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ kind: 'withdrawal', entry: w })}
                            aria-label="حذف"
                            className="flex min-h-10 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-sm font-bold text-red-600 transition hover:border-red-400 hover:bg-red-50 dark:border-red-900 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950"
                          >
                            <Trash2 className="h-4 w-4" />
                            حذف
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-3 p-4 md:hidden">
              {sortedWithdrawals.map((w) => (
                <div key={w.id} className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                  <p className="text-base font-black text-slate-900 dark:text-white">
                    {fmtNum(w.qty)} لوح — {w.itemLabel}
                  </p>
                  <p className="mt-1.5 text-sm font-bold text-slate-500 dark:text-slate-400">
                    {fmtDate(w.date)} · لطلبية: {w.orderLabel} · سجّلها {w.by}
                  </p>
                  {canManage && (
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: 'withdrawal', entry: w })}
                        aria-label="حذف"
                        className="flex min-h-10 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-sm font-bold text-red-600 transition hover:border-red-400 hover:bg-red-50 dark:border-red-900 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950"
                      >
                        <Trash2 className="h-4 w-4" />
                        حذف
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      {/* نافذة إضافة / تعديل خامة */}
      <Modal
        open={matFormOpen}
        title={editingMatId ? 'تعديل الخامة' : 'إضافة خامة / شحنة جديدة'}
        onClose={() => setMatFormOpen(false)}
        footer={
          <>
            <button type="button" onClick={saveMaterial} className={`${primaryBtn} flex-1 justify-center`}>
              {editingMatId ? 'حفظ التعديل' : 'إضافة للمخزون'}
            </button>
            <button type="button" onClick={() => setMatFormOpen(false)} className={cancelBtn}>
              إلغاء
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="الخامة">
            <SelectInput value={matChoice} onChange={(e) => setMatChoice(e.target.value)}>
              {INVENTORY_MATERIALS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
              <option value="أخرى">أخرى — هكتب اسمها بنفسي</option>
            </SelectInput>
          </Field>
          {matChoice === 'أخرى' && (
            <Field label="اسم الخامة">
              <TextInput
                value={matOther}
                onChange={(e) => setMatOther(e.target.value)}
                placeholder="مثال: صاج أسود"
                autoFocus
              />
            </Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="التخن (مم)">
              <NumberInput value={matThickness} onChange={(e) => setMatThickness(e.target.value)} step="0.5" placeholder="1.5" />
            </Field>
            <Field label={editingMatId ? 'العدد الحالي (لوح)' : 'عدد الألواح الداخلة'}>
              <NumberInput value={matSheets} onChange={(e) => setMatSheets(e.target.value)} step="0.25" placeholder="10" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="الوزن الإجمالي (كجم)">
              <NumberInput value={matWeight} onChange={(e) => setMatWeight(e.target.value)} placeholder="800" />
            </Field>
            <Field label="الحد الأدنى (لوح)" hint="لو العدد نزل عنه هننبهك">
              <NumberInput value={matMin} onChange={(e) => setMatMin(e.target.value)} placeholder="5" />
            </Field>
          </div>
          {!editingMatId && (
            <SummaryBox>
              <p>
                لو نفس الخامة والتخن موجودين في المخزون، الشحنة دي هتتضاف عليهم على طول.
              </p>
            </SummaryBox>
          )}
          <FormError message={matError} />
        </div>
      </Modal>

      {/* نافذة تسجيل سحب */}
      <Modal
        open={withdrawOpen}
        title="تسجيل سحب خامات"
        onClose={() => setWithdrawOpen(false)}
        footer={
          <>
            <button type="button" onClick={saveWithdrawal} className={`${primaryBtn} flex-1 justify-center`}>
              <CircleCheck className="h-5 w-5" />
              تأكيد السحب
            </button>
            <button type="button" onClick={() => setWithdrawOpen(false)} className={cancelBtn}>
              إلغاء
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="هتسحب من خامة إيه؟">
            <SelectInput value={withdrawItemId} onChange={(e) => setWithdrawItemId(e.target.value)}>
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {stockLabel(m)} — المتاح {fmtNum(m.sheets)} لوح
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label="الكمية المسحوبة (لوح)" hint="ممكن تبقى كسر: ربع لوح 0.25، نص لوح 0.5">
            <div className="flex items-stretch gap-2.5">
              <button
                type="button"
                onClick={() => stepWithdrawQty(-0.25)}
                aria-label="قلل ربع لوح"
                className="flex min-h-12 w-14 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 transition hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Minus className="h-6 w-6" />
              </button>
              <NumberInput
                value={withdrawQty}
                onChange={(e) => setWithdrawQty(e.target.value)}
                step="0.25"
                placeholder="1"
              />
              <button
                type="button"
                onClick={() => stepWithdrawQty(0.25)}
                aria-label="زوّد ربع لوح"
                className="flex min-h-12 w-14 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 transition hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Plus className="h-6 w-6" />
              </button>
            </div>
          </Field>
          <Field label="لطلبية مين؟">
            <SelectInput value={withdrawFor} onChange={(e) => setWithdrawFor(e.target.value)}>
              <option value="شغل داخلي">شغل داخلي</option>
              {orders.map((o) => (
                <option key={o.id} value={o.clientName}>
                  {o.clientName} — {o.details}
                </option>
              ))}
            </SelectInput>
          </Field>
          {withdrawItem && (
            <SummaryBox>
              <p>
                المتاح دلوقتي: <strong>{fmtNum(withdrawItem.sheets)} لوح</strong> من{' '}
                {stockLabel(withdrawItem)}
              </p>
              <p>
                بعد السحب هيتبقى:{' '}
                <strong>
                  {fmtNum(round2(withdrawItem.sheets - (Number(withdrawQty) || 0)))} لوح
                </strong>
              </p>
            </SummaryBox>
          )}
          <FormError message={withdrawError} />
        </div>
      </Modal>

      {/* نافذة إضافة / تعديل قطعة غيار */}
      <Modal
        open={spareFormOpen}
        title={editingSpareId ? 'تعديل قطعة الغيار' : 'إضافة قطعة غيار'}
        onClose={() => setSpareFormOpen(false)}
        footer={
          <>
            <button type="button" onClick={saveSpare} className={`${primaryBtn} flex-1 justify-center`}>
              {editingSpareId ? 'حفظ التعديل' : 'إضافة القطعة'}
            </button>
            <button type="button" onClick={() => setSpareFormOpen(false)} className={cancelBtn}>
              إلغاء
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="اسم القطعة">
            <TextInput
              value={spareName}
              onChange={(e) => setSpareName(e.target.value)}
              placeholder="مثال: عدسات ليزر مقاس 2 بوصة"
              autoFocus
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="المتبقي دلوقتي">
              <NumberInput value={spareQty} onChange={(e) => setSpareQty(e.target.value)} step="0.5" placeholder="3" />
            </Field>
            <Field label="الوحدة">
              <TextInput value={spareUnit} onChange={(e) => setSpareUnit(e.target.value)} placeholder="قطعة" />
            </Field>
          </div>
          <Field label="الحد الأدنى" hint="لو المتبقي نزل عنه هننبهك إنها نقص حرج">
            <NumberInput value={spareMin} onChange={(e) => setSpareMin(e.target.value)} placeholder="2" />
          </Field>
          <FormError message={spareError} />
        </div>
      </Modal>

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
