// أنواع بيانات المخزون والنواقص — بتيجي من الباك إند (GET /inventory)
// ملحوظة: الصفحة دي كميات بس، ما فيهاش أي أسعار أو تكاليف (الفني بيشوفها)

import { ApiError, api } from '../lib/api';

/** الخامات الأساسية في القائمة — و«أخرى» بتتفتح خانة نص */
export const INVENTORY_MATERIALS = [
  'صاج مجلفن',
  'ستانلس ستيل 304',
  'ألمونيوم 1050',
  'نحاس أحمر',
] as const;

export interface StockItem {
  id: string;
  material: string;
  thickness: number; // التخن بالملي
  sheets: number; // العدد الحالي باللوح — ممكن يبقى كسر زي 3.25
  weightKg: number; // الوزن التقريبي الحالي بالكيلو
  minSheets: number; // الحد الأدنى باللوح، لو نزلنا عنه يبقى نقص حرج
}

export interface SparePart {
  id: string;
  name: string;
  qty: number; // المتبقي
  unit: string; // قطعة / لتر ...
  minQty: number; // الحد الأدنى، بيتحسب منه حالة القطعة
}

export interface Withdrawal {
  id: string;
  date: string; // ISO
  itemId: string | null; // عشان حذف السحب يرجّع الكمية للمخزون
  itemLabel: string; // اسم الخامة وقت السحب، بيضل ظاهر حتى لو الخامة اتحذفت
  qty: number; // الكمية المسحوبة باللوح
  orderLabel: string; // لطلبية مين؟ أو «شغل داخلي»
  by: string; // مين سجّل السحب
}

export interface InventoryState {
  materials: StockItem[];
  spareParts: SparePart[];
  withdrawals: Withdrawal[];
}

export type StockStatus = 'ok' | 'near' | 'critical';

/** حالة المخزون: أقل من الحد الأدنى = نقص حرج، لحد مرة ونص الحد = يقترب */
export function stockStatus(qty: number, min: number): StockStatus {
  if (qty < min) return 'critical';
  if (qty <= min * 1.5) return 'near';
  return 'ok';
}

export const stockStatusChip: Record<StockStatus, { label: string; className: string }> = {
  ok: {
    label: 'كافي',
    className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  },
  near: {
    label: 'يقترب من الحد الأدنى',
    className: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  },
  critical: {
    label: 'نقص حرج',
    className: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
  },
};

export const spareStatusChip: Record<StockStatus, { label: string; className: string }> = {
  ok: {
    label: 'آمن',
    className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  },
  near: {
    label: 'يقترب من النفاد',
    className: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  },
  critical: {
    label: 'نقص حرج',
    className: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
  },
};

/** عرض التخن: 1 تبقى 1.0 و1.5 تفضل زي ما هي */
export const fmtThickness = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

export const stockLabel = (item: Pick<StockItem, 'material' | 'thickness'>) =>
  `${item.material} ${fmtThickness(item.thickness)} مم`;

/** طلبية مختصرة للاختيار في السحب وحجز الفضلات — اسم وتفاصيل بس، من غير أسعار */
export interface OrderOption {
  id: string;
  clientName: string;
  details: string;
}

/**
 * قائمة الطلبيات للاختيار: من GET /laser/today (متاحة للشريك والفني من غير أسعار).
 * المحاسب ما عندوش صلاحية الليزر، فبياخد نفس الحقول المختصرة من GET /orders
 * (اللي هو أصلًا مسموح له) وبنتجاهل أي أسعار في الرد.
 */
export async function fetchOrderOptions(): Promise<OrderOption[]> {
  try {
    const today = await api.get<{ orders: OrderOption[] }>('/laser/today');
    return today.orders ?? [];
  } catch (e) {
    if (e instanceof ApiError && e.status === 403) {
      const orders = await api.get<OrderOption[]>('/orders');
      return orders.map((o) => ({ id: o.id, clientName: o.clientName, details: o.details }));
    }
    throw e;
  }
}
