// أنواع الموردين والمشتريات — البيانات بتيجي من الباك إند (GET /suppliers)

export const SUPPLIERS_KEY = 'lz-v1-suppliers';

export interface SupplierInvoice {
  id: string;
  supplierName: string;
  invoiceDate: string; // ISO
  material: string; // الخامة / التوريد
  total: number; // إجمالي الفاتورة
  paid: number; // المدفوع للمورد
  dueDate?: string | null; // تاريخ استحقاق المتبقي (الآجل) ISO
  /** المتبقي والحالة زي ما السيرفر حسبهم */
  remaining?: number;
  status?: SupplierStatus;
}

export type SupplierStatus = 'paid' | 'due-today' | 'overdue' | 'pending';

/** المتبقي للمورد (الآجل) */
export function remainingOf(inv: SupplierInvoice) {
  return Math.max(0, inv.total - inv.paid);
}

export function statusOf(inv: SupplierInvoice, today: string): SupplierStatus {
  if (remainingOf(inv) <= 0) return 'paid';
  if (inv.dueDate && inv.dueDate < today) return 'overdue';
  if (inv.dueDate === today) return 'due-today';
  return 'pending';
}

/** ترحيل أي فواتير محفوظة ناقصة الحقول */
export function normalizeInvoice(inv: Partial<SupplierInvoice>): SupplierInvoice {
  return {
    id: inv.id ?? '',
    supplierName: inv.supplierName ?? '',
    invoiceDate: inv.invoiceDate ?? '',
    material: inv.material ?? '',
    total: typeof inv.total === 'number' ? inv.total : 0,
    paid: typeof inv.paid === 'number' ? inv.paid : 0,
    dueDate: inv.dueDate ?? null,
  };
}

export const seedSupplierInvoices: SupplierInvoice[] = [
  {
    id: 'sup-1',
    supplierName: 'شركة النيل للصلب',
    invoiceDate: '2026-12-18',
    material: 'صاج مجلفن (أطنان وألواح 1 مم و2 مم)',
    total: 120000,
    paid: 120000,
    dueDate: null,
  },
  {
    id: 'sup-2',
    supplierName: 'الدولية للستانلس ستيل',
    invoiceDate: '2026-12-22',
    material: 'ألواح ستانلس 304 (2 مم)',
    total: 95000,
    paid: 65000,
    dueDate: '2027-01-10',
  },
  {
    id: 'sup-3',
    supplierName: 'مصر للألمونيوم والنحاس',
    invoiceDate: '2026-12-24',
    material: 'ألواح نحاس وألمونيوم',
    total: 65000,
    paid: 47000,
    dueDate: '2026-12-27',
  },
  {
    id: 'sup-4',
    supplierName: 'الشركة المصرية للغازات والمستهلكات',
    invoiceDate: '2026-12-20',
    material: 'قطع غيار وعدسات ليزر وغاز',
    total: 22000,
    paid: 13000,
    dueDate: '2027-01-05',
  },
  {
    id: 'sup-5',
    supplierName: 'مكتب التوريدات الهندسية',
    invoiceDate: '2026-12-15',
    material: 'كحول وسيراميك وفوهات',
    total: 18000,
    paid: 18000,
    dueDate: null,
  },
];

/** أسعار الكيلو بالجنيه في آخر 3 شهور — للمقارنة في الرسم البياني */
export const priceMonths = ['أكتوبر', 'نوفمبر', 'ديسمبر'];

export const kiloPriceHistory: { material: string; prices: number[] }[] = [
  { material: 'صاج مجلفن', prices: [38, 39, 40] },
  { material: 'ستانلس 304', prices: [90, 92, 95] },
  { material: 'نحاس أحمر', prices: [210, 215, 220] },
];
