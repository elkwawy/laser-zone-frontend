import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarDays,
  ChevronDown,
  Factory,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { canAccess, roleLabels, useAuth } from '../auth/AuthContext';
import { api } from '../lib/api';
import { fmtMoney, todayISO } from '../lib/format';

interface HeaderProps {
  onOpenSidebar: () => void;
}

const THEME_KEY = 'laser-zoom-theme';

interface AlertItem {
  id: string;
  text: string;
  to: string;
}

/**
 * تنبيهات النهاردة من الباك إند:
 * طلبيات عملاء مستحقة النهاردة ولسه عليها متبقي،
 * ومستحقات موردين ميعادها النهاردة.
 * الفني ما عندوش صلاحية على أي حاجة مالية، فمش بيتنادى له أصلًا.
 */
async function fetchAlerts(): Promise<AlertItem[]> {
  const today = todayISO();
  const [orders, suppliers] = await Promise.all([
    api.get<{ id: string; clientName: string; remaining: number; dueDate: string | null }[]>(
      '/orders',
    ),
    api.get<{
      invoices: {
        id: string;
        supplierName: string;
        remaining: number;
        dueDate: string | null;
        status: string;
      }[];
    }>('/suppliers'),
  ]);

  const alerts: AlertItem[] = [];
  for (const o of orders) {
    if (o.dueDate === today && o.remaining > 0) {
      alerts.push({
        id: `order-${o.id}`,
        text: `مستحق النهاردة من «${o.clientName}»: ${fmtMoney(o.remaining)}`,
        to: '/customers',
      });
    }
  }
  for (const inv of suppliers.invoices) {
    if (inv.status === 'due-today' && inv.remaining > 0) {
      alerts.push({
        id: `supplier-${inv.id}`,
        text: `مستحق النهاردة للمورد «${inv.supplierName}»: ${fmtMoney(inv.remaining)}`,
        to: '/suppliers',
      });
    }
  }
  return alerts;
}

