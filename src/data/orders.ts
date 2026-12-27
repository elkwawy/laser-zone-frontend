// بيانات العملاء والطلبيات — تجريبية ومحفوظة في المتصفح لحد ما الباك إند يجهز

export type MaterialSource = 'factory' | 'client';

export interface Order {
  id: string;
  clientName: string;
  details: string;
  orderDate: string; // ISO
  source: MaterialSource;
  // لو الخامة من المصنع
  materialCost?: number;
  operationCost?: number;
  // لو العميل جايب الخامة
  material?: string;
  thickness?: number;
  minutePrice?: number; // سعر دقيقة الماكينة
  minutes?: number; // الدقايق المتوقعة — وتتعدل بعد الشغل بالدقايق الفعلية
  /**
   * السعر المحسوب: خامات + تشغيل، أو سعر الدقيقة × عدد الدقايق.
   * ده مش بالضرورة اللي العميل هيدفعه في الآخر.
   */
  computedTotal: number;
  /**
   * الخصم بالجنيه: موجب يعني خصم، وسالب يعني زيادة عن السعر المحسوب
   * (مثلًا الدقايق الفعلية طلعت أكتر من المتوقع).
   */
  discountAmount: number;
  /** نسبة الخصم من السعر المحسوب، برقم عشري واحد (16.7 مثلًا) */
  discountPercent: number;
  /** السعر النهائي المتفق عليه — اللي العميل هيدفعه فعلًا، وكل الحسابات عليه */
  finalTotal: number;
  paid: number;
  dueDate?: string | null; // موعد دفع المتبقي ISO
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const round1 = (n: number) => Math.round(n * 10) / 10;

/** الخصم (مبلغ ونسبة) من الفرق بين المحسوب والنهائي */
export function discountOf(computedTotal: number, finalTotal: number) {
  const amount = round2(computedTotal - finalTotal);
  const percent = computedTotal > 0 ? round1((amount / computedTotal) * 100) : 0;
  return { amount, percent };
}

/**
 * ترحيل الطلبيات القديمة المحفوظة قبل إضافة الخصم والسعر النهائي:
 * كان فيها total واحد بس، فيبقى هو المحسوب والنهائي والخصم صفر.
 */
export function normalizeOrder(o: Order & { total?: number }): Order {
  if (typeof o.finalTotal === 'number' && typeof o.computedTotal === 'number') return o;
  const total = o.total ?? 0;
  const { total: _legacy, ...rest } = o;
  return {
    ...rest,
    computedTotal: total,
    discountAmount: 0,
    discountPercent: 0,
    finalTotal: total,
  };
}

/**
 * جدول أسعار دقيقة الماكينة حسب الخامة والتخن (جنيه/دقيقة).
 * الشركاء يقدروا يعدلوا السعر يدويًا في كل طلبية.
 */
export const minutePrices: Record<string, Record<string, number>> = {
  'صاج مجلفن': { '1': 20, '1.5': 25, '2': 30, '3': 40 },
  'ستانلس ستيل 304': { '1': 30, '1.5': 35, '2': 40, '3': 55 },
  'ألمونيوم': { '1': 22, '1.5': 28, '2': 34, '3': 45 },
  'نحاس أحمر': { '1': 45, '1.5': 55, '2': 65, '3': 85 },
};

/** سعر الدقيقة لأقرب تخن موجود في الجدول */
export function lookupMinutePrice(material: string, thickness: number): number {
  const table = minutePrices[material];
  if (!table) return 20;
  const keys = Object.keys(table).map(Number);
  const closest = keys.reduce((best, k) =>
    Math.abs(k - thickness) < Math.abs(best - thickness) ? k : best,
  );
  return table[String(closest)];
}

export const seedOrders: Order[] = [
  {
    id: 'ord-1',
    clientName: 'شركة النور للمقاولات',
    details: 'قص صاج 2 مم - 450 قطعة',
    orderDate: '2026-12-20',
    source: 'factory',
    materialCost: 16000,
    operationCost: 8000,
    // مثال على الخصم: المحسوب 24,000 واتفقوا على 20,000
    computedTotal: 24000,
    discountAmount: 4000,
    discountPercent: 16.7,
    finalTotal: 20000,
    paid: 20000,
    dueDate: null,
  },
  {
    id: 'ord-2',
    clientName: 'الورشة الهندسية (أ. أحمد)',
    details: 'تشكيل ستانلس 304 - 180 دقيقة',
    orderDate: '2026-12-22',
    source: 'client',
    material: 'ستانلس ستيل 304',
    thickness: 1.5,
    minutePrice: 20,
    minutes: 180,
    computedTotal: 3600,
    discountAmount: 0,
    discountPercent: 0,
    finalTotal: 3600,
    paid: 1600,
    dueDate: '2026-12-27',
  },
  {
    id: 'ord-3',
    clientName: 'مصنع الأمل للحديد',
    details: 'تقطيع ألمونيوم ونحاس 1.5 مم',
    orderDate: '2026-12-18',
    source: 'factory',
    materialCost: 25000,
    operationCost: 10000,
    computedTotal: 35000,
    discountAmount: 0,
    discountPercent: 0,
    finalTotal: 35000,
    paid: 20000,
    dueDate: '2027-01-02',
  },
  {
    id: 'ord-4',
    clientName: 'م. خالد عبد الرحمن',
    details: 'قص ليزر صاج 1 مم - 80 دقيقة',
    orderDate: '2026-12-25',
    source: 'client',
    material: 'صاج مجلفن',
    thickness: 1,
    minutePrice: 20,
    minutes: 80,
    computedTotal: 1600,
    discountAmount: 0,
    discountPercent: 0,
    finalTotal: 1600,
    paid: 0,
    dueDate: '2026-12-27',
  },
  {
    id: 'ord-5',
    clientName: 'أولاد حسن للديكور',
    details: 'أعمال نحاس وزخارف 2 مم',
    orderDate: '2026-12-21',
    source: 'factory',
    materialCost: 13000,
    operationCost: 5500,
    computedTotal: 18500,
    discountAmount: 0,
    discountPercent: 0,
    finalTotal: 18500,
    paid: 18500,
    dueDate: null,
  },
];
