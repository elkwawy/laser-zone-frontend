import { useCallback, useEffect, useState } from 'react';
import { Calculator, HardHat, Info, Pencil, Plus, ShieldCheck, Trash2, type LucideIcon } from 'lucide-react';
import Card from '../components/Card';
import ConfirmDialog from '../components/ConfirmDialog';
import { Field, FormError, SelectInput, TextInput } from '../components/FormFields';
import Modal from '../components/Modal';
import PageHeader from '../components/PageHeader';
import { useToast } from '../components/Toast';
import { roleLabels, useAuth, type AppUser, type Role } from '../auth/AuthContext';
import { ApiError } from '../lib/api';

const roleIcons: Record<Role, LucideIcon> = {
  partner: ShieldCheck,
  technician: HardHat,
  accountant: Calculator,
};

const roleChipClass: Record<Role, string> = {
  partner: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300',
  technician: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  accountant: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
};

/** شرح بسيط لكل دور: هيشوف إيه ومش هيشوف إيه */
const roleDescriptions: Record<Role, string> = {
  partner: 'يشوف كل حاجة في المصنع، ويقدر يضيف ويعدّل المستخدمين.',
  technician: 'يشوف تشغيل الماكينة والمخزون والهالك والصيانة بس، من غير أي فلوس.',
  accountant: 'يشوف المصروفات والعملاء والعمالة والموردين والتقارير، من غير تشغيل الماكينة.',
};

const roleOptions: Role[] = ['partner', 'technician', 'accountant'];

interface UserForm {
  username: string;
  name: string;
  role: Role;
  password: string;
}

const emptyForm: UserForm = { username: '', name: '', role: 'technician', password: '' };