export default function Header({ onOpenSidebar }: HeaderProps) {
  const { user, role, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [dark, setDark] = useState<boolean>(
    () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
  );
  const [openMenu, setOpenMenu] = useState<'bell' | 'user' | null>(null);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
    } catch {
      // التخزين مش متاح، الثيم هيشتغل للجلسة دي بس
    }
  }, [dark]);

  // التنبيهات بتتحدّث مع كل تنقل بين الصفحات، واللي دوره ما يشوفش صفحته ما يظهرلوش
  const refreshAlerts = useCallback(() => {
    if (role !== 'partner' && role !== 'accountant') {
      setAlerts([]);
      return;
    }
    fetchAlerts()
      .then((list) => setAlerts(list.filter((a) => canAccess(role, a.to))))
      .catch(() => setAlerts([]));
  }, [role]);

  useEffect(() => {
    refreshAlerts();
    setOpenMenu(null);
  }, [location.pathname, refreshAlerts]);

  useEffect(() => {
    if (!openMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [openMenu]);

  const today = new Intl.DateTimeFormat('ar-EG', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const handleLogout = () => {
    setOpenMenu(null);
    logout();
    navigate('/login', { replace: true });
  };

  const panelClass =
    'page-enter absolute top-full left-0 z-50 mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-white';

  return (
    <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-3 bg-navy-900 px-4 text-white shadow-md lg:px-6">
      {/* خلفية شفافة تقفل أي قائمة مفتوحة لما تدوس براها */}
      {openMenu && (
        <button
          type="button"
          aria-label="إغلاق القائمة"
          onClick={() => setOpenMenu(null)}
          className="fixed inset-0 z-40 cursor-default"
        />
      )}

      <div className="relative z-50 flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="فتح القائمة"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition hover:bg-navy-700 lg:hidden"
        >
          <Menu className="h-6 w-6" />
        </button>
        <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-600 bg-navy-700 sm:flex">
          <Factory className="h-5 w-5 text-emerald-400" />
        </span>
        <div className="min-w-0">
          <h1 className="whitespace-nowrap text-[15px] font-black leading-tight sm:text-lg">مصنع ليزر زوم</h1>
          <p className="hidden text-xs font-semibold text-slate-300 sm:block">لوحة تحكم وإدارة المصنع</p>
        </div>
      </div>

      <div className="relative z-50 flex shrink-0 items-center gap-1.5 sm:gap-3">
        <span className="hidden items-center gap-2 rounded-lg border border-slate-700 bg-navy-800 px-3 py-2 text-sm font-bold text-slate-200 md:flex">
          <CalendarDays className="h-4 w-4 text-slate-400" />
          {today}
        </span>

        <button
          type="button"
          onClick={() => setDark((d) => !d)}
          aria-label={dark ? 'الوضع الفاتح' : 'الوضع الليلي'}
          title={dark ? 'الوضع الفاتح' : 'الوضع الليلي'}
          className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-200 transition hover:bg-navy-700"
        >
          {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>

        {/* جرس التنبيهات: مستحقات النهاردة الحقيقية من السيرفر */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              refreshAlerts();
              setOpenMenu((m) => (m === 'bell' ? null : 'bell'));
            }}
            aria-label="التنبيهات"
            aria-expanded={openMenu === 'bell'}
            title="التنبيهات"
            className="relative flex h-11 w-11 items-center justify-center rounded-lg text-slate-200 transition hover:bg-navy-700"
          >
            <Bell className="h-5 w-5" />
            {alerts.length > 0 && (
              <span className="absolute top-1 right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-black text-white ring-2 ring-navy-900">
                {alerts.length}
              </span>
            )}
          </button>

          {openMenu === 'bell' && (
            <div className={`${panelClass} w-80 max-w-[calc(100vw-2rem)]`}>
              <p className="border-b border-slate-100 px-4 py-3 text-base font-black dark:border-slate-800">
                تنبيهات النهاردة
              </p>
              {alerts.length === 0 ? (
                <p className="px-4 py-5 text-center text-base font-bold text-slate-500 dark:text-slate-400">
                  مفيش تنبيهات النهاردة
                </p>
              ) : (
                <ul className="max-h-80 overflow-y-auto py-1.5">
                  {alerts.map((a) => (
                    <li key={a.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenu(null);
                          navigate(a.to);
                        }}
                        className="flex min-h-12 w-full items-center gap-2.5 px-4 py-2.5 text-right text-[15px] font-bold leading-relaxed transition hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-red-500" />
                        {a.text}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* المستخدم الحالي وقائمته */}
        {user && role && (
          <div className="relative border-r border-slate-700 pr-3">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'user' ? null : 'user'))}
              aria-label="قائمة المستخدم"
              aria-expanded={openMenu === 'user'}
              className="flex items-center gap-2.5 rounded-lg px-1 py-1 transition hover:bg-navy-700"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-600 text-base font-black ring-2 ring-slate-600">
                {user.name.trim().charAt(0) || '؟'}
              </span>
              <span className="hidden text-right sm:block">
                <span className="block max-w-36 truncate text-sm font-black leading-tight">{user.name}</span>
                <span className="block text-xs font-semibold text-slate-400">{roleLabels[role]}</span>
              </span>
              <ChevronDown className="hidden h-4 w-4 shrink-0 text-slate-400 sm:block" />
            </button>

            {openMenu === 'user' && (
              <div className={`${panelClass} w-64 max-w-[calc(100vw-2rem)]`}>
                <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                  <p className="truncate text-base font-black">{user.name}</p>
                  <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
                    {roleLabels[role]}
                  </p>
                </div>
                <div className="py-1.5">
                  {role === 'partner' && (
                    <Link
                      to="/users"
                      onClick={() => setOpenMenu(null)}
                      className="flex min-h-12 items-center gap-2.5 px-4 py-2.5 text-[15px] font-bold transition hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <ShieldCheck className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                      إدارة المستخدمين
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex min-h-12 w-full items-center gap-2.5 px-4 py-2.5 text-right text-[15px] font-bold text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950"
                  >
                    <LogOut className="h-5 w-5" />
                    تسجيل الخروج
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
