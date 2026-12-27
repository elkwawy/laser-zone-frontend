import type { LucideIcon } from 'lucide-react';
import Card from './Card';

interface KpiCardProps {
  title: string;
  value: string;
  unit?: string;
  subtitle?: string;
  icon: LucideIcon;
  iconClass: string; // ألوان أيقونة الكارت
  badge?: { text: string; className: string };
}

export default function KpiCard({
  title,
  value,
  unit,
  subtitle,
  icon: Icon,
  iconClass,
  badge,
}: KpiCardProps) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-base font-bold text-slate-700 dark:text-slate-200">{title}</p>
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconClass}`}>
          <Icon className="h-5 w-5" />
        </span>
      </div>
      <p className="mt-3 text-3xl font-black tracking-tight text-slate-900 dark:text-white sm:text-4xl">
        {value}
        {unit && <span className="ms-1.5 text-lg font-bold text-slate-500 dark:text-slate-400">{unit}</span>}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {subtitle && <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{subtitle}</p>}
        {badge && (
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${badge.className}`}>{badge.text}</span>
        )}
      </div>
    </Card>
  );
}
