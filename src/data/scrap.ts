// أنواع بيانات الهالك وبقايا الألواح — بتيجي من الباك إند (GET /scrap)

/** الخامات الأساسية في القائمة — و«أخرى» بتتفتح خانة نص */
export const SCRAP_MATERIALS = [
  'صاج مجلفن',
  'ستانلس ستيل 304',
  'ألمونيوم 1050',
  'نحاس أحمر',
] as const;

/** سعر كيلو الخردة التقديري لكل خامة، لحساب قيمة الفضلات */
export const scrapKgPrice = (material: string): number => {
  if (material.includes('ستانلس')) return 95;
  if (material.includes('ألمونيوم')) return 110;
  if (material.includes('نحاس')) return 220;
  if (material.includes('صاج')) return 40;
  return 0;
};

export type RemnantStatus = 'available' | 'reserved' | 'used';

export interface Remnant {
  id: string;
  material: string;
  thickness: number; // التخن بالملي
  lengthCm: number; // الطول بالسنتيمتر
  widthCm: number; // العرض بالسنتيمتر
  weightKg: number; // الوزن التقريبي بالكيلو
  shelf: string; // مكان التخزين، زي: رف الفضلات أ-1
  source: string; // طلبية المصدر
  status: RemnantStatus;
  reservedFor?: string | null; // محجوزة لطلبية إيه، لو محجوزة
  estimatedValue?: number; // القيمة التقديرية من السيرفر — مش بتيجي للفني
}

export interface ScrapLogEntry {
  id: string;
  type: string; // نوع الهالك
  reason: string; // السبب
  weightKg: number;
  date: string; // ISO
  source: string; // المصدر
}

export interface ScrapSale {
  id: string;
  type: string; // نوع الخردة
  weightKg: number;
  trader: string; // التاجر
  amount: number; // المبلغ بالجنيه
  date: string; // ISO
}

export interface ScrapState {
  remnants: Remnant[];
  scrapLog: ScrapLogEntry[];
  sales: ScrapSale[]; // فاضية للفني، السيرفر ما بيبعتهاش له أصلًا
}

/** القيمة التقديرية لفضلة واحدة: من السيرفر، أو الوزن × سعر كيلو خردة خامتها */
export const remnantValue = (r: Remnant) =>
  r.estimatedValue ?? r.weightKg * scrapKgPrice(r.material);
