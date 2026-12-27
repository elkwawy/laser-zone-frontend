import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import { useToast } from './components/Toast';
import { AuthProvider, canAccess, homeFor, useAuth } from './auth/AuthContext';
import Customers from './pages/Customers';
import Dashboard from './pages/Dashboard';
import Expenses from './pages/Expenses';
import Inventory from './pages/Inventory';
import Labor from './pages/Labor';
import Laser from './pages/Laser';
import Login from './pages/Login';
import Maintenance from './pages/Maintenance';
import Reports from './pages/Reports';
import Scrap from './pages/Scrap';
import Suppliers from './pages/Suppliers';
import Users from './pages/Users';

/**
 * حارس الصفحة: لو دور المستخدم ما يقدرش يفتح الصفحة دي،
 * يرجع لصفحته الأساسية وتطلع له رسالة توضح السبب مرة واحدة بس.
 */
function Guarded({
  path,
  onDenied,
  children,
}: {
  path: string;
  onDenied: (msg: string) => void;
  children: ReactNode;
}) {
  const { role } = useAuth();
  const allowed = canAccess(role, path);
  const firedRef = useRef(false);

  useEffect(() => {
    if (!allowed && role && !firedRef.current) {
      firedRef.current = true;
      onDenied('الصفحة دي مش متاحة لصلاحياتك');
    }
  }, [allowed, role, onDenied]);

  if (!role) return <Navigate to="/login" replace />;
  if (!allowed) return <Navigate to={homeFor(role)} replace />;
  return <>{children}</>;
}

function Shell() {
  const { user, role, loading } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { showToast, toastNode } = useToast();

  // بنتحقق من الجلسة المحفوظة — شاشة تحميل بسيطة بدل وميض صفحة الدخول
  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-100 dark:bg-slate-950">
        <p className="text-2xl font-black text-slate-900 dark:text-white">مصنع ليزر زوم</p>
        <p className="text-lg font-bold text-slate-500 dark:text-slate-400">بنحمّل...</p>
      </div>
    );
  }

  // من غير تسجيل دخول: صفحة الدخول بس، وأي حاجة تانية ترجع لها
  if (!user || !role) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  const guard = (path: string, element: ReactNode) => (
    <Guarded path={path} onDenied={showToast}>
      {element}
    </Guarded>
  );

  return (
    <div className="flex min-h-screen flex-col">
      <Header onOpenSidebar={() => setSidebarOpen(true)} />
      <div className="flex flex-1 items-start">
        <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
        <main className="mx-auto w-full min-w-0 max-w-[1600px] flex-1 p-4 pb-10 sm:p-6 lg:p-7">
          <Routes>
            <Route path="/login" element={<Navigate to={homeFor(role)} replace />} />
            <Route path="/" element={guard('/', <Dashboard />)} />
            <Route path="/expenses" element={guard('/expenses', <Expenses />)} />
            <Route path="/customers" element={guard('/customers', <Customers />)} />
            <Route path="/labor" element={guard('/labor', <Labor />)} />
            <Route path="/inventory" element={guard('/inventory', <Inventory />)} />
            <Route path="/laser" element={guard('/laser', <Laser />)} />
            <Route path="/scrap" element={guard('/scrap', <Scrap />)} />
            <Route path="/suppliers" element={guard('/suppliers', <Suppliers />)} />
            <Route path="/maintenance" element={guard('/maintenance', <Maintenance />)} />
            <Route path="/reports" element={guard('/reports', <Reports />)} />
            <Route path="/users" element={guard('/users', <Users />)} />
            <Route path="*" element={<Navigate to={homeFor(role)} replace />} />
          </Routes>
        </main>
      </div>
      {toastNode}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Shell />
      </BrowserRouter>
    </AuthProvider>
  );
}
