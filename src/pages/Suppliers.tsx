import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlarmClock,
  Banknote,
  ChartColumn,
  CircleCheck,
  CreditCard,
  Download,
  HandCoins,
  Pencil,
  Plus,
  Search,
  Trash2,
  Truck,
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
import { downloadCsv, fmtDate, fmtMoney, fmtNum, todayISO } from '../lib/format';
import {
  kiloPriceHistory,
  priceMonths,
  remainingOf,
  statusOf,
  type SupplierInvoice,
  type SupplierStatus,
} from '../data/suppliers';

type StatusFilter = 'الكل' | 'تم السداد' | 'آجل' | 'مستحق اليوم';

const thClass =
  'whitespace-nowrap px-3 py-3 text-right text-sm font-black text-slate-500 dark:text-slate-400';
const tdClass = 'whitespace-nowrap px-3 py-3.5 text-[15px] font-bold text-slate-800 dark:text-slate-100';

const statusChip: Record<SupplierStatus, { label: string; className: string }> = {
  paid: {
    label: 'تم السداد بالكامل',
    className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  },
  'due-today': {
    label: 'مستحق اليوم',
    className: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
  },
  overdue: {
    label: 'متأخر عن ميعاده',
    className: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
  },
  pending: {
    label: 'آجل — موعد قادم',
    className: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  },
};

/** ألوان أعمدة الرسم البياني لكل خامة */
const chartColors = [
  'bg-emerald-500 dark:bg-emerald-400',
  'bg-blue-500 dark:bg-blue-400',
  'bg-amber-500 dark:bg-amber-400',
];

const errMessage = (e: unknown) =>
  e instanceof ApiError ? e.message : 'حصلت مشكلة، جرّب تاني على مهلك.';

