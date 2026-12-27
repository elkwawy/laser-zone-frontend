// أنواع صيانة الماكينة وتوقفات التشغيل — البيانات بتيجي من الباك إند (GET /maintenance)
// ملحوظة: الصفحة دي مفيهاش فلوس خالص، الفني يقدر يشوفها ويشتغل عليها بأمان.

export interface SparePart {
  id: string;
  name: string;
  installDate: string; // ISO
  /** العمر الافتراضي بساعات التشغيل — null يعني صيانة دورية مستمرة من غير عمر */
  lifeHours: number | null;
  consumedHours: number; // ساعات التشغيل المستهلكة من العمر الافتراضي
  technician: string;
  status: 'active' | 'replaced';
  replacedDate?: string | null; // تاريخ الاستبدال لو اتبدلت
  note?: string | null; // ملاحظة زي: تنظيف دوري يومي
}

export interface ScheduleItem {
  id: string;
  name: string;
  frequency: string; // كل قد إيه — نص حر زي: يومي / كل 100 ساعة / أسبوعي
  progressPercent: number; // وصلنا لكام في المية من الميعاد
  intervalHours: number; // ساعات التشغيل بين كل مرة والتانية (لإعادة الضبط)
  hoursRemaining: number; // المتبقي لحد الميعاد بساعات التشغيل
}

export interface MaintenanceLogEntry {
  id: string;
  description: string;
  date: string; // ISO
  technician: string;
  note?: string | null;
}

export interface DowntimeSeed {
  reason: string;
  hours: number;
}

/** رد GET /maintenance — قطع + جدول دوري + سجل + أرقام تشغيل الشهر */
export interface MaintenanceOverview {
  parts: SparePart[];
  schedule: ScheduleItem[];
  log: MaintenanceLogEntry[];
  /** ساعات تشغيل الشهر قبل إضافة جلسات النهاردة من صفحة الليزر */
  baseRunHoursThisMonth: number;
  /** ساعات توقف الشهر الأساسية، بتتوزع على الأسباب وبيتدمج عليها توقفات النهاردة */
  downtimeSeed: DowntimeSeed[];
  runHoursThisMonth: number;
  laserTodayMinutes: number;
}

/** أسباب التوقف اللي بنحلل بيها، بترتيب ثابت */
export const downtimeReasons = [
  'انقطاع الكهرباء',
  'تغيير لوح الصاج',
  'أعطال وصيانة مفاجئة',
  'انتظار خامات ومناولة',
] as const;

/** تحويل سبب التوقف من صفحة الليزر لفئة التحليل */
export function mapPauseReason(reason: string): (typeof downtimeReasons)[number] {
  const r = reason.trim();
  if (r.includes('كهرباء')) return 'انقطاع الكهرباء';
  if (r.includes('لوح')) return 'تغيير لوح الصاج';
  if (r.includes('راحة') || r.includes('انتظار') || r.includes('مناولة') || r.includes('وردية'))
    return 'انتظار خامات ومناولة';
  // صيانة رأس الليزر وأخرى وأي سبب مش معروف يروح للأعطال والصيانة
  return 'أعطال وصيانة مفاجئة';
}
