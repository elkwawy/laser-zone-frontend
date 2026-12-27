import { useCallback, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';

/** رسالة نجاح صغيرة تظهر تحت الشاشة وتختفي لوحدها */
export function useToast() {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const showToast = useCallback((msg: string) => {
    setMessage(msg);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(null), 3000);
  }, []);

  const toastNode = message ? (
    <div className="page-enter fixed bottom-5 left-1/2 z-[60] flex w-max max-w-[92vw] -translate-x-1/2 items-center gap-2 text-center rounded-2xl bg-slate-900 px-5 py-3 text-base font-bold text-white shadow-2xl dark:bg-white dark:text-slate-900">
      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400 dark:text-emerald-600" />
      {message}
    </div>
  ) : null;

  return { showToast, toastNode };
}
