import { useEffect, useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import {
  Calculator,
  Check,
  Eye,
  EyeOff,
  Factory,
  HardHat,
  KeyRound,
  Moon,
  ShieldCheck,
  Sun,
  type LucideIcon,
} from 'lucide-react';
import {
  DEMO_PASSWORD,
  demoAccounts,
  homeFor,
  roleLabels,
  useAuth,
  type Role,
} from '../auth/AuthContext';

const roleIcons: Record<Role, LucideIcon> = {
  partner: ShieldCheck,
  technician: HardHat,
  accountant: Calculator,
};

const roleIconClass: Record<Role, string> = {
  partner: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  technician: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  accountant: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
};

const THEME_KEY = 'laser-zoom-theme';

/** صفحة الدخول: اختار اسمك واكتب كلمة المرور، من غير تعقيد */
export default function Login() {
  const { user, role, login } = useAuth();

  const [selectedUsername, setSelectedUsername] = useState<string | null>(
    () => demoAccounts[0]?.username ?? null,
  );
  // دخول باسم مستخدم مكتوب يدويًا — للحسابات الحقيقية اللي الشريك عملها
  const [manualMode, setManualMode] = useState(false);
  const [manualUsername, setManualUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [dark, setDark] = useState<boolean>(
    () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
  );

  // نفس آلية الثيم اللي في الهيدر
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
    } catch {
      // التخزين مش متاح، الثيم هيشتغل للجلسة دي بس
    }
  }, [dark]);

  // لو داخل أصلًا، ما فيش داعي لصفحة الدخول
  if (user && role) return <Navigate to={homeFor(role)} replace />;

  const selectedAccount = demoAccounts.find((u) => u.username === selectedUsername) ?? null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const username = manualMode ? manualUsername.trim() : selectedAccount?.username;
    if (!username) {
      setError(
        manualMode
          ? 'اكتب اسم المستخدم الأول، وبعدين كلمة المرور.'
          : 'اختار اسمك الأول من فوق، وبعدين اكتب كلمة المرور.',
      );
      setShaking(true);
      return;
    }
    if (!password) {
      setError('اكتب كلمة المرور الأول.');
      setShaking(true);
      return;
    }
    setBusy(true);
    const ok = await login(username, password);
    setBusy(false);
    if (!ok) {
      setError('اسم المستخدم أو كلمة المرور مش صح. جرّب تاني على مهلك.');
      setShaking(true);
    }
  };

  return (
    <div className="page-enter flex min-h-screen flex-col bg-slate-100 dark:bg-slate-950">
      <style>{`
        @keyframes lz-shake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-8px); }
          40% { transform: translateX(8px); }
          60% { transform: translateX(-5px); }
          80% { transform: translateX(5px); }
        }
        .lz-shake { animation: lz-shake 0.4s ease-in-out; }
      `}</style>

      <div className="flex items-center justify-end p-4">
        <button
          type="button"
          onClick={() => setDark((d) => !d)}
          aria-label={dark ? 'الوضع الفاتح' : 'الوضع الليلي'}
          title={dark ? 'الوضع الفاتح' : 'الوضع الليلي'}
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>
      </div>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 pb-10">
        <div className="text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-navy-900 shadow-md">
            <Factory className="h-8 w-8 text-emerald-400" />
          </span>
          <h1 className="mt-4 text-3xl font-black text-slate-900 dark:text-white sm:text-4xl">
            مصنع ليزر زوم
          </h1>
          <p className="mt-2 text-lg font-bold text-slate-600 dark:text-slate-300">
{manualMode ? 'اكتب اسم المستخدم وكلمة المرور' : 'اختر اسمك واكتب كلمة المرور'}
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="mt-7 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6"
        >
          {!manualMode && (
          <div className="space-y-3" role="radiogroup" aria-label="اختار اسمك">
            {demoAccounts.map((u) => {
              const Icon = roleIcons[u.role];
              const active = u.username === selectedUsername;
              return (
                <button
                  key={u.username}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setSelectedUsername(u.username);
                    setError(null);
                  }}
                  className={`flex min-h-16 w-full items-center gap-3.5 rounded-2xl border-2 px-4 py-3 text-right transition ${
                    active
                      ? 'border-blue-600 bg-blue-50 dark:border-blue-500 dark:bg-blue-950/60'
                      : 'border-slate-200 bg-white hover:border-blue-300 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-blue-700'
                  }`}
                >
                  <span
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${roleIconClass[u.role]}`}
                  >
                    <Icon className="h-6 w-6" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-lg font-black text-slate-900 dark:text-white">
                      {u.name}
                    </span>
                    <span className="block text-sm font-bold text-slate-500 dark:text-slate-400">
                      {roleLabels[u.role]}
                    </span>
                  </span>
                  {active && (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white">
                      <Check className="h-5 w-5" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          )}

          {manualMode && (
            <label className="block">
              <span className="mb-1.5 block text-base font-black text-slate-800 dark:text-slate-100">
                اسم المستخدم
              </span>
              <input
                type="text"
                dir="ltr"
                value={manualUsername}
                onChange={(e) => {
                  setManualUsername(e.target.value);
                  setError(null);
                }}
                placeholder="username"
                autoComplete="username"
                autoCapitalize="none"
                className="min-h-14 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-left text-lg font-bold text-slate-900 outline-none transition placeholder:font-semibold placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:ring-blue-900"
              />
            </label>
          )}

          <button
            type="button"
            onClick={() => {
              setManualMode((m) => !m);
              setError(null);
            }}
            className="mt-4 flex min-h-11 w-full items-center justify-center rounded-xl px-4 py-2 text-base font-black text-blue-700 transition hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-blue-950/60"
          >
            {manualMode ? 'رجوع لاختيار الاسم من القائمة' : 'دخول باسم مستخدم تاني'}
          </button>

          <div className={shaking ? 'lz-shake' : undefined} onAnimationEnd={() => setShaking(false)}>
            <label className="mt-5 block">
              <span className="mb-1.5 block text-base font-black text-slate-800 dark:text-slate-100">
                كلمة المرور
              </span>
              <span className="relative block">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError(null);
                  }}
                  placeholder="اكتب كلمة المرور هنا"
                  autoComplete="current-password"
                  aria-invalid={!!error}
                  className={`min-h-14 w-full rounded-xl border bg-white px-3.5 py-3 pl-14 text-lg font-bold text-slate-900 outline-none transition placeholder:font-semibold placeholder:text-slate-400 focus:ring-2 dark:bg-slate-800 dark:text-white ${
                    error
                      ? 'border-red-500 focus:border-red-500 focus:ring-red-200 dark:focus:ring-red-900'
                      : 'border-slate-300 focus:border-blue-500 focus:ring-blue-200 dark:border-slate-700 dark:focus:ring-blue-900'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  title={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  className="absolute top-1/2 left-1.5 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </span>
            </label>
          </div>

          {error && (
            <p
              role="alert"
              className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-base font-bold text-red-700 dark:bg-red-950 dark:text-red-300"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="mt-5 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-5 py-3 text-xl font-black text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60"
          >
            <KeyRound className="h-6 w-6" />
            {busy ? 'بنحمّل...' : 'دخول'}
          </button>

          <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-center text-base font-bold text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
            كلمة المرور التجريبية لكل المستخدمين:{' '}
            <span dir="ltr" className="font-black">
              {DEMO_PASSWORD}
            </span>
          </p>
        </form>
      </main>
    </div>
  );
}
