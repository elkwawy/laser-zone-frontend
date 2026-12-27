import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarClock,
  Download,
  Layers,
  Plus,
  Receipt,
  Wrench,
  Zap,
} from 'lucide-react';
import Card from '../components/Card';
import ConfirmDialog from '../components/ConfirmDialog';
import KpiCard from '../components/KpiCard';
import Modal from '../components/Modal';
import PageHeader from '../components/PageHeader';
import RowActions from '../components/RowActions';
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
import {
  MATERIALS,
  RAW_CATEGORY,
  RECURRING_CATEGORY,
  calcSheets,
  type ExpenseCategory,
  type ExpenseType,
  type OtherExpense,
  type RawMaterialExpense,
} from '../data/expenses';

type ExpenseKind = 'raw' | 'other';
type TypeFilter = 'الكل' | ExpenseType;

const typeChipClass: Record<ExpenseType, string> = {
  عادية: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  'دورية أسبوعية': 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  'دورية شهرية': 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
};

const thClass =
  'whitespace-nowrap px-4 py-3 text-right text-sm font-black text-slate-500 dark:text-slate-400';
const tdClass = 'whitespace-nowrap px-4 py-3.5 text-base font-bold text-slate-800 dark:text-slate-100';

interface ExpensesOverview {
  categories: ExpenseCategory[];
  rawMaterials: RawMaterialExpense[];
  otherExpenses: OtherExpense[];
}

const errMessage = (e: unknown) =>
  e instanceof ApiError ? e.message : 'حصلت مشكلة، جرّب تاني على مهلك.';

