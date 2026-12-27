// تنسيقات موحدة: فلوس وتواريخ وأرقام

export const fmtNum = (n: number) =>
  n.toLocaleString('en-US', { maximumFractionDigits: 2 });

export const fmtMoney = (n: number) => `${fmtNum(n)} ج.م`;

/** تاريخ اليوم بصيغة ISO: 2026-12-27 */
export const todayISO = () => {
  const d = new Date();
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** عرض التاريخ بصيغة يوم-شهر-سنة: 27-12-2026 */
export const fmtDate = (iso?: string | null) => {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}-${m}-${y}`;
};

export const uid = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** تنزيل ملف CSV يفتح في إكسل والعربي يظهر صح */
export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const escape = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = '﻿' + rows.map((r) => r.map(escape).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
