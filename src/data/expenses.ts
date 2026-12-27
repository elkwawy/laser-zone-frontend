// أنواع المصروفات — البيانات بتيجي من الباك إند (GET /expenses)

export const MATERIALS = ['صاج مجلفن', 'ستانلس ستيل 304', 'ألمونيوم', 'نحاس أحمر'] as const;

export const RAW_CATEGORY = 'خامات المصنع (ألواح)';
export const RECURRING_CATEGORY = 'مصروفات دورية';

export const defaultCategories: string[] = [
  RAW_CATEGORY,
  'قطع غيار وصيانة',
  'فواتير ومرافق',
  'أجور وعمالة',
  RECURRING_CATEGORY,
];

export interface ExpenseCategory {
  id: string;
  name: string;
  isDefault?: boolean;
}

export interface RawMaterialExpense {
  id: string;
  material: string;
  thickness: number; // التخن بالملي
  weightKg: number;
  sheets: number; // عدد الألواح
  pricePerKg: number;
  total: number;
  date: string; // ISO
}

export type ExpenseType = 'عادية' | 'دورية أسبوعية' | 'دورية شهرية';

export interface OtherExpense {
  id: string;
  name: string;
  category: string;
  type: ExpenseType;
  amount: number;
  date: string; // ISO
}

/** عدد الألواح التقريبي من الوزن والتخن */
export const calcSheets = (weightKg: number, thickness: number) =>
  Math.max(1, Math.round(weightKg / (50 * (thickness || 1))));

export const seedRawMaterials: RawMaterialExpense[] = [
  { id: 'raw-1', material: 'صاج مجلفن', thickness: 1, weightKg: 1000, sheets: 20, pricePerKg: 40, total: 40000, date: '2026-12-22' },
  { id: 'raw-2', material: 'ستانلس ستيل 304', thickness: 2, weightKg: 500, sheets: 12, pricePerKg: 95, total: 47500, date: '2026-12-24' },
  { id: 'raw-3', material: 'ألمونيوم', thickness: 1.5, weightKg: 300, sheets: 8, pricePerKg: 110, total: 33000, date: '2026-12-25' },
  { id: 'raw-4', material: 'نحاس أحمر', thickness: 1, weightKg: 200, sheets: 5, pricePerKg: 220, total: 44000, date: '2026-12-26' },
];

export const seedOtherExpenses: OtherExpense[] = [
  { id: 'exp-1', name: 'عدسات ليزر مقاس 2 بوصة', category: 'قطع غيار وصيانة', type: 'عادية', amount: 3200, date: '2026-12-23' },
  { id: 'exp-2', name: 'كحول وسيراميك تنظيف', category: 'قطع غيار وصيانة', type: 'عادية', amount: 1500, date: '2026-12-24' },
  { id: 'exp-3', name: 'فاتورة كهرباء المصنع', category: 'فواتير ومرافق', type: 'دورية شهرية', amount: 6800, date: '2026-12-20' },
  { id: 'exp-4', name: 'فاتورة إنترنت المصنع', category: 'فواتير ومرافق', type: 'دورية شهرية', amount: 450, date: '2026-12-20' },
  { id: 'exp-5', name: 'أجور العمال الأسبوعية', category: 'أجور وعمالة', type: 'دورية أسبوعية', amount: 14500, date: '2026-12-24' },
];
