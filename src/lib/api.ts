/**
 * عميل الـ API — كل صفحات الفرونت بتكلم الباك إند من هنا.
 * التوكن بيتحفظ في localStorage وبيتبعت مع كل طلب.
 */

export const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined) ??
  (import.meta.env.VITE_API_BASE as string | undefined) ??
  'http://localhost:3000/api';

const TOKEN_KEY = 'lz-token';

export const getToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export const setToken = (token: string | null) => {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // التخزين مش متاح
  }
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** رسالة عربية بسيطة لأي خطأ، عشان المستخدم يفهم حصل إيه */
function friendlyMessage(status: number, serverMessage?: string): string {
  if (status === 0) return 'مش عارفين نوصل للسيرفر. اتأكد إن الباك إند شغال وجرّب تاني.';
  if (status === 401) return 'اسم المستخدم أو كلمة المرور مش صح.';
  if (status === 403) return 'الصفحة دي مش متاحة لصلاحياتك.';
  if (serverMessage && /[؀-ۿ]/.test(serverMessage)) return serverMessage;
  if (status === 400) return 'في بيانات ناقصة أو مش مظبوطة، راجع الخانات وجرّب تاني.';
  if (status === 404) return 'الحاجة دي مش موجودة، يمكن اتحذفت.';
  return 'حصلت مشكلة، جرّب تاني على مهلك.';
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, friendlyMessage(0));
  }

  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const msg = (data as { message?: string | string[] } | null)?.message;
    const serverMessage = Array.isArray(msg) ? msg[0] : msg;
    if (res.status === 401 && !path.startsWith('/auth/login')) {
      // الجلسة خلصت — نرجع لصفحة الدخول
      setToken(null);
      if (window.location.pathname !== '/login') window.location.href = '/login';
    }
    throw new ApiError(res.status, friendlyMessage(res.status, serverMessage));
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body),
  del: <T>(path: string) => request<T>('DELETE', path),
};
