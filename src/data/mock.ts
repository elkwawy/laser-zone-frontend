// بيانات تجريبية للعرض فقط — هتتبدل ببيانات حقيقية من الباك إند بعدين

export const fmt = (n: number) => n.toLocaleString('en-US');

export interface MonthData {
  month: string;
  materials: number; // تكلفة الخامات (بالألف جنيه)
  expenses: number; // المصروفات الإجمالية (بالألف جنيه)
  profit: number; // الأرباح الصافية (بالألف جنيه)
}

export const monthlyData: MonthData[] = [
  { month: 'يوليو', materials: 115, expenses: 75, profit: 58 },
  { month: 'أغسطس', materials: 130, expenses: 82, profit: 70 },
  { month: 'سبتمبر', materials: 140, expenses: 88, profit: 82 },
  { month: 'أكتوبر', materials: 160, expenses: 92, profit: 105 },
  { month: 'نوفمبر', materials: 175, expenses: 90, profit: 125 },
  { month: 'ديسمبر', materials: 192, expenses: 85.4, profit: 142.5 },
];

export interface PartnerShare {
  name: string;
  percent: number;
  amount: number;
}

export const partnerShares: PartnerShare[] = [
  { name: 'الحاج محمد', percent: 40, amount: 57000 },
  { name: 'المهندس كريم', percent: 35, amount: 49875 },
  { name: 'أ. عصام', percent: 25, amount: 35625 },
];

export interface Shortage {
  item: string;
  remaining: string;
  level: 'critical' | 'low';
  percent: number; // نسبة المتبقي من الحد الآمن
}

export const shortages: Shortage[] = [
  { item: 'صاج مجلفن 1 مم', remaining: 'متبقي 4 ألواح', level: 'critical', percent: 20 },
  { item: 'نحاس أحمر 1 مم', remaining: 'متبقي 3 ألواح', level: 'critical', percent: 25 },
  { item: 'عدسات ليزر 2 بوصة', remaining: 'متبقي قطعة واحدة', level: 'critical', percent: 15 },
  { item: 'كحول تنظيف العدسات', remaining: 'متبقي 2 لتر', level: 'low', percent: 40 },
];
