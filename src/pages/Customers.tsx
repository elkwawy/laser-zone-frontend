import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlarmClock,
  Banknote,
  CircleCheck,
  CreditCard,
  Download,
  HandCoins,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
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
  SelectInput,
  SummaryBox,
  TextInput,
} from '../components/FormFields';
import { ApiError, api } from '../lib/api';
import { downloadCsv, fmtDate, fmtMoney, fmtNum, todayISO } from '../lib/format';
import { MATERIALS } from '../data/expenses';
import {
  discountOf,
  lookupMinutePrice,
  type MaterialSource,
  type Order,
} from '../data/orders';

type PayFilter = 'الكل' | 'تم السداد' | 'متبقي' | 'مستحق اليوم';
type SourceFilter = 'الكل' | MaterialSource;

const thClass =
  'whitespace-nowrap px-3 py-3 text-right text-sm font-black text-slate-500 dark:text-slate-400';
const tdClass = 'whitespace-nowrap px-3 py-3.5 text-[15px] font-bold text-slate-800 dark:text-slate-100';

/** المتبقي بيتحسب على السعر النهائي المتفق عليه، مش المحسوب */
function remainingOf(o: Order) {
  return Math.max(0, o.finalTotal - o.paid);
}

/** سطر صغير تحت الإجمالي بيشرح الخصم أو الزيادة، لو في فرق عن المحسوب */
function discountLine(o: Order): string | null {
  if (o.discountAmount > 0)
    return `محسوب ${fmtNum(o.computedTotal)} − خصم ${fmtNum(o.discountAmount)} (${fmtNum(o.discountPercent)}%)`;
  if (o.discountAmount < 0)
    return `محسوب ${fmtNum(o.computedTotal)} + زيادة ${fmtNum(-o.discountAmount)}`;
  return null;
}

type OrderStatus = 'paid' | 'due-today' | 'overdue' | 'pending';

function statusOf(o: Order, today: string): OrderStatus {
  if (remainingOf(o) <= 0) return 'paid';
  if (o.dueDate && o.dueDate < today) return 'overdue';
  if (o.dueDate === today) return 'due-today';
  return 'pending';
}

const statusChip: Record<OrderStatus, { label: string; className: string }> = {
  paid: {
    label: 'تم السداد بالكامل',
    className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  },
  'due-today': {
    label: 'مستحق اليوم — تذكير',
    className: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
  },
  overdue: {
    label: 'متأخر عن ميعاده',
    className: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
  },
  pending: {
    label: 'متبقي — موعد آجل',
    className: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  },
};

/** شكل الطلبية زي ما بترجع من الباك إند (الحقول اللي مش منطبقة بترجع null) */
interface ApiOrder extends Omit<Order, 'materialCost' | 'operationCost' | 'material' | 'thickness' | 'minutePrice' | 'minutes'> {
  materialCost: number | null;
  operationCost: number | null;
  material: string | null;
  thickness: number | null;
  minutePrice: number | null;
  minutes: number | null;
  remaining: number;
}

const fromApi = (o: ApiOrder): Order => ({
  ...o,
  materialCost: o.materialCost ?? undefined,
  operationCost: o.operationCost ?? undefined,
  material: o.material ?? undefined,
  thickness: o.thickness ?? undefined,
  minutePrice: o.minutePrice ?? undefined,
  minutes: o.minutes ?? undefined,
});

const errMessage = (e: unknown) =>
  e instanceof ApiError ? e.message : 'حصلت مشكلة، جرّب تاني على مهلك.';

