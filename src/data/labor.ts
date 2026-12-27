// أنواع بيانات العمالة والشركاء — بتيجي من الباك إند (GET /labor)

/** تقييم واحد للعامل من الشركاء */
export interface Evaluation {
  id: string;
  date: string; // ISO
  stars: number; // من 1 لـ 5
  note: string;
}

export interface Worker {
  id: string;
  name: string;
  job: string; // الوظيفة / التصنيف
  startDate: string; // ISO — تاريخ بدء العمل
  weeklyWage: number; // الأجر الأسبوعي بالجنيه، والشهري = الأسبوعي × 4
  evaluations: Evaluation[]; // سجل التقييمات، الأحدث آخر واحد
  archived: boolean; // مشي من المصنع واتنقل للأرشيف
  leaveDate?: string | null; // ISO — تاريخ المغادرة
  leaveReason?: string | null; // سبب المغادرة (اختياري)
  monthlyWage?: number; // بيحسبه السيرفر: الأسبوعي × 4
  currentRating?: number; // أحدث تقييم بالنجوم، وصفر لو لسه ما اتقيّمش
  latestNote?: string; // آخر ملاحظة من الشركاء
}

export interface Partner {
  id: string;
  name: string;
  percent: number; // نسبة الشريك في الأرباح %
}

export type DistributionPeriod = 'weekly' | 'monthly';

export const periodLabels: Record<DistributionPeriod, string> = {
  weekly: 'أسبوعي',
  monthly: 'شهري',
};

/** سجل صرف نصيب شريك في توزيعة أرباح */
export interface Distribution {
  id: string;
  date: string; // ISO — يوم تأكيد الصرف
  period: DistributionPeriod;
  totalAmount: number; // إجمالي مبلغ التوزيعة كلها
  partnerId: string | null;
  partnerName: string; // اسم الشريك وقت الصرف، عشان السجل ما يتغيرش لو الاسم اتعدل
  amount: number; // اللي قبضه الشريك فعلًا
  status: 'pending' | 'confirmed'; // الصرف بيبقى مؤكد بعد تأكيد الشريك
  confirmedBy: string | null; // اسم اللي أكّد الصرف
}

/** التوزيعة اللي شغالة دلوقتي ولسه ما خلصتش */
export interface DistributionRound {
  period: DistributionPeriod;
  /** المبلغ المكتوب في خانة التوزيع، و null يعني لسه على الاقتراح المحسوب */
  amount: number | null;
  paidPartnerIds: string[]; // الشركاء اللي قبضوا في التوزيعة دي
}

export interface SuggestionBreakdown {
  collected: number; // المحصل من العملاء
  paidExpenses: number; // المصروفات المدفوعة
  alreadyDistributed: number; // اللي اتوزع على الشركاء قبل كده
  suggested: number; // الاقتراح النهائي، مش أقل من صفر
}

/** شكل رد GET /labor بعد تسطيحه للصفحة */
export interface LaborData {
  workers: Worker[];
  partners: Partner[];
  totalPercent: number; // مجموع نسب الشركاء من السيرفر — المفروض يبقى 100
  percentWarning: string | null;
  distributions: Distribution[];
  round: DistributionRound;
  suggested: SuggestionBreakdown; // اقتراح المبلغ القابل للتوزيع من السيرفر
}

/** الأجر الشهري = الأسبوعي × 4 أسابيع */
export const monthlyWage = (w: Worker) => w.monthlyWage ?? w.weeklyWage * 4;

/** أحدث تقييم للعامل، أو null لو لسه ما اتقيّمش */
export const latestEvaluation = (w: Worker): Evaluation | null =>
  w.evaluations.length > 0 ? w.evaluations[w.evaluations.length - 1] : null;

/** التقييم الحالي بالنجوم، وصفر لو لسه ما اتقيّمش */
export const currentRating = (w: Worker) => w.currentRating ?? latestEvaluation(w)?.stars ?? 0;

/** آخر ملاحظة من الشركاء على العامل */
export const latestNote = (w: Worker) => w.latestNote ?? latestEvaluation(w)?.note ?? '';

/** نصيب شريك من مبلغ توزيع، متقرب لقرشين */
export const partnerShare = (amount: number, percent: number) =>
  Math.round(((amount * percent) / 100) * 100) / 100;
