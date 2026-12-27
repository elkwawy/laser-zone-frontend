import {
  BarChart3,
  Boxes,
  Briefcase,
  Crosshair,
  LayoutDashboard,
  Recycle,
  Truck,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** شرح بسيط بلغة سهلة: الصفحة دي بتعمل إيه */
  description: string;
}

export const navItems: NavItem[] = [
  {
    to: '/',
    label: 'الرئيسية',
    icon: LayoutDashboard,
    description: 'ملخص المصنع كله في صفحة واحدة: الأرباح والمصروفات والمستحقات والنواقص.',
  },
  {
    to: '/expenses',
    label: 'المصروفات والتصنيفات',
    icon: Wallet,
    description: 'هنا تسجل كل فلوس المصنع بيصرفها: خامات وقطع غيار وفواتير.',
  },
  {
    to: '/customers',
    label: 'حسابات العملاء',
    icon: Users,
    description: 'هنا طلبيات العملاء: مين دفع، ومين لسه عليه فلوس، وميعادها إمتى.',
  },
  {
    to: '/labor',
    label: 'العمالة والشركاء',
    icon: Briefcase,
    description: 'هنا العمال والشركاء: الأجور والتقييم ونسبة كل شريك في الربح.',
  },
  {
    to: '/inventory',
    label: 'المخزون والنواقص',
    icon: Boxes,
    description: 'هنا الخامات الموجودة في المصنع، وإيه اللي قرب يخلص ولازم يتطلب.',
  },
  {
    to: '/laser',
    label: 'تتبع ماكينات الليزر',
    icon: Crosshair,
    description: 'هنا تشغيل ماكينة الليزر: ابدأ وتوقف وإنهاء، وحساب دقايق كل شغلانة.',
  },
  {
    to: '/scrap',
    label: 'الهالك وبقايا الألواح',
    icon: Recycle,
    description: 'هنا بقايا الألواح الصالحة للاستخدام، والخردة اللي اتباعت وبكام.',
  },
  {
    to: '/suppliers',
    label: 'الموردين والمشتريات',
    icon: Truck,
    description: 'هنا اللي بنشتري منهم الخامات وقطع الغيار، والفلوس اللي لسه عليهم.',
  },
  {
    to: '/maintenance',
    label: 'صيانة الماكينة وتوقفات التشغيل',
    icon: Wrench,
    description: 'هنا صيانة الماكينة وقطع الغيار المستهلكة وأسباب توقف الشغل.',
  },
  {
    to: '/reports',
    label: 'التقارير والإحصائيات',
    icon: BarChart3,
    description: 'هنا ملخصات وأرقام تساعدك تعرف المصنع ماشي إزاي شهر بشهر.',
  },
];