export default function Suppliers() {
  const { role } = useAuth();
  const [invoices, setInvoices] = useState<SupplierInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const savingRef = useRef(false);
  const { showToast, toastNode } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await api.get<{ invoices: SupplierInvoice[] }>('/suppliers');
      setInvoices(data.invoices);
    } catch (e) {
      setLoadError(errMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (role !== 'technician') void load();
  }, [load, role]);

  /** الحالة زي ما السيرفر حسبها، ولو مش موجودة نحسبها محليًا */
  const invStatus = (inv: SupplierInvoice): SupplierStatus =>
    inv.status ?? statusOf(inv, todayISO());
  const [searchParams] = useSearchParams();
  const today = todayISO();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('الكل');

  // نموذج إضافة / تعديل فاتورة شراء
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [supplierName, setSupplierName] = useState('');
  const [material, setMaterial] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(today);
  const [totalStr, setTotalStr] = useState('');
  const [paidStr, setPaidStr] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // تسجيل دفعة للمورد
  const [payTarget, setPayTarget] = useState<SupplierInvoice | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payError, setPayError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<SupplierInvoice | null>(null);

  useEffect(() => {
    if (searchParams.get('new') === '1') openAddForm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totals = useMemo(() => {
    const total = invoices.reduce((s, i) => s + i.total, 0);
    const paid = invoices.reduce((s, i) => s + i.paid, 0);
    const dueToday = invoices.filter((i) => invStatus(i) === 'due-today');
    return {
      total,
      paid,
      remaining: total - paid,
      dueTodayCount: dueToday.length,
      dueTodaySum: dueToday.reduce((s, i) => s + remainingOf(i), 0),
      dueToday,
    };
  }, [invoices, today]);

  const visible = useMemo(() => {
    const q = search.trim();
    return invoices.filter((inv) => {
      if (q && !`${inv.supplierName} ${inv.material}`.includes(q)) return false;
      const st = invStatus(inv);
      if (statusFilter === 'تم السداد' && st !== 'paid') return false;
      if (statusFilter === 'آجل' && st === 'paid') return false;
      if (statusFilter === 'مستحق اليوم' && st !== 'due-today' && st !== 'overdue') return false;
      return true;
    });
  }, [invoices, search, statusFilter, today]);

  const formTotal = Number(totalStr) || 0;
  const formPaid = Number(paidStr) || 0;
  const formRemaining = Math.max(0, formTotal - formPaid);

  function openAddForm() {
    setEditingId(null);
    setSupplierName('');
    setMaterial('');
    setInvoiceDate(todayISO());
    setTotalStr('');
    setPaidStr('');
    setDueDate('');
    setFormError(null);
    setFormOpen(true);
  }

  function openEditForm(inv: SupplierInvoice) {
    setEditingId(inv.id);
    setSupplierName(inv.supplierName);
    setMaterial(inv.material);
    setInvoiceDate(inv.invoiceDate);
    setTotalStr(String(inv.total));
    setPaidStr(String(inv.paid));
    setDueDate(inv.dueDate ?? '');
    setFormError(null);
    setFormOpen(true);
  }

  async function saveInvoice() {
    if (savingRef.current) return;
    if (!supplierName.trim()) return setFormError('اكتب اسم المورد الأول.');
    if (!material.trim()) return setFormError('اكتب الخامة أو التوريد، زي: ألواح ستانلس 304.');
    if (!invoiceDate) return setFormError('حدد تاريخ الفاتورة.');
    if (formTotal <= 0) return setFormError('اكتب إجمالي الفاتورة بالجنيه.');
    if (formPaid < 0) return setFormError('المدفوع ما ينفعش يبقى أقل من صفر.');
    if (formPaid > formTotal)
      return setFormError('المدفوع أكبر من إجمالي الفاتورة، راجع الرقم.');
    if (formRemaining > 0 && !dueDate)
      return setFormError('لسه في مبلغ آجل للمورد، حدد تاريخ الاستحقاق عشان نفكرك بيه.');

    const payload = {
      supplierName: supplierName.trim(),
      material: material.trim(),
      invoiceDate,
      total: formTotal,
      paid: formPaid,
      dueDate: formRemaining > 0 ? dueDate : null,
    };
    savingRef.current = true;
    try {
      const row = editingId
        ? await api.patch<SupplierInvoice>(`/suppliers/invoices/${editingId}`, payload)
        : await api.post<SupplierInvoice>('/suppliers/invoices', payload);
      setInvoices((list) =>
        editingId ? list.map((i) => (i.id === editingId ? row : i)) : [row, ...list],
      );
      setFormOpen(false);
      showToast(editingId ? 'اتعدلت فاتورة الشراء بنجاح' : 'اتسجلت فاتورة الشراء بنجاح');
    } catch (e) {
      setFormError(errMessage(e));
      showToast(errMessage(e));
    } finally {
      savingRef.current = false;
    }
  }

  function openPayment(inv: SupplierInvoice) {
    setPayTarget(inv);
    setPayAmount(String(remainingOf(inv)));
    setPayError(null);
  }

  async function savePayment() {
    if (!payTarget || savingRef.current) return;
    const a = Number(payAmount);
    if (!a || a <= 0) return setPayError('اكتب المبلغ اللي هتدفعه للمورد دلوقتي.');
    if (a > remainingOf(payTarget))
      return setPayError(`المبلغ أكبر من المتبقي للمورد (${fmtMoney(remainingOf(payTarget))}).`);
    savingRef.current = true;
    try {
      const res = await api.post<{ invoice: SupplierInvoice }>(
        `/suppliers/invoices/${payTarget.id}/payments`,
        { amount: a },
      );
      setInvoices((list) => list.map((i) => (i.id === res.invoice.id ? res.invoice : i)));
      setPayTarget(null);
      showToast('اتسجلت الدفعة للمورد بنجاح');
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
      await api.del(`/suppliers/invoices/${deleteTarget.id}`);
      setInvoices((list) => list.filter((i) => i.id !== deleteTarget.id));
      setDeleteTarget(null);
      showToast('اتحذفت فاتورة الشراء بنجاح');
    } catch (e) {
      showToast(errMessage(e));
    } finally {
      savingRef.current = false;
    }
  }

  function exportDeferred() {
    const rows: (string | number)[][] = [
      [
        'المورد',
        'تاريخ الفاتورة',
        'الخامة / التوريد',
        'إجمالي الفاتورة (ج.م)',
        'المدفوع (ج.م)',
        'المتبقي الآجل (ج.م)',
        'تاريخ الاستحقاق',
        'الحالة',
      ],
      ...invoices
        .filter((i) => remainingOf(i) > 0)
        .map((i) => [
          i.supplierName,
          fmtDate(i.invoiceDate),
          i.material,
          i.total,
          i.paid,
          remainingOf(i),
          fmtDate(i.dueDate),
          statusChip[invStatus(i)].label,
        ]),
    ];
    downloadCsv('كشف-آجل-الموردين-ليزر-زوم.csv', rows);
    showToast('نزل كشف الآجل');
  }

  function invoiceActions(inv: SupplierInvoice) {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {remainingOf(inv) > 0 && (
          <button
            type="button"
            onClick={() => openPayment(inv)}
            className="flex min-h-10 items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-600 px-2.5 py-1.5 text-sm font-black text-white transition hover:bg-emerald-700"
          >
            <HandCoins className="h-4 w-4" />
            تسجيل دفعة
          </button>
        )}
        <button
          type="button"
          onClick={() => openEditForm(inv)}
          aria-label="تعديل"
          className="flex min-h-10 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-bold text-slate-700 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <Pencil className="h-4 w-4" />
          تعديل
        </button>
        <button
          type="button"
          onClick={() => setDeleteTarget(inv)}
          aria-label="حذف"
          className="flex min-h-10 items-center gap-1 whitespace-nowrap rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-sm font-bold text-red-600 transition hover:border-red-400 hover:bg-red-50 dark:border-red-900 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950"
        >
          <Trash2 className="h-4 w-4" />
          حذف
        </button>
      </div>
    );
  }

  // الفني ما بيشوفش حسابات الموردين أصلًا (الصفحة مقفولة عليه في القائمة)
  if (role === 'technician') {
    return (
      <div className="page-enter">
        <Card className="p-8 text-center">
          <p className="text-lg font-black text-slate-900 dark:text-white">
            صفحة الموردين والمشتريات مش متاحة لدور الفني.
          </p>
          <p className="mt-2 text-base font-semibold text-slate-500 dark:text-slate-400">
            الحسابات دي للشركاء والمحاسب بس.
          </p>
        </Card>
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

  const chartMax = Math.max(...kiloPriceHistory.flatMap((s) => s.prices));

  return (
    <div className="page-enter space-y-5">
      <PageHeader
        title="الموردين والمشتريات"
        description="هنا فواتير الشراء من الموردين: دفعنا كام، ولسه علينا كام آجل، وميعاده إمتى."
        action={
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={openAddForm}
              className="flex min-h-12 items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white shadow-sm transition hover:bg-blue-700"
            >
              <Plus className="h-5 w-5" />
              إضافة فاتورة شراء
            </button>
            <button
              type="button"
              onClick={exportDeferred}
              className="flex min-h-12 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base font-black text-slate-700 transition hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Download className="h-5 w-5" />
              تصدير كشف الآجل
            </button>
          </div>
        }
      />

      {/* كروت الأرقام */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="إجمالي المشتريات"
          value={fmtNum(totals.total)}
          unit="ج.م"
          subtitle="مجموع فواتير الشراء من الموردين"
          icon={Truck}
          iconClass="bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
        />
        <KpiCard
          title="المدفوع للموردين"
          value={fmtNum(totals.paid)}
          unit="ج.م"
          subtitle="فلوس خرجت من المصنع فعلًا"
          icon={CircleCheck}
          iconClass="bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400"
        />
        <KpiCard
          title="المتبقي (الآجل)"
          value={fmtNum(totals.remaining)}
          unit="ج.م"
          subtitle="لسه علينا للموردين"
          icon={CreditCard}
          iconClass="bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400"
        />
        <KpiCard
          title="مستحقات دفع اليوم"
          value={fmtNum(totals.dueTodaySum)}
          unit="ج.م"
          subtitle={`${totals.dueTodayCount} فاتورة استحقاقها النهاردة`}
          icon={AlarmClock}
          iconClass="bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400"
          badge={
            totals.dueTodayCount > 0
              ? { text: 'لازم تتدفع النهاردة', className: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' }
              : undefined
          }
        />
      </div>

      {/* تنبيه مستحقات النهاردة */}
      {totals.dueToday.length > 0 && (
        <Card className="border-red-300 bg-red-50 p-5 dark:border-red-900 dark:bg-red-950/40">
          <div className="flex items-center gap-2.5">
            <AlarmClock className="h-6 w-6 text-red-600 dark:text-red-400" />
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              تنبيه: فواتير موردين استحقاقها النهاردة
            </h3>
          </div>
          <ul className="mt-4 space-y-3">
            {totals.dueToday.map((inv) => (
              <li
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 dark:bg-slate-900"
              >
                <div>
                  <p className="text-base font-black text-slate-900 dark:text-white">
                    {inv.supplierName}
                  </p>
                  <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
                    المتبقي: {fmtMoney(remainingOf(inv))} — {inv.material}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openPayment(inv)}
                  className="flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-base font-black text-white transition hover:bg-emerald-700"
                >
                  <Banknote className="h-5 w-5" />
                  تأكيد سداد
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* البحث والفلتر */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_240px]">
          <div className="relative">
            <Search className="pointer-events-none absolute right-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث باسم المورد أو الخامة"
              className="min-h-12 w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-11 text-base font-bold text-slate-900 outline-none transition placeholder:font-semibold placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:ring-blue-900"
            />
          </div>
          <SelectInput
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            aria-label="حالة السداد"
          >
            <option value="الكل">حالة السداد: الكل</option>
            <option value="تم السداد">تم السداد بالكامل</option>
            <option value="آجل">لسه عليه آجل</option>
            <option value="مستحق اليوم">مستحق اليوم</option>
          </SelectInput>
        </div>
      </Card>

      {/* جدول الفواتير — كمبيوتر */}
      <Card className="hidden overflow-hidden md:block">
        <h3 className="px-5 pt-5 text-lg font-black text-slate-900 dark:text-white">
          فواتير الشراء من الموردين
        </h3>
        <div className="overflow-x-auto p-2 sm:p-3">
          <table className="w-full min-w-[960px] border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className={thClass}>اسم المورد</th>
                <th className={thClass}>تاريخ الفاتورة</th>
                <th className={thClass}>الخامة / التوريد</th>
                <th className={thClass}>إجمالي الفاتورة (ج.م)</th>
                <th className={thClass}>المدفوع (ج.م)</th>
                <th className={thClass}>المتبقي الآجل (ج.م)</th>
                <th className={thClass}>تاريخ الاستحقاق والحالة</th>
                <th className={thClass}>إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((inv) => {
                const st = invStatus(inv);
                return (
                  <tr
                    key={inv.id}
                    className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/50"
                  >
                    <td className={`${tdClass} whitespace-normal font-black`}>{inv.supplierName}</td>
                    <td className={tdClass}>{fmtDate(inv.invoiceDate)}</td>
                    <td className={`${tdClass} whitespace-normal`}>{inv.material}</td>
                    <td className={`${tdClass} font-black`}>{fmtNum(inv.total)}</td>
                    <td className={`${tdClass} text-emerald-600 dark:text-emerald-400`}>
                      {fmtNum(inv.paid)}
                    </td>
                    <td
                      className={`${tdClass} ${remainingOf(inv) > 0 ? 'text-red-600 dark:text-red-400' : ''}`}
                    >
                      {fmtNum(remainingOf(inv))}
                    </td>
                    <td className="px-3 py-3.5">
                      <span className="block text-[15px] font-bold text-slate-800 dark:text-slate-100">
                        {remainingOf(inv) > 0 ? fmtDate(inv.dueDate) : '—'}
                      </span>
                      <span
                        className={`mt-1 inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-black ${statusChip[st].className}`}
                      >
                        {statusChip[st].label}
                      </span>
                    </td>
                    <td className="px-3 py-3">{invoiceActions(inv)}</td>
                  </tr>
                );
              })}
              {visible.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center text-base font-bold text-slate-500 dark:text-slate-400"
                  >
                    ما فيش فواتير مطابقة للبحث ده.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* كروت الفواتير — موبايل */}
      <div className="space-y-3 md:hidden">
        {visible.map((inv) => {
          const st = invStatus(inv);
          return (
            <Card key={inv.id} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-base font-black text-slate-900 dark:text-white">
                    {inv.supplierName}
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-500 dark:text-slate-400">
                    {inv.material}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-black ${statusChip[st].className}`}
                >
                  {statusChip[st].label}
                </span>
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-50 px-2 py-2 dark:bg-slate-800">
                  <dt className="text-xs font-bold text-slate-500 dark:text-slate-400">الإجمالي</dt>
                  <dd className="text-base font-black text-slate-900 dark:text-white">
                    {fmtNum(inv.total)}
                  </dd>
                </div>
                <div className="rounded-xl bg-emerald-50 px-2 py-2 dark:bg-emerald-950/50">
                  <dt className="text-xs font-bold text-slate-500 dark:text-slate-400">المدفوع</dt>
                  <dd className="text-base font-black text-emerald-700 dark:text-emerald-300">
                    {fmtNum(inv.paid)}
                  </dd>
                </div>
                <div className="rounded-xl bg-red-50 px-2 py-2 dark:bg-red-950/50">
                  <dt className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    المتبقي الآجل
                  </dt>
                  <dd className="text-base font-black text-red-700 dark:text-red-300">
                    {fmtNum(remainingOf(inv))}
                  </dd>
                </div>
              </dl>
              <p className="mt-2.5 text-sm font-bold text-slate-500 dark:text-slate-400">
                فاتورة يوم {fmtDate(inv.invoiceDate)}
                {remainingOf(inv) > 0 && inv.dueDate
                  ? ` · الاستحقاق ${fmtDate(inv.dueDate)}`
                  : ''}
              </p>
              <div className="mt-3">{invoiceActions(inv)}</div>
            </Card>
          );
        })}
        {visible.length === 0 && (
          <Card className="p-8 text-center text-base font-bold text-slate-500 dark:text-slate-400">
            ما فيش فواتير مطابقة للبحث ده.
          </Card>
        )}
      </div>

      {/* مقارنة أسعار الكيلو */}
      <Card className="p-5">
        <div className="flex items-center gap-2.5">
          <ChartColumn className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          <h3 className="text-lg font-black text-slate-900 dark:text-white">
            مقارنة أسعار الكيلو للخامات (جنيه / كيلو)
          </h3>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
          {kiloPriceHistory.map((s, i) => (
            <span
              key={s.material}
              className="flex items-center gap-2 text-sm font-black text-slate-700 dark:text-slate-200"
            >
              <span className={`h-3.5 w-3.5 rounded ${chartColors[i]}`} />
              {s.material}
            </span>
          ))}
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-6">
          {priceMonths.map((month, mi) => (
            <div key={month}>
              <div className="flex h-44 items-end justify-center gap-1.5 border-b-2 border-slate-200 px-1 dark:border-slate-700 sm:gap-3">
                {kiloPriceHistory.map((s, si) => (
                  <div
                    key={s.material}
                    className="flex h-full w-9 flex-col items-center justify-end sm:w-14"
                  >
                    <span className="mb-1 text-xs font-black text-slate-700 dark:text-slate-200 sm:text-sm">
                      {fmtNum(s.prices[mi])}
                    </span>
                    <div
                      className={`w-full rounded-t-lg ${chartColors[si]}`}
                      style={{ height: `${Math.max(4, (s.prices[mi] / chartMax) * 78)}%` }}
                      title={`${s.material} — ${month}: ${fmtNum(s.prices[mi])} ج.م للكيلو`}
                    />
                  </div>
                ))}
              </div>
              <p className="mt-2 text-center text-base font-black text-slate-800 dark:text-slate-100">
                {month}
              </p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm font-semibold text-slate-500 dark:text-slate-400">
          الأسعار بتزيد كل شهر، خصوصًا النحاس والستانلس — خلي بالك وانت بتسعّر الشغل.
        </p>
      </Card>

      {/* نافذة إضافة / تعديل فاتورة شراء */}
      <Modal
        open={formOpen}
        title={editingId ? 'تعديل فاتورة الشراء' : 'فاتورة شراء جديدة'}
        onClose={() => setFormOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => void saveInvoice()}
              className="min-h-12 flex-1 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white transition hover:bg-blue-700"
            >
              {editingId ? 'حفظ التعديل' : 'تسجيل الفاتورة'}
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
          <Field label="اسم المورد">
            <TextInput
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
              placeholder="مثال: شركة النيل للصلب"
            />
          </Field>
          <Field label="الخامة / التوريد">
            <TextInput
              value={material}
              onChange={(e) => setMaterial(e.target.value)}
              placeholder="مثال: ألواح ستانلس 304 (2 مم)"
            />
          </Field>
          <Field label="تاريخ الفاتورة">
            <DateInput value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="إجمالي الفاتورة (جنيه)">
              <NumberInput
                value={totalStr}
                onChange={(e) => setTotalStr(e.target.value)}
                placeholder="95000"
              />
            </Field>
            <Field label="المدفوع دلوقتي (جنيه)">
              <NumberInput
                value={paidStr}
                onChange={(e) => setPaidStr(e.target.value)}
                placeholder="0"
              />
            </Field>
          </div>
          {formRemaining > 0 && (
            <Field label="تاريخ استحقاق المتبقي (الآجل)" hint="هنفكرك في الصفحة يوم الاستحقاق">
              <DateInput value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </Field>
          )}
          <SummaryBox>
            <p>
              إجمالي الفاتورة: <strong>{fmtMoney(formTotal)}</strong>
            </p>
            <p>
              المدفوع للمورد: <strong>{fmtMoney(formPaid)}</strong>
            </p>
            <p>
              المتبقي الآجل: <strong>{fmtMoney(formRemaining)}</strong>
              {formRemaining > 0 && dueDate ? ` — يستحق يوم ${fmtDate(dueDate)}` : ''}
            </p>
          </SummaryBox>
          <FormError message={formError} />
        </div>
      </Modal>

      {/* نافذة تسجيل دفعة للمورد */}
      <Modal
        open={payTarget !== null}
        title="تسجيل دفعة للمورد"
        onClose={() => setPayTarget(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => void savePayment()}
              className="min-h-12 flex-1 rounded-xl bg-emerald-600 px-5 py-2.5 text-base font-black text-white transition hover:bg-emerald-700"
            >
              تأكيد السداد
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
              <p>
                المورد: <strong>{payTarget.supplierName}</strong>
              </p>
              <p>
                المتبقي له: <strong>{fmtMoney(remainingOf(payTarget))}</strong>
              </p>
            </SummaryBox>
            <Field label="المبلغ اللي هتدفعه دلوقتي (جنيه)">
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
        message={`متأكد إنك عايز تحذف فاتورة «${deleteTarget?.supplierName ?? ''}»؟ الحذف ده مش هيترجع فيه.`}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
      {toastNode}
    </div>
  );
}