export default function Expenses() {
  const [categories, setCategories] = useState<string[]>([]);
  const [rawList, setRawList] = useState<RawMaterialExpense[]>([]);
  const [otherList, setOtherList] = useState<OtherExpense[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const savingRef = useRef(false);
  const { showToast, toastNode } = useToast();
  const [searchParams] = useSearchParams();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await api.get<ExpensesOverview>('/expenses');
      setCategories(data.categories.map((c) => c.name));
      setRawList(data.rawMaterials);
      setOtherList(data.otherExpenses);
    } catch (e) {
      setLoadError(errMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const [activeTab, setActiveTab] = useState('الكل');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('الكل');

  // نموذج إضافة / تعديل مصروف
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [kind, setKind] = useState<ExpenseKind>('raw');
  const [material, setMaterial] = useState<string>(MATERIALS[0]);
  const [thickness, setThickness] = useState('1');
  const [weightKg, setWeightKg] = useState('');
  const [pricePerKg, setPricePerKg] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('قطع غيار وصيانة');
  const [type, setType] = useState<ExpenseType>('عادية');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [formError, setFormError] = useState<string | null>(null);

  // إضافة تصنيف
  const [catOpen, setCatOpen] = useState(false);
  const [newCategory, setNewCategory] = useState('');
  const [catError, setCatError] = useState<string | null>(null);

  // تأكيد الحذف
  const [deleteTarget, setDeleteTarget] = useState<{ kind: ExpenseKind; id: string; label: string } | null>(null);

  useEffect(() => {
    if (searchParams.get('new') === '1') openAddForm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectableCategories = categories.filter(
    (c) => c !== RAW_CATEGORY && c !== RECURRING_CATEGORY,
  );

  const totals = useMemo(() => {
    const sumOther = (pred: (e: OtherExpense) => boolean) =>
      otherList.filter(pred).reduce((s, e) => s + e.amount, 0);
    return {
      raw: rawList.reduce((s, e) => s + e.total, 0),
      spare: sumOther((e) => e.category === 'قطع غيار وصيانة'),
      bills: sumOther((e) => e.category === 'فواتير ومرافق'),
      recurring: sumOther((e) => e.type !== 'عادية'),
    };
  }, [rawList, otherList]);

  const visibleOther = useMemo(() => {
    let list = otherList;
    if (activeTab === RECURRING_CATEGORY) list = list.filter((e) => e.type !== 'عادية');
    else if (activeTab !== 'الكل' && activeTab !== RAW_CATEGORY)
      list = list.filter((e) => e.category === activeTab);
    if (typeFilter !== 'الكل') list = list.filter((e) => e.type === typeFilter);
    return list;
  }, [otherList, activeTab, typeFilter]);

  const showRaw = activeTab === 'الكل' || activeTab === RAW_CATEGORY;
  const showOther = activeTab !== RAW_CATEGORY;

  const rawSheets = calcSheets(Number(weightKg) || 0, Number(thickness) || 1);
  const rawTotal = (Number(weightKg) || 0) * (Number(pricePerKg) || 0);

  function openAddForm() {
    setEditingId(null);
    setKind('raw');
    setMaterial(MATERIALS[0]);
    setThickness('1');
    setWeightKg('');
    setPricePerKg('');
    setName('');
    setCategory(selectableCategories[0] ?? 'قطع غيار وصيانة');
    setType('عادية');
    setAmount('');
    setDate(todayISO());
    setFormError(null);
    setFormOpen(true);
  }

  function openEditRaw(e: RawMaterialExpense) {
    setEditingId(e.id);
    setKind('raw');
    setMaterial(e.material);
    setThickness(String(e.thickness));
    setWeightKg(String(e.weightKg));
    setPricePerKg(String(e.pricePerKg));
    setDate(e.date);
    setFormError(null);
    setFormOpen(true);
  }

  function openEditOther(e: OtherExpense) {
    setEditingId(e.id);
    setKind('other');
    setName(e.name);
    setCategory(e.category);
    setType(e.type);
    setAmount(String(e.amount));
    setDate(e.date);
    setFormError(null);
    setFormOpen(true);
  }

  async function saveExpense() {
    if (savingRef.current) return;
    let payload: Record<string, unknown>;
    if (kind === 'raw') {
      const w = Number(weightKg);
      const p = Number(pricePerKg);
      const t = Number(thickness);
      if (!w || w <= 0) return setFormError('اكتب وزن الشحنة بالكيلو الأول.');
      if (!p || p <= 0) return setFormError('اكتب سعر الكيلو.');
      if (!t || t <= 0) return setFormError('اكتب تخن اللوح بالملي.');
      payload = {
        material,
        thickness: t,
        weightKg: w,
        sheets: calcSheets(w, t),
        pricePerKg: p,
        total: w * p,
        date,
      };
    } else {
      const a = Number(amount);
      if (!name.trim()) return setFormError('اكتب اسم البند، زي: فاتورة كهرباء.');
      if (!a || a <= 0) return setFormError('اكتب المبلغ بالجنيه.');
      payload = { name: name.trim(), category, type, amount: a, date };
    }
    savingRef.current = true;
    try {
      if (kind === 'raw') {
        const row = editingId
          ? await api.patch<RawMaterialExpense>(`/expenses/raw/${editingId}`, payload)
          : await api.post<RawMaterialExpense>('/expenses/raw', payload);
        setRawList((list) =>
          editingId ? list.map((e) => (e.id === editingId ? row : e)) : [row, ...list],
        );
        showToast(editingId ? 'اتعدل المصروف بنجاح' : 'اتسجلت شحنة الخامة بنجاح');
      } else {
        const row = editingId
          ? await api.patch<OtherExpense>(`/expenses/other/${editingId}`, payload)
          : await api.post<OtherExpense>('/expenses/other', payload);
        setOtherList((list) =>
          editingId ? list.map((e) => (e.id === editingId ? row : e)) : [row, ...list],
        );
        showToast(editingId ? 'اتعدل المصروف بنجاح' : 'اتسجل المصروف بنجاح');
      }
      setFormOpen(false);
    } catch (e) {
      setFormError(errMessage(e));
      showToast(errMessage(e));
    } finally {
      savingRef.current = false;
    }
  }

  async function saveCategory() {
    if (savingRef.current) return;
    const c = newCategory.trim();
    if (!c) return setCatError('اكتب اسم التصنيف الأول.');
    if (categories.includes(c)) return setCatError('التصنيف ده موجود أصلًا.');
    savingRef.current = true;
    try {
      const created = await api.post<ExpenseCategory>('/expenses/categories', { name: c });
      setCategories((list) => [...list, created.name]);
      setActiveTab(created.name);
      setNewCategory('');
      setCatError(null);
      setCatOpen(false);
      showToast('اتضاف التصنيف الجديد');
    } catch (e) {
      setCatError(errMessage(e));
      showToast(errMessage(e));
    } finally {
      savingRef.current = false;
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || savingRef.current) return;
    savingRef.current = true;
    try {
      await api.del(`/expenses/${deleteTarget.kind === 'raw' ? 'raw' : 'other'}/${deleteTarget.id}`);
      if (deleteTarget.kind === 'raw')
        setRawList((list) => list.filter((e) => e.id !== deleteTarget.id));
      else setOtherList((list) => list.filter((e) => e.id !== deleteTarget.id));
      setDeleteTarget(null);
      showToast('اتحذف بنجاح');
    } catch (e) {
      showToast(errMessage(e));
    } finally {
      savingRef.current = false;
    }
  }

  function exportCsv() {
    const rows: (string | number)[][] = [
      ['البند', 'التصنيف', 'النوع', 'المبلغ (ج.م)', 'التاريخ'],
      ...rawList.map((e) => [
        `${e.material} ${e.thickness} مم - ${fmtNum(e.weightKg)} كجم (${e.sheets} لوح)`,
        RAW_CATEGORY,
        'عادية',
        e.total,
        fmtDate(e.date),
      ]),
      ...otherList.map((e) => [e.name, e.category, e.type, e.amount, fmtDate(e.date)]),
    ];
    downloadCsv('كشف-مصروفات-ليزر-زوم.csv', rows);
    showToast('نزل كشف المصروفات');
  }

  const tabs = ['الكل', ...categories];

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
        title="إدارة المصروفات والتصنيفات"
        description="هنا تسجل كل فلوس المصنع بيصرفها: خامات وقطع غيار وفواتير وأجور."
        action={
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={openAddForm}
              className="flex min-h-12 items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white shadow-sm transition hover:bg-blue-700"
            >
              <Plus className="h-5 w-5" />
              إضافة مصروف جديد
            </button>
            <button
              type="button"
              onClick={() => { setCatError(null); setCatOpen(true); }}
              className="flex min-h-12 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base font-black text-slate-700 transition hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Plus className="h-5 w-5" />
              إضافة تصنيف جديد
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="flex min-h-12 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base font-black text-slate-700 transition hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Download className="h-5 w-5" />
              تصدير كشف حساب
            </button>
          </div>
        }
      />

      {/* كروت إجمالي كل تصنيف */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="خامات المصنع"
          value={fmtNum(totals.raw)}
          unit="ج.م"
          subtitle="صاج وستانلس وألمونيوم ونحاس"
          icon={Layers}
          iconClass="bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400"
        />
        <KpiCard
          title="قطع غيار وصيانة"
          value={fmtNum(totals.spare)}
          unit="ج.م"
          subtitle="نزولات وعدسات وكحول وسيراميك"
          icon={Wrench}
          iconClass="bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400"
        />
        <KpiCard
          title="فواتير ومرافق"
          value={fmtNum(totals.bills)}
          unit="ج.م"
          subtitle="كهرباء ومياه وإنترنت"
          icon={Zap}
          iconClass="bg-blue-100 text-blue-600 dark:bg-blue-950 dark:text-blue-400"
        />
        <KpiCard
          title="مصروفات دورية"
          value={fmtNum(totals.recurring)}
          unit="ج.م"
          subtitle="بتتكرر كل أسبوع أو كل شهر"
          icon={CalendarClock}
          iconClass="bg-violet-100 text-violet-600 dark:bg-violet-950 dark:text-violet-400"
        />
      </div>

      {/* تبويبات التصنيفات */}
      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2">
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              aria-pressed={activeTab === tab}
              className={`min-h-11 rounded-xl px-4 py-2 text-base font-black transition ${
                activeTab === tab
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-blue-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {tab}
            </button>
          ))}
          <button
            type="button"
            onClick={() => { setCatError(null); setCatOpen(true); }}
            className="flex min-h-11 items-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 px-4 py-2 text-base font-black text-slate-600 transition hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:text-slate-300"
          >
            <Plus className="h-4 w-4" />
            تصنيف جديد
          </button>
        </div>
      </Card>

      {/* جدول خامات المصنع */}
      {showRaw && (
        <Card className="overflow-hidden">
          <div className="flex items-center gap-2.5 px-5 pt-5">
            <Layers className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              خامات المصنع (بالألواح والأوزان)
            </h3>
          </div>
          <div className="overflow-x-auto p-2 sm:p-3">
            <table className="w-full min-w-[820px] border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className={thClass}>الخامة</th>
                  <th className={thClass}>التخن</th>
                  <th className={thClass}>الوزن الإجمالي</th>
                  <th className={thClass}>عدد الألواح</th>
                  <th className={thClass}>سعر الكيلو</th>
                  <th className={thClass}>التكلفة الإجمالية</th>
                  <th className={thClass}>تاريخ الشراء</th>
                  <th className={thClass}>إجراءات</th>
                </tr>
              </thead>
              <tbody>
                {rawList.map((e) => (
                  <tr
                    key={e.id}
                    className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/50"
                  >
                    <td className={`${tdClass} font-black`}>{e.material}</td>
                    <td className={tdClass}>{fmtNum(e.thickness)} مم</td>
                    <td className={tdClass}>{fmtNum(e.weightKg)} كجم</td>
                    <td className={tdClass}>{fmtNum(e.sheets)} لوح</td>
                    <td className={tdClass}>{fmtMoney(e.pricePerKg)} / كجم</td>
                    <td className={`${tdClass} font-black`}>{fmtMoney(e.total)}</td>
                    <td className={tdClass}>{fmtDate(e.date)}</td>
                    <td className="px-4 py-3">
                      <RowActions
                        onEdit={() => openEditRaw(e)}
                        onDelete={() =>
                          setDeleteTarget({ kind: 'raw', id: e.id, label: `${e.material} ${e.thickness} مم` })
                        }
                      />
                    </td>
                  </tr>
                ))}
                {rawList.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-base font-bold text-slate-500 dark:text-slate-400">
                      لسه ما سجلتش أي شحنة خامات. اضغط «إضافة مصروف جديد» وابدأ.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* جدول باقي المصروفات */}
      {showOther && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
            <div className="flex items-center gap-2.5">
              <Receipt className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                قطع الغيار والفواتير والمصروفات الدورية
              </h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {(['الكل', 'دورية أسبوعية', 'دورية شهرية', 'عادية'] as TypeFilter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setTypeFilter(f)}
                  aria-pressed={typeFilter === f}
                  className={`min-h-10 rounded-full px-3.5 py-1.5 text-sm font-black transition ${
                    typeFilter === f
                      ? 'bg-slate-800 text-white dark:bg-white dark:text-slate-900'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto p-2 sm:p-3">
            <table className="w-full min-w-[720px] border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className={thClass}>البند</th>
                  <th className={thClass}>التصنيف</th>
                  <th className={thClass}>النوع</th>
                  <th className={thClass}>المبلغ</th>
                  <th className={thClass}>التاريخ</th>
                  <th className={thClass}>إجراءات</th>
                </tr>
              </thead>
              <tbody>
                {visibleOther.map((e) => (
                  <tr
                    key={e.id}
                    className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/50"
                  >
                    <td className={`${tdClass} font-black`}>{e.name}</td>
                    <td className={tdClass}>{e.category}</td>
                    <td className="px-4 py-3.5">
                      <span className={`whitespace-nowrap rounded-full px-3 py-1 text-sm font-black ${typeChipClass[e.type]}`}>
                        {e.type}
                      </span>
                    </td>
                    <td className={`${tdClass} font-black`}>{fmtMoney(e.amount)}</td>
                    <td className={tdClass}>{fmtDate(e.date)}</td>
                    <td className="px-4 py-3">
                      <RowActions
                        onEdit={() => openEditOther(e)}
                        onDelete={() => setDeleteTarget({ kind: 'other', id: e.id, label: e.name })}
                      />
                    </td>
                  </tr>
                ))}
                {visibleOther.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-base font-bold text-slate-500 dark:text-slate-400">
                      ما فيش مصروفات في التصنيف ده لسه.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* نافذة إضافة / تعديل مصروف */}
      <Modal
        open={formOpen}
        title={editingId ? 'تعديل المصروف' : 'إضافة مصروف جديد'}
        onClose={() => setFormOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => void saveExpense()}
              className="min-h-12 flex-1 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white transition hover:bg-blue-700"
            >
              {editingId ? 'حفظ التعديل' : 'تسجيل المصروف'}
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
          <ChoiceField label="نوع المصروف إيه؟">
            <BigChoice
              value={kind}
              onChange={setKind}
              options={[
                { value: 'raw', label: 'خامة مصنع', hint: 'شحنة ألواح بالكيلو' },
                { value: 'other', label: 'مصروف عادي', hint: 'فاتورة أو قطعة غيار أو أجور' },
              ]}
            />
          </ChoiceField>

          {kind === 'raw' ? (
            <>
              <Field label="الخامة">
                <SelectInput value={material} onChange={(e) => setMaterial(e.target.value)}>
                  {MATERIALS.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </SelectInput>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="التخن (مم)">
                  <NumberInput value={thickness} onChange={(e) => setThickness(e.target.value)} step="0.5" placeholder="1" />
                </Field>
                <Field label="الوزن (كجم)">
                  <NumberInput value={weightKg} onChange={(e) => setWeightKg(e.target.value)} placeholder="1000" />
                </Field>
              </div>
              <Field label="سعر الكيلو (جنيه)">
                <NumberInput value={pricePerKg} onChange={(e) => setPricePerKg(e.target.value)} placeholder="40" />
              </Field>
              <SummaryBox>
                <p>عدد الألواح التقريبي: <strong>{fmtNum(rawSheets)} لوح</strong></p>
                <p>التكلفة الإجمالية: <strong>{fmtMoney(rawTotal)}</strong></p>
              </SummaryBox>
            </>
          ) : (
            <>
              <Field label="اسم البند">
                <TextInput
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="مثال: فاتورة كهرباء المصنع"
                />
              </Field>
              <Field label="التصنيف">
                <SelectInput value={category} onChange={(e) => setCategory(e.target.value)}>
                  {selectableCategories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </SelectInput>
              </Field>
              <Field label="بيتكرر ولا مرة واحدة؟">
                <SelectInput value={type} onChange={(e) => setType(e.target.value as ExpenseType)}>
                  <option value="عادية">عادية — مرة واحدة</option>
                  <option value="دورية أسبوعية">دورية — كل أسبوع</option>
                  <option value="دورية شهرية">دورية — كل شهر</option>
                </SelectInput>
              </Field>
              <Field label="المبلغ (جنيه)">
                <NumberInput value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="5000" />
              </Field>
            </>
          )}

          <Field label="التاريخ">
            <DateInput value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <FormError message={formError} />
        </div>
      </Modal>

      {/* نافذة إضافة تصنيف */}
      <Modal
        open={catOpen}
        title="إضافة تصنيف جديد"
        onClose={() => setCatOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => void saveCategory()}
              className="min-h-12 flex-1 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white transition hover:bg-blue-700"
            >
              إضافة التصنيف
            </button>
            <button
              type="button"
              onClick={() => setCatOpen(false)}
              className="min-h-12 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-base font-black text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              إلغاء
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="اسم التصنيف" hint="مثال: غازات الليزر، أو نقل وشحن">
            <TextInput
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="اكتب اسم التصنيف"
              autoFocus
            />
          </Field>
          <FormError message={catError} />
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        message={`متأكد إنك عايز تحذف «${deleteTarget?.label ?? ''}»؟ الحذف ده مش هيترجع فيه.`}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
      {toastNode}
    </div>
  );
}
