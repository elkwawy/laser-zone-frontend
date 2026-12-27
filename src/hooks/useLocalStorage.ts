import { useEffect, useState } from 'react';

/**
 * حالة محفوظة في المتصفح، عشان التعديلات ما تضيعش مع تحديث الصفحة.
 * دي مرحلة مؤقتة لحد ما الباك إند يجهز.
 */
export function useLocalStorage<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // التخزين مش متاح، الحالة هتشتغل للجلسة دي بس
    }
  }, [key, value]);

  return [value, setValue] as const;
}
