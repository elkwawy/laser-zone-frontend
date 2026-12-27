// أنواع تتبع ماكينات الليزر — البيانات بتيجي من الباك إند (GET /laser/today)

export type JobStatus = 'running' | 'paused';

/** الشغلانة الحالية على ماكينة — من السيرفر بالتوقيتات، فالمؤقّت بيكمّل بعد تحديث الصفحة */
export interface CurrentJob {
  orderId: string;
  status: JobStatus;
  /** بداية الشوط الحالي الشغال (epoch ms) — موجود بس وهي شغالة */
  startedAt: number | null;
  pauseReason?: string;
  pauseNote?: string;
  pauseStartedAt?: number | null;
}

export interface Machine {
  id: string;
  name: string;
  /** الشغلانة الحالية على الماكينة — null لو جاهزة للبدء */
  current?: CurrentJob | null;
}

export type SessionSource = 'live' | 'manual';

export interface SessionRecord {
  id: string;
  machineId: string;
  orderId: string;
  date: string; // ISO يوم الجلسة
  startAt: number; // epoch ms
  endAt: number; // epoch ms
  minutes: number;
  source: SessionSource;
  /** سبب التوقف اللي أنهى الجلسة دي، لو وقفت مؤقتًا */
  pauseReason?: string;
  pauseNote?: string;
}

/** فترة توقف صريحة: من لحظة التوقف المؤقت لحد الاستئناف أو إنهاء اليوم */
export interface PauseRecord {
  id: string;
  machineId: string;
  orderId: string;
  date: string;
  reason: string;
  note?: string;
  startedAt: number;
  endedAt: number | null; // null = لسه واقفين
}

export interface FinishedJob {
  id: string;
  orderId: string;
  machineId: string;
  date: string;
  totalMinutes: number;
  finishedAt: number;
}

/** طلبية مختصرة من /laser/today — من غير أي أسعار، عشان الفني يختار الشغلانة */
export interface LaserOrderShort {
  id: string;
  clientName: string;
  details: string;
  source: 'factory' | 'client';
  orderDate: string;
}

/** رد GET /laser/today كامل: حالة النهاردة لكل الماكينات */
export interface LaserToday {
  date: string;
  machines: Machine[];
  sessions: SessionRecord[];
  pauses: PauseRecord[];
  finished: FinishedJob[];
  orders: LaserOrderShort[];
}

export const pauseReasons = [
  'تغيير لوح الصاج',
  'انقطاع الكهرباء',
  'صيانة رأس الليزر',
  'راحة / تبديل وردية',
  'أخرى',
] as const;
