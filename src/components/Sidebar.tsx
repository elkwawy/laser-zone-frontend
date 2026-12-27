import { NavLink } from 'react-router-dom';
import { ShieldCheck, X } from 'lucide-react';
import { canAccess, roleLabels, useAuth } from '../auth/AuthContext';
import { navItems, type NavItem } from '../data/navigation';

/** إدارة المستخدمين للشريك بس — بتظهر في القائمة على حسب الصلاحية */
const usersItem: NavItem = {
  to: '/users',
  label: 'إدارة المستخدمين',
  icon: ShieldCheck,
  description: 'مين يقدر يدخل على لوحة المصنع، وكل واحد يشوف إيه.',
};

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

export default function Sidebar({ open, onClose }: SidebarProps) {
  const { user, role } = useAuth();
  // القائمة فيها بس الصفحات اللي دور المستخدم يقدر يفتحها
  const visibleItems = [...navItems, usersItem].filter((item) => canAccess(role, item.to));

  return (
    <>
      {/* خلفية غامقة على الموبايل لما القائمة مفتوحة */}
      {open && (
        <button
          type="button"
          aria-label="إغلاق القائمة"
          onClick={onClose}
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
        />
      )}

      <aside
        className={`fixed top-0 right-0 z-40 flex h-full w-72 shrink-0 flex-col bg-navy-800 text-slate-200 shadow-xl transition-transform duration-300 lg:sticky lg:top-16 lg:z-20 lg:h-[calc(100vh-4rem)] lg:w-64 lg:translate-x-0 lg:shadow-none ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-4 pt-4 lg:hidden">
          <p className="text-base font-black text-white">القائمة</p>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق القائمة"
            className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-200 transition hover:bg-navy-700"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="أقسام المصنع">
          {visibleItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={onClose}
              className={({ isActive }) =>
                `flex min-h-12 items-center gap-3 rounded-xl px-3.5 py-2.5 text-[15px] font-bold transition ${
                  isActive
                    ? 'border-r-4 border-emerald-400 bg-navy-700 text-white'
                    : 'text-slate-300 hover:bg-navy-700/60 hover:text-white'
                }`
              }
            >
              <item.icon className="h-5 w-5 shrink-0" />
              <span className="leading-snug">{item.label}</span>
              {item.to === '/laser' && (
                <span className="ms-auto h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-emerald-400" />
              )}
            </NavLink>
          ))}
        </nav>

        <div className="space-y-3 border-t border-slate-700/70 bg-navy-900/60 p-4">
          {user && role && (
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-black text-white ring-2 ring-slate-600">
                {user.name.trim().charAt(0) || '؟'}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-black leading-tight text-white">{user.name}</p>
                <p className="text-xs font-semibold text-slate-400">{roleLabels[role]}</p>
              </div>
            </div>
          )}
          <div className="flex items-center gap-2 text-sm font-bold text-slate-200">
            <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-emerald-400" />
            ماكينة الليزر رقم 1: شغالة دلوقتي
          </div>
        </div>
      </aside>
    </>
  );
}
