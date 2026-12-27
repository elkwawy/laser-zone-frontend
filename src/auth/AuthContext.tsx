import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, getToken, setToken } from '../lib/api';

/**
 * تسجيل دخول حقيقي على الباك إند (NestJS + JWT).
 * الصلاحيات مفروضة من السيرفر، والفرونت بيخفي اللي مش متاح بس.
 */

export type Role = 'partner' | 'technician' | 'accountant';

export interface AppUser {
  id: string;
  username: string;
  name: string;
  role: Role;
}

export const roleLabels: Record<Role, string> = {
  partner: 'شريك / مدير',
  technician: 'فني ماكينة',
  accountant: 'محاسب',
};

export const DEMO_PASSWORD = '1234';

/** حسابات تجريبية معروضة في صفحة الدخول للتجربة السريعة */
export const demoAccounts: { username: string; name: string; role: Role }[] = [
  { username: 'ahmed', name: 'م. أحمد', role: 'partner' },
  { username: 'technician', name: 'أحمد جابر الصاوي', role: 'technician' },
  { username: 'accountant', name: 'المحاسب', role: 'accountant' },
];

/** كل دور يقدر يفتح صفحات إيه */
export const roleRoutes: Record<Role, string[]> = {
  partner: ['/', '/expenses', '/customers', '/labor', '/inventory', '/laser', '/scrap', '/suppliers', '/maintenance', '/reports', '/users'],
  technician: ['/', '/inventory', '/laser', '/scrap', '/maintenance'],
  accountant: ['/', '/expenses', '/customers', '/labor', '/inventory', '/scrap', '/suppliers', '/reports'],
};

export const canAccess = (role: Role | null, path: string) =>
  !!role && roleRoutes[role].includes(path);

/** الصفحة اللي يروح لها كل دور بعد الدخول أو عند منع صفحة */
export const homeFor = (role: Role) => (role === 'technician' ? '/laser' : '/');

interface AuthValue {
  user: AppUser | null;
  role: Role | null;
  /** بنتحقق من الجلسة المحفوظة عند فتح الصفحة */
  loading: boolean;
  users: AppUser[];
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => void;
  loadUsers: () => Promise<void>;
  addUser: (input: { username: string; name: string; role: Role; password: string }) => Promise<void>;
  updateUser: (
    id: string,
    patch: Partial<Pick<AppUser, 'name' | 'role'>> & { password?: string },
  ) => Promise<void>;
  deleteUser: (id: string) => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!getToken()) {
        setLoading(false);
        return;
      }
      try {
        const me = await api.get<AppUser>('/auth/me');
        if (!cancelled) setUser(me);
      } catch {
        setToken(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    try {
      const res = await api.post<{ accessToken: string; user: AppUser }>('/auth/login', {
        username,
        password,
      });
      setToken(res.accessToken);
      setUser(res.user);
      return true;
    } catch {
      return false;
    }
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setUsers([]);
  }, []);

  const loadUsers = useCallback(async () => {
    const list = await api.get<AppUser[]>('/users');
    setUsers(list);
  }, []);

  const addUser = useCallback(
    async (input: { username: string; name: string; role: Role; password: string }) => {
      const created = await api.post<AppUser>('/users', input);
      setUsers((prev) => [...prev, created]);
    },
    [],
  );

  const updateUser = useCallback(
    async (id: string, patch: Partial<Pick<AppUser, 'name' | 'role'>> & { password?: string }) => {
      const updated = await api.patch<AppUser>(`/users/${id}`, patch);
      setUsers((prev) => prev.map((u) => (u.id === id ? updated : u)));
      setUser((prev) => (prev?.id === id ? updated : prev));
    },
    [],
  );

  const deleteUser = useCallback(async (id: string) => {
    await api.del(`/users/${id}`);
    setUsers((prev) => prev.filter((u) => u.id !== id));
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      user,
      role: user?.role ?? null,
      loading,
      users,
      login,
      logout,
      loadUsers,
      addUser,
      updateUser,
      deleteUser,
    }),
    [user, loading, users, login, logout, loadUsers, addUser, updateUser, deleteUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth لازم يبقى جوّه AuthProvider');
  return ctx;
}
