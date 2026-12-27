import Card from '../components/Card';
import PageHeader from '../components/PageHeader';
import type { NavItem } from '../data/navigation';

interface PlaceholderPageProps {
  item: NavItem;
}

/**
 * صفحة مؤقتة لأقسام لسه هتتبني في الخطوات الجاية.
 * بتوضح اسم القسم وبيعمل إيه بلغة بسيطة، من غير بيانات وهمية.
 */
export default function PlaceholderPage({ item }: PlaceholderPageProps) {
  const Icon = item.icon;
  return (
    <div className="page-enter space-y-5">
      <PageHeader title={item.label} description={item.description} />
      <Card className="flex flex-col items-center px-6 py-14 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-100 text-blue-600 dark:bg-blue-950 dark:text-blue-400">
          <Icon className="h-8 w-8" />
        </span>
        <h3 className="mt-5 text-xl font-black text-slate-900 dark:text-white">لسه ما فيش بيانات هنا</h3>
        <p className="mt-2 max-w-md text-base font-semibold leading-relaxed text-slate-500 dark:text-slate-400">
          {item.description} الصفحة دي هتتبني في الخطوة الجاية، وهتلاقي فيها أزرار إضافة وتعديل وحذف واضحة.
        </p>
      </Card>
    </div>
  );
}