export default function Customers() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const savingRef = useRef(false);
  const { showToast, toastNode } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await api.get<ApiOrder[]>('/orders');
      setOrders(data.map(fromApi));
    } catch (e) {
      setLoadError(errMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  const [searchParams] = useSearchParams();
  const today = todayISO();

  const [search, setSearch] = useState('');
  const [payFilter, setPayFilter] = useState<PayFilter>('الكل');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('الكل');

  // نموذج إضافة / تعديل طلبية
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [clientName, setClientName] = useState('');
  const [details, setDetails] = useState('');
  const [orderDate, setOrderDate] = useState(today);
  const [source, setSource] = useState<MaterialSource>('factory');
  const [materialCost, setMaterialCost] = useState('');
  const [operationCost, setOperationCost] = useState('');
  const [material, setMaterial] = useState<string>(MATERIALS[0]);
  const [thickness, setThickness] = useState('1');
  const [minutePrice, setMinutePrice] = useState(String(lookupMinutePrice(MATERIALS[0], 1)));
  const [minutes, setMinutes] = useState('');
  // السعر والخصم: النهائي المتفق عليه ممكن يختلف عن المحسوب
  const [discountAmountStr, setDiscountAmountStr] = useState('0');
  const [discountPercentStr, setDiscountPercentStr] = useState('0');
  const [finalTotalStr, setFinalTotalStr] = useState('0');
  /**
   * السعر النهائي المتفق عليه لو المستخدم حدده بنفسه (بخصم أو برقم نهائي).
   * طول ما هو null، النهائي ماشي ورا المحسوب والخصم صفر.
   * أول ما يتحدد، يفضل ثابت لو المحسوب اتغير (دقايق فعلية مثلًا)
   * والخصم هو اللي يتظبط على الفرق.
   */
  const agreedFinalRef = useRef<number | null>(null);
  const [paidNow, setPaidNow] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // تسجيل دفعة
  const [payTarget, setPayTarget] = useState<Order | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payError, setPayError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<Order | null>(null);

  useEffect(() => {
    if (searchParams.get('new') === '1') openAddForm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totals = useMemo(() => {
    const total = orders.reduce((s, o) => s + o.finalTotal, 0);
    const collected = orders.reduce((s, o) => s + o.paid, 0);
    const dueToday = orders.filter((o) => statusOf(o, today) === 'due-today');
    return {
      total,
      collected,
      remaining: total - collected,
      dueTodayCount: dueToday.length,
      dueTodaySum: dueToday.reduce((s, o) => s + remainingOf(o), 0),
      dueToday,
    };
  }, [orders, today]);

  const visible = useMemo(() => {
    const q = search.trim();
    return orders.filter((o) => {
      if (q && !`${o.clientName} ${o.details}`.includes(q)) return false;
      if (sourceFilter !== 'الكل' && o.source !== sourceFilter) return false;
      const st = statusOf(o, today);
      if (payFilter === 'تم السداد' && st !== 'paid') return false;
      if (payFilter === 'متبقي' && st === 'paid') return false;
      if (payFilter === 'مستحق اليوم' && st !== 'due-today' && st !== 'overdue') return false;
      return true;
    });
  }, [orders, search, payFilter, sourceFilter, today]);

  /** السعر المحسوب من خانات التكلفة، قبل أي خصم أو اتفاق */
  const formComputed =
    source === 'factory'
      ? (Number(materialCost) || 0) + (Number(operationCost) || 0)
      : (Number(minutePrice) || 0) * (Number(minutes) || 0);
  const formFinal = Number(finalTotalStr) || 0;
  const formDiscount = discountOf(formComputed, formFinal);
  const formRemaining = Math.max(0, formFinal - (Number(paidNow) || 0));

  /**
   * لما السعر المحسوب يتغير (تكلفة أو دقايق اتعدلت):
   * لو لسه ما فيش سعر نهائي متفق عليه، النهائي يمشي ورا المحسوب والخصم صفر.
   * لو في اتفاق، النهائي يفضل ثابت والخصم يتظبط على الفرق الجديد.
   */
  useEffect(() => {
    const agreed = agreedFinalRef.current;
    if (agreed === null) {
      setFinalTotalStr(String(formComputed));
      setDiscountAmountStr('0');
      setDiscountPercentStr('0');
    } else {
      const d = discountOf(formComputed, agreed);
      setDiscountAmountStr(String(d.amount));
      setDiscountPercentStr(String(d.percent));
    }
    // بنشتغل بس لما المحسوب يتغير، عشان ما نزاحمش المستخدم وهو بيكتب الخصم
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formComputed]);

  /** تثبيت سعر نهائي متفق عليه وتظبيط خانات الخصم عليه */
  function applyFinal(final: number, keepField?: 'amount' | 'percent' | 'final') {
    agreedFinalRef.current =
      final === formComputed ? null : Math.max(0, Math.round(final * 100) / 100);
    const d = discountOf(formComputed, final);
    if (keepField !== 'amount') setDiscountAmountStr(String(d.amount));
    if (keepField !== 'percent') setDiscountPercentStr(String(d.percent));
    if (keepField !== 'final') setFinalTotalStr(String(final));
  }

  function onDiscountAmountChange(v: string) {
    setDiscountAmountStr(v);
    applyFinal(formComputed - (Number(v) || 0), 'amount');
  }

  function onDiscountPercentChange(v: string) {
    setDiscountPercentStr(v);
    const p = Number(v) || 0;
    applyFinal(Math.round(formComputed * (1 - p / 100) * 100) / 100, 'percent');
  }

  function onFinalTotalChange(v: string) {
    setFinalTotalStr(v);
    applyFinal(Number(v) || 0, 'final');
  }

  function openAddForm() {
    setEditingId(null);
    setClientName('');
    setDetails('');
    setOrderDate(todayISO());
    setSource('factory');
    setMaterialCost('');
    setOperationCost('');
    setMaterial(MATERIALS[0]);
    setThickness('1');
    setMinutePrice(String(lookupMinutePrice(MATERIALS[0], 1)));
    setMinutes('');
    agreedFinalRef.current = null;
    setDiscountAmountStr('0');
    setDiscountPercentStr('0');
    setFinalTotalStr('0');
    setPaidNow('');
    setDueDate('');
    setFormError(null);
    setFormOpen(true);
  }

  function openEditForm(o: Order) {
    setEditingId(o.id);
    setClientName(o.clientName);
    setDetails(o.details);
    setOrderDate(o.orderDate);
    setSource(o.source);
    setMaterialCost(o.materialCost ? String(o.materialCost) : '');
    setOperationCost(o.operationCost ? String(o.operationCost) : '');
    setMaterial(o.material ?? MATERIALS[0]);
    setThickness(o.thickness ? String(o.thickness) : '1');
    setMinutePrice(
      o.minutePrice ? String(o.minutePrice) : String(lookupMinutePrice(o.material ?? MATERIALS[0], o.thickness ?? 1)),
    );
    setMinutes(o.minutes ? String(o.minutes) : '');
    // لو كان في خصم أو زيادة متفق عليها، النهائي يفضل ثابت والخصم يتظبط
    agreedFinalRef.current = o.finalTotal !== o.computedTotal ? o.finalTotal : null;
    setDiscountAmountStr(String(o.discountAmount));
    setDiscountPercentStr(String(o.discountPercent));
    setFinalTotalStr(String(o.finalTotal));
    setPaidNow(String(o.paid));
    setDueDate(o.dueDate ?? '');
    setFormError(null);
    setFormOpen(true);
  }

  function onMaterialChange(m: string) {
    setMaterial(m);
    setMinutePrice(String(lookupMinutePrice(m, Number(thickness) || 1)));
  }

  function onThicknessChange(t: string) {
    setThickness(t);
    setMinutePrice(String(lookupMinutePrice(material, Number(t) || 1)));
  }

  async function saveOrder() {
    if (savingRef.current) return;
    if (!clientName.trim()) return setFormError('اكتب اسم العميل الأول.');
    if (!details.trim()) return setFormError('اكتب تفاصيل الشغلانة، زي: قص صاج 2 مم.');
    if (formComputed <= 0)
      return setFormError(
        source === 'factory'
          ? 'اكتب تكلفة الخامات وتكلفة التشغيل عشان نحسب السعر.'
          : 'اكتب سعر الدقيقة وعدد الدقايق عشان نحسب السعر.',
      );
    if (formFinal < 0)
      return setFormError('السعر النهائي ما ينفعش يبقى أقل من صفر، راجع الخصم.');
    const paid = Number(paidNow) || 0;
    if (paid > formFinal)
      return setFormError('المدفوع أكبر من السعر النهائي المتفق عليه، راجع الرقم.');
    if (formRemaining > 0 && !dueDate)
      return setFormError('لسه في مبلغ متبقي، حدد ميعاد دفعه عشان نفكرك بيه.');

    // السيرفر بيحسب المحسوب والخصم من التكاليف/الدقايق والنهائي المتفق عليه
    const payload = {
      clientName: clientName.trim(),
      details: details.trim(),
      orderDate,
      source,
      ...(source === 'factory'
        ? {
            materialCost: Number(materialCost) || 0,
            operationCost: Number(operationCost) || 0,
          }
        : {
            material,
            thickness: Number(thickness) || 1,
            minutePrice: Number(minutePrice) || 0,
            minutes: Number(minutes) || 0,
          }),
      finalTotal: formFinal,
      paid,
      dueDate: formRemaining > 0 ? dueDate : null,
    };
    savingRef.current = true;
    try {
      const saved = editingId
        ? await api.patch<ApiOrder>(`/orders/${editingId}`, payload)
        : await api.post<ApiOrder>('/orders', payload);
      const row = fromApi(saved);
      setOrders((list) =>
        editingId ? list.map((o) => (o.id === editingId ? row : o)) : [row, ...list],
      );
      setFormOpen(false);
      showToast(editingId ? 'اتعدلت الطلبية بنجاح' : 'اتسجلت الطلبية بنجاح');
    } catch (e) {
      setFormError(errMessage(e));
      showToast(errMessage(e));
    } finally {
      savingRef.current = false;
    }
  }

  function openPayment(o: Order) {
    setPayTarget(o);
    setPayAmount(String(remainingOf(o)));
    setPayError(null);
  }

  async function savePayment() {
    if (!payTarget || savingRef.current) return;
    const a = Number(payAmount);
    if (!a || a <= 0) return setPayError('اكتب المبلغ اللي العميل دفعه دلوقتي.');
    if (a > remainingOf(payTarget))
      return setPayError(`المبلغ أكبر من المتبقي (${fmtMoney(remainingOf(payTarget))}).`);
    savingRef.current = true;
    try {
      const res = await api.post<{ order: ApiOrder }>(`/orders/${payTarget.id}/payments`, {
        amount: a,
      });
      const row = fromApi(res.order);
      setOrders((list) => list.map((o) => (o.id === row.id ? row : o)));
      setPayTarget(null);
      showToast('اتسجلت الدفعة بنجاح');
    } catch (e) {
      setPayError(errMessage(e));
      showToast(errMessage(e));
    } finally {
      savingRef.current = false;
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || savingRef.current) return;
    savingRef.current = true;
    try {
      await api.del(`/orders/${deleteTarget.id}`);
      setOrders((list) => list.filter((o) => o.id !== deleteTarget.id));
      setDeleteTarget(null);
      showToast('اتحذفت الطلبية بنجاح');
    } catch (e) {
      showToast(errMessage(e));
    } finally {
      savingRef.current = false;
    }
  }

  function exportOverdue() {
    const rows: (string | number)[][] = [
      [
        'العميل',
        'تفاصيل العملية',
        'السعر المحسوب (ج.م)',
        'الخصم (ج.م) — السالب يعني زيادة',
        'نسبة الخصم %',
        'السعر النهائي المتفق عليه (ج.م)',
        'المدفوع (ج.م)',
        'المتبقي (ج.م)',
        'موعد دفع المتبقي',
      ],
      ...orders
        .filter((o) => remainingOf(o) > 0)
        .map((o) => [
          o.clientName,
          o.details,
          o.computedTotal,
          o.discountAmount,
          o.discountPercent,
          o.finalTotal,
          o.paid,
          remainingOf(o),
          fmtDate(o.dueDate),
        ]),
    ];
    downloadCsv('متأخرات-عملاء-ليزر-زوم.csv', rows);
    showToast('نزل كشف المتأخرات');
  }

  function orderActions(o: Order) {
    return (
      <div className="flex flex-nowrap items-center gap-1.5">
        {remainingOf(o) > 0 && (
          <button
            type="button"
            onClick={() => openPayment(o)}
            className="flex min-h-10 items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-600 px-2.5 py-1.5 text-sm font-black text-white transition hover:bg-emerald-700"
          >
            <HandCoins className="h-4 w-4" />
            تسجيل دفعة
          </button>
        )}
        <button
          type="button"
          onClick={() => openEditForm(o)}
          aria-label="تعديل"
          className="flex min-h-10 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-bold text-slate-700 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <Pencil className="h-4 w-4" />
          تعديل
        </button>
        <button
          type="button"
          onClick={() => setDeleteTarget(o)}
          aria-label="حذف"
          className="flex min-h-10 items-center gap-1 whitespace-nowrap rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-sm font-bold text-red-600 transition hover:border-red-400 hover:bg-red-50 dark:border-red-900 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950"
        >
          <Trash2 className="h-4 w-4" />
          حذف
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="page-enter">
        <Card className="p-8 text-center text-base font-black text-slate-700 dark:text-slate-200">
          بنحمّل...
        </Card>
        {toastNode}
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="page-enter">
        <Card className="p-8 text-center">
          <p className="text-base font-black text-slate-900 dark:text-white">{loadError}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-4 min-h-12 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white transition hover:bg-blue-700"
          >
            جرّب تاني
          </button>
        </Card>
        {toastNode}
      </div>
    );
  }

  return (
    <div className="page-enter space-y-5">
      <PageHeader
        title="حسابات العملاء وسجل الطلبيات"
        description="هنا طلبيات العملاء: مين دفع، ومين لسه عليه فلوس، وميعادها إمتى."
        action={
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={openAddForm}
              className="flex min-h-12 items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white shadow-sm transition hover:bg-blue-700"
            >
              <Plus className="h-5 w-5" />
              إضافة عميل / طلبية جديدة
            </button>
            <button
              type="button"
              onClick={exportOverdue}
              className="flex min-h-12 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base font-black text-slate-700 transition hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Download className="h-5 w-5" />
              تصدير المتأخرات
            </button>
          </div>
        }
      />

      {/* كروت الأرقام */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="إجمالي حسابات العملاء"
          value={fmtNum(totals.total)}
          unit="ج.م"
          subtitle="بالسعر النهائي المتفق عليه مع العملاء"
          icon={Users}
          iconClass="bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
        />
        <KpiCard
          title="المحصل (مدفوع)"
          value={fmtNum(totals.collected)}
          unit="ج.م"
          subtitle="فلوس دخلت المصنع فعلًا"
          icon={CircleCheck}
          iconClass="bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400"
        />
        <KpiCard
          title="المتبقي بره عند العملاء"
          value={fmtNum(totals.remaining)}
          unit="ج.م"
          subtitle="لسه ما اتحصلش"
          icon={CreditCard}
          iconClass="bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400"
        />
        <KpiCard
          title="مستحقات النهاردة"
          value={fmtNum(totals.dueTodaySum)}
          unit="ج.م"
          subtitle={`${totals.dueTodayCount} عميل المفروض يدفع النهاردة`}
          icon={AlarmClock}
          iconClass="bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400"
          badge={
            totals.dueTodayCount > 0
              ? { text: 'محتاجة متابعة', className: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' }
              : undefined
          }
        />
      </div>

      {/* تذكير مستحقات النهاردة */}
      {totals.dueToday.length > 0 && (
        <Card className="border-amber-300 bg-amber-50 p-5 dark:border-amber-900 dark:bg-amber-950/40">
          <div className="flex items-center gap-2.5">
            <AlarmClock className="h-6 w-6 text-amber-600 dark:text-amber-400" />
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              تذكير: فلوس المفروض تتدفع النهاردة
            </h3>
          </div>
          <ul className="mt-4 space-y-3">
            {totals.dueToday.map((o) => (
              <li
                key={o.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 dark:bg-slate-900"
              >
                <div>
                  <p className="text-base font-black text-slate-900 dark:text-white">{o.clientName}</p>
                  <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
                    المتبقي: {fmtMoney(remainingOf(o))} — {o.details}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openPayment(o)}
                  className="flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-base font-black text-white transition hover:bg-emerald-700"
                >
                  <Banknote className="h-5 w-5" />
                  تأكيد دفع
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* البحث والفلاتر */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_220px_220px]">
          <div className="relative">
            <Search className="pointer-events-none absolute right-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث باسم العميل أو تفاصيل الطلبية"
              className="min-h-12 w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-11 text-base font-bold text-slate-900 outline-none transition placeholder:font-semibold placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:ring-blue-900"
            />
          </div>
          <SelectInput
            value={payFilter}
            onChange={(e) => setPayFilter(e.target.value as PayFilter)}
            aria-label="حالة الدفع"
          >
            <option value="الكل">حالة الدفع: الكل</option>
            <option value="تم السداد">تم السداد بالكامل</option>
            <option value="متبقي">لسه عليه متبقي</option>
            <option value="مستحق اليوم">مستحق اليوم</option>
          </SelectInput>
          <SelectInput
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
            aria-label="نوع الخامة"
          >
            <option value="الكل">الخامة: الكل</option>
            <option value="factory">خاماتنا من المصنع</option>
            <option value="client">خامة العميل</option>
          </SelectInput>
        </div>
      </Card>

      {/* جدول الطلبيات — كمبيوتر */}
      <Card className="hidden overflow-hidden md:block">
        <h3 className="px-5 pt-5 text-lg font-black text-slate-900 dark:text-white">
          جدول العملاء والطلبيات
        </h3>
        <div className="overflow-x-auto p-2 sm:p-3">
          <table className="w-full min-w-[900px] border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className={thClass}>اسم العميل وتاريخ الطلب</th>
                <th className={thClass}>تفاصيل العملية</th>
                <th className={thClass}>الخامة</th>
                <th className={thClass}>الإجمالي النهائي (ج.م)</th>
                <th className={thClass}>المدفوع (ج.م)</th>
                <th className={thClass}>المتبقي (ج.م)</th>
                <th className={thClass}>موعد دفع المتبقي والحالة</th>
                <th className={thClass}>إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((o) => {
                const st = statusOf(o, today);
                return (
                  <tr
                    key={o.id}
                    className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/50"
                  >
                    <td className={`${tdClass} whitespace-normal font-black`}>
                      {o.clientName}
                      <span className="block text-xs font-bold text-slate-400 dark:text-slate-500">
                        طلب يوم {fmtDate(o.orderDate)}
                      </span>
                    </td>
                    <td className={`${tdClass} whitespace-normal`}>
                      {o.details}
                      <span className="block text-xs font-bold text-slate-400 dark:text-slate-500">
                        {o.source === 'factory'
                          ? 'الحساب: خامات + تشغيل'
                          : `الحساب بالدقيقة (${fmtNum(o.minutePrice ?? 0)} ج/دقيقة)`}
                      </span>
                    </td>
                    <td className="px-3 py-3.5">
                      <span
                        className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-black ${
                          o.source === 'factory'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                        }`}
                      >
                        {o.source === 'factory' ? 'من المصنع' : 'من العميل'}
                      </span>
                    </td>
                    <td className={`${tdClass} whitespace-normal font-black`}>
                      {fmtNum(o.finalTotal)}
                      {discountLine(o) && (
                        <span className="block text-xs font-bold text-slate-400 dark:text-slate-500">
                          {discountLine(o)}
                        </span>
                      )}
                    </td>
                    <td className={`${tdClass} text-emerald-600 dark:text-emerald-400`}>{fmtNum(o.paid)}</td>
                    <td className={`${tdClass} ${remainingOf(o) > 0 ? 'text-red-600 dark:text-red-400' : ''}`}>
                      {fmtNum(remainingOf(o))}
                    </td>
                    <td className="px-3 py-3.5">
                      <span className="block text-[15px] font-bold text-slate-800 dark:text-slate-100">
                        {remainingOf(o) > 0 ? fmtDate(o.dueDate) : '—'}
                      </span>
                      <span className={`mt-1 inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-black ${statusChip[st].className}`}>
                        {statusChip[st].label}
                      </span>
                    </td>
                    <td className="px-3 py-3">{orderActions(o)}</td>
                  </tr>
                );
              })}
              {visible.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-base font-bold text-slate-500 dark:text-slate-400">
                    ما فيش طلبيات مطابقة للبحث ده.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* كروت الطلبيات — موبايل */}
      <div className="space-y-3 md:hidden">
        {visible.map((o) => {
          const st = statusOf(o, today);
          return (
            <Card key={o.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-base font-black text-slate-900 dark:text-white">{o.clientName}</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-500 dark:text-slate-400">{o.details}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-black ${statusChip[st].className}`}>
                  {statusChip[st].label}
                </span>
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-50 px-2 py-2 dark:bg-slate-800">
                  <dt className="text-xs font-bold text-slate-500 dark:text-slate-400">النهائي</dt>
                  <dd className="text-base font-black text-slate-900 dark:text-white">{fmtNum(o.finalTotal)}</dd>
                </div>
                <div className="rounded-xl bg-emerald-50 px-2 py-2 dark:bg-emerald-950/50">
                  <dt className="text-xs font-bold text-slate-500 dark:text-slate-400">المدفوع</dt>
                  <dd className="text-base font-black text-emerald-700 dark:text-emerald-300">{fmtNum(o.paid)}</dd>
                </div>
                <div className="rounded-xl bg-red-50 px-2 py-2 dark:bg-red-950/50">
                  <dt className="text-xs font-bold text-slate-500 dark:text-slate-400">المتبقي</dt>
                  <dd className="text-base font-black text-red-700 dark:text-red-300">{fmtNum(remainingOf(o))}</dd>
                </div>
              </dl>
              {discountLine(o) && (
                <p className="mt-2.5 text-sm font-bold text-slate-500 dark:text-slate-400">
                  {discountLine(o)}
                </p>
              )}
              <p className="mt-2.5 text-sm font-bold text-slate-500 dark:text-slate-400">
                الخامة {o.source === 'factory' ? 'من المصنع' : 'من العميل'}
                {remainingOf(o) > 0 && o.dueDate ? ` · موعد الدفع ${fmtDate(o.dueDate)}` : ''}
              </p>
              <div className="mt-3">{orderActions(o)}</div>
            </Card>
          );
        })}
        {visible.length === 0 && (
          <Card className="p-8 text-center text-base font-bold text-slate-500 dark:text-slate-400">
            ما فيش طلبيات مطابقة للبحث ده.
          </Card>
        )}
      </div>

      {/* نافذة إضافة / تعديل طلبية */}
      <Modal
        open={formOpen}
        title={editingId ? 'تعديل الطلبية' : 'طلبية جديدة'}
        onClose={() => setFormOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => void saveOrder()}
              className="min-h-12 flex-1 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white transition hover:bg-blue-700"
            >
              {editingId ? 'حفظ التعديل' : 'تسجيل الطلبية'}
            </button>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="min-h-12 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-base font-black text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              إلغاء
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="اسم العميل">
            <TextInput
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="مثال: شركة النور للمقاولات"
            />
          </Field>
          <Field label="تفاصيل الشغلانة">
            <TextInput
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="مثال: قص صاج 2 مم - 450 قطعة"
            />
          </Field>
          <ChoiceField label="الخامة منين؟">
            <BigChoice
              value={source}
              onChange={setSource}
              options={[
                { value: 'factory', label: 'خامات من المصنع', hint: 'خامات + تشغيل' },
                { value: 'client', label: 'العميل جايب الخامة', hint: 'الحساب بالدقيقة' },
              ]}
            />
          </ChoiceField>

          {source === 'factory' ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label="تكلفة الخامات (جنيه)">
                <NumberInput value={materialCost} onChange={(e) => setMaterialCost(e.target.value)} placeholder="16000" />
              </Field>
              <Field label="تكلفة التشغيل (جنيه)">
                <NumberInput value={operationCost} onChange={(e) => setOperationCost(e.target.value)} placeholder="8000" />
              </Field>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="الخامة">
                  <SelectInput value={material} onChange={(e) => onMaterialChange(e.target.value)}>
                    {MATERIALS.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </SelectInput>
                </Field>
                <Field label="التخن (مم)">
                  <NumberInput value={thickness} onChange={(e) => onThicknessChange(e.target.value)} step="0.5" placeholder="1" />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="سعر الدقيقة (جنيه)" hint="بيتحدد لوحده حسب الخامة والتخن، وتقدر تعدله">
                  <NumberInput value={minutePrice} onChange={(e) => setMinutePrice(e.target.value)} placeholder="20" />
                </Field>
                <Field
                  label={editingId ? 'عدد الدقايق (متوقع / فعلي)' : 'عدد الدقايق المتوقع'}
                  hint={
                    editingId
                      ? 'بعد الشغل عدّلها بالدقايق الفعلية، والسعر النهائي المتفق عليه هيفضل ثابت والخصم هيتظبط لوحده'
                      : undefined
                  }
                >
                  <NumberInput value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="180" />
                </Field>
              </div>
            </>
          )}

          {/* السعر والخصم: المحسوب حاجة، والنهائي المتفق عليه حاجة تانية */}
          <div className="space-y-4 rounded-2xl border-2 border-blue-100 bg-blue-50/50 p-4 dark:border-blue-950 dark:bg-blue-950/30">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-base font-black text-slate-800 dark:text-slate-100">
                السعر المحسوب
              </span>
              <span className="text-2xl font-black text-slate-900 dark:text-white">
                {fmtMoney(formComputed)}
              </span>
            </div>
            <p className="-mt-2 text-sm font-semibold text-slate-500 dark:text-slate-400">
              {source === 'factory'
                ? 'ده مجموع تكلفة الخامات والتشغيل، قبل أي خصم أو اتفاق.'
                : 'ده سعر الدقيقة مضروب في عدد الدقايق، قبل أي خصم أو اتفاق.'}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="مبلغ الخصم (جنيه)">
                <NumberInput
                  value={discountAmountStr}
                  onChange={(e) => onDiscountAmountChange(e.target.value)}
                  min={-1000000}
                  placeholder="0"
                />
              </Field>
              <Field label="نسبة الخصم (%)">
                <NumberInput
                  value={discountPercentStr}
                  onChange={(e) => onDiscountPercentChange(e.target.value)}
                  min={-100}
                  step="0.1"
                  placeholder="0"
                />
              </Field>
            </div>
            <Field
              label="السعر النهائي المتفق عليه (اللي العميل هيدفعه)"
              hint="تقدر تكتبه بنفسك على طول، والخصم هيتحسب من الفرق"
            >
              <NumberInput
                value={finalTotalStr}
                onChange={(e) => onFinalTotalChange(e.target.value)}
                placeholder="0"
              />
            </Field>
            {formDiscount.amount > 0 && (
              <p className="rounded-xl bg-emerald-100 px-4 py-2.5 text-base font-black text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                العميل واخد خصم {fmtMoney(formDiscount.amount)} ({fmtNum(formDiscount.percent)}%)
                عن السعر المحسوب
              </p>
            )}
            {formDiscount.amount < 0 && (
              <p className="rounded-xl bg-amber-100 px-4 py-2.5 text-base font-black text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                زيادة {fmtMoney(-formDiscount.amount)} عن السعر المحسوب
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="المدفوع دلوقتي (جنيه)">
              <NumberInput value={paidNow} onChange={(e) => setPaidNow(e.target.value)} placeholder="0" />
            </Field>
            <Field label="تاريخ الطلب">
              <DateInput value={orderDate} onChange={(e) => setOrderDate(e.target.value)} />
            </Field>
          </div>

          {formRemaining > 0 && (
            <Field label="موعد دفع المتبقي" hint="هنفكرك في اللوحة يوم الميعاد">
              <DateInput value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </Field>
          )}

          <SummaryBox>
            <p>السعر المحسوب: <strong>{fmtMoney(formComputed)}</strong></p>
            {formDiscount.amount > 0 && (
              <p>
                الخصم: <strong>{fmtMoney(formDiscount.amount)} ({fmtNum(formDiscount.percent)}%)</strong>
              </p>
            )}
            {formDiscount.amount < 0 && (
              <p>زيادة عن المحسوب: <strong>{fmtMoney(-formDiscount.amount)}</strong></p>
            )}
            <p>السعر النهائي المتفق عليه: <strong>{fmtMoney(formFinal)}</strong></p>
            <p>المدفوع: <strong>{fmtMoney(Number(paidNow) || 0)}</strong></p>
            <p>المتبقي على العميل: <strong>{fmtMoney(formRemaining)}</strong></p>
          </SummaryBox>
          <FormError message={formError} />
        </div>
      </Modal>

      {/* نافذة تسجيل دفعة */}
      <Modal
        open={payTarget !== null}
        title="تسجيل دفعة"
        onClose={() => setPayTarget(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => void savePayment()}
              className="min-h-12 flex-1 rounded-xl bg-emerald-600 px-5 py-2.5 text-base font-black text-white transition hover:bg-emerald-700"
            >
              تأكيد الدفع
            </button>
            <button
              type="button"
              onClick={() => setPayTarget(null)}
              className="min-h-12 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-base font-black text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              إلغاء
            </button>
          </>
        }
      >
        {payTarget && (
          <div className="space-y-4">
            <SummaryBox>
              <p>العميل: <strong>{payTarget.clientName}</strong></p>
              <p>المتبقي عليه: <strong>{fmtMoney(remainingOf(payTarget))}</strong></p>
            </SummaryBox>
            <Field label="المبلغ اللي دفعه دلوقتي (جنيه)">
              <NumberInput
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                autoFocus
              />
            </Field>
            <FormError message={payError} />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        message={`متأكد إنك عايز تحذف طلبية «${deleteTarget?.clientName ?? ''}»؟ الحذف ده مش هيترجع فيه.`}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
      {toastNode}
    </div>
  );
}