/** إدارة المستخدمين — للشريك بس (الحارس في App بيمنع الباقيين، والسيرفر بيفرضها كمان) */
export default function Users() {
  const { user: me, users, loadUsers, addUser, updateUser, deleteUser } = useAuth();
  const { showToast, toastNode } = useToast();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AppUser | null>(null);
  const [form, setForm] = useState<UserForm>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AppUser | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      await loadUsers();
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : 'حصلت مشكلة، جرّب تاني على مهلك.');
    } finally {
      setLoading(false);
    }
  }, [loadUsers]);

  useEffect(() => {
    void load();
  }, [load]);

  const partnerCount = users.filter((u) => u.role === 'partner').length;

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (u: AppUser) => {
    setEditing(u);
    setForm({ username: u.username, name: u.name, role: u.role, password: '' });
    setFormError(null);
    setFormOpen(true);
  };

  const save = async () => {
    if (busy) return;
    const username = form.username.trim().toLowerCase();
    const name = form.name.trim();
    if (!editing && !username)
      return setFormError('اكتب اسم المستخدم (بالحروف الإنجليزية) الأول.');
    if (!editing && !/^[a-z0-9._-]+$/.test(username))
      return setFormError('اسم المستخدم لازم يبقى حروف إنجليزية وأرقام بس، من غير مسافات.');
    if (
      !editing &&
      users.some((u) => u.username.toLowerCase() === username)
    )
      return setFormError('اسم المستخدم ده مستخدم أصلًا. اختار اسم مستخدم تاني.');
    if (!name) return setFormError('اكتب الاسم الأول.');
    if (users.some((u) => u.name.trim() === name && u.id !== editing?.id))
      return setFormError('في مستخدم بنفس الاسم ده أصلًا. غيّر الاسم شوية عشان ما تتلخبطوش.');
    if (form.password && form.password.length < 4)
      return setFormError('كلمة المرور لازم تبقى 4 حروف أو أرقام على الأقل.');

    if (editing) {
      if (editing.id === me?.id && form.role !== editing.role)
        return setFormError('مش هينفع تغيّر دورك انت. خلي شريك تاني يعملها لو لازم.');
      if (editing.role === 'partner' && form.role !== 'partner' && partnerCount <= 1)
        return setFormError('لازم يفضل شريك واحد على الأقل يقدر يدير المصنع.');
    } else if (!form.password) {
      return setFormError('اكتب كلمة مرور للمستخدم الجديد.');
    }

    setBusy(true);
    try {
      if (editing) {
        await updateUser(editing.id, {
          name,
          role: form.role,
          password: form.password ? form.password : undefined,
        });
        showToast(`اتعدّل حساب «${name}»`);
      } else {
        await addUser({ username, name, role: form.role, password: form.password });
        showToast(`اتضاف «${name}» — يقدر يدخل دلوقتي باسم المستخدم وكلمة المرور`);
      }
      setFormOpen(false);
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : 'حصلت مشكلة، جرّب تاني على مهلك.';
      setFormError(message);
      showToast(message);
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || busy) return;
    setBusy(true);
    try {
      await deleteUser(deleteTarget.id);
      showToast(`اتحذف حساب «${deleteTarget.name}»`);
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'حصلت مشكلة، جرّب تاني على مهلك.');
    } finally {
      setBusy(false);
    }
  };

  /** سبب منع الحذف، لو موجود */
  const deleteBlockReason = (u: AppUser): string | null => {
    if (u.id === me?.id) return 'ده حسابك انت، مش هينفع تحذفه وانت داخل بيه.';
    if (u.role === 'partner' && partnerCount <= 1)
      return 'ده آخر شريك، لازم يفضل شريك واحد على الأقل.';
    return null;
  };

  return (
    <div className="page-enter space-y-5">
      <PageHeader
        title="إدارة المستخدمين"
        description="هنا مين يقدر يدخل على لوحة المصنع، وكل واحد يشوف إيه على حسب دوره."
        action={
          <button
            type="button"
            onClick={openAdd}
            className="flex min-h-12 items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white shadow-sm transition hover:bg-blue-700"
          >
            <Plus className="h-5 w-5" />
            إضافة مستخدم
          </button>
        }
      />

      <div className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3.5 dark:border-blue-900 dark:bg-blue-950/60">
        <Info className="mt-0.5 h-6 w-6 shrink-0 text-blue-600 dark:text-blue-400" />
        <p className="text-base font-bold leading-relaxed text-blue-900 dark:text-blue-200">
          الحسابات دي حقيقية ومحفوظة على السيرفر، وكل واحد بيدخل باسم المستخدم وكلمة
          المرور بتاعته.
        </p>
      </div>

      {loading ? (
        <Card className="p-8 text-center">
          <p className="text-lg font-black text-slate-700 dark:text-slate-200">بنحمّل...</p>
        </Card>
      ) : loadError ? (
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
      ) : (
      <Card className="p-4 sm:p-5">
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {users.map((u) => {
            const Icon = roleIcons[u.role];
            const blockReason = deleteBlockReason(u);
            return (
              <li key={u.id} className="py-4 first:pt-1 last:pb-1">
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${roleChipClass[u.role]}`}
                  >
                    <Icon className="h-6 w-6" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-lg font-black text-slate-900 dark:text-white">
                      {u.name}
                      {u.id === me?.id && (
                        <span className="ms-2 text-sm font-bold text-slate-500 dark:text-slate-400">
                          (انت)
                        </span>
                      )}
                    </p>
                    <span
                      className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs font-black ${roleChipClass[u.role]}`}
                    >
                      {roleLabels[u.role]}
                    </span>
                    <span dir="ltr" className="ms-2 text-sm font-bold text-slate-500 dark:text-slate-400">
                      {u.username}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(u)}
                      aria-label={`تعديل ${u.name}`}
                      className="flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-bold text-slate-700 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Pencil className="h-4 w-4" />
                      تعديل
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(u)}
                      disabled={!!blockReason}
                      aria-label={`حذف ${u.name}`}
                      title={blockReason ?? undefined}
                      className="flex min-h-11 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-sm font-bold text-red-600 transition enabled:hover:border-red-400 enabled:hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-900 dark:bg-slate-800 dark:text-red-400 dark:enabled:hover:bg-red-950"
                    >
                      <Trash2 className="h-4 w-4" />
                      حذف
                    </button>
                  </div>
                </div>
                {blockReason && (
                  <p className="mt-2 ps-[3.75rem] text-sm font-semibold text-slate-500 dark:text-slate-400">
                    {blockReason}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
      )}

      <Modal
        open={formOpen}
        title={editing ? `تعديل حساب «${editing.name}»` : 'إضافة مستخدم جديد'}
        onClose={() => setFormOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => void save()}
              disabled={busy}
              className="min-h-12 flex-1 rounded-xl bg-blue-600 px-5 py-2.5 text-base font-black text-white transition hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60"
            >
              {busy ? 'بنحمّل...' : editing ? 'حفظ التعديل' : 'إضافة المستخدم'}
            </button>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="min-h-12 flex-1 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-base font-black text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              إلغاء
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field
            label="اسم المستخدم"
            hint={
              editing
                ? 'اسم المستخدم اللي بيدخل بيه، ومش بيتغيّر.'
                : 'بالحروف الإنجليزية ومن غير مسافات — ده اللي هيدخل بيه مع كلمة المرور.'
            }
          >
            <TextInput
              dir="ltr"
              value={form.username}
              disabled={!!editing}
              onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
              placeholder="username"
              autoComplete="off"
              autoCapitalize="none"
            />
          </Field>

          <Field label="الاسم" hint="الاسم اللي هيظهر في اللوحة جنب دوره.">
            <TextInput
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="مثال: محمد علي"
              autoComplete="off"
            />
          </Field>

          <Field label="الدور" hint={roleDescriptions[form.role]}>
            <SelectInput
              value={form.role}
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as Role }))}
            >
              {roleOptions.map((r) => (
                <option key={r} value={r}>
                  {roleLabels[r]} — {roleDescriptions[r]}
                </option>
              ))}
            </SelectInput>
          </Field>

          <Field
            label={editing ? 'كلمة مرور جديدة (اختياري)' : 'كلمة المرور'}
            hint={
              editing
                ? 'سيبها فاضية لو مش عايز تغيّر كلمة المرور الحالية.'
                : 'اختار كلمة مرور سهلة يفتكرها، وقولها له بنفسك.'
            }
          >
            <TextInput
              type="text"
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              placeholder={editing ? 'سيبها فاضية من غير تغيير' : 'اكتب كلمة المرور'}
              autoComplete="off"
            />
          </Field>

          <FormError message={formError} />
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        message={
          deleteTarget
            ? `متأكد إنك عايز تحذف حساب «${deleteTarget.name}» (${roleLabels[deleteTarget.role]})؟ مش هيقدر يدخل على لوحة المصنع بعد كده.`
            : ''
        }
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      {toastNode}
    </div>
  );
}
