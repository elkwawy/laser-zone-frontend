import { Pencil, Trash2 } from 'lucide-react';

interface RowActionsProps {
  onEdit?: () => void;
  onDelete?: () => void;
  editLabel?: string;
  deleteLabel?: string;
}

/**
 * أزرار تعديل وحذف واضحة لأي جدول أو قائمة.
 * كبيرة وسهلة اللمس، ومكتوب عليها بالعربي عشان تبقى مفهومة لأي حد.
 */
export default function RowActions({
  onEdit,
  onDelete,
  editLabel = 'تعديل',
  deleteLabel = 'حذف',
}: RowActionsProps) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={onEdit}
        aria-label={editLabel}
        className="flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-700 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
      >
        <Pencil className="h-4 w-4" />
        {editLabel}
      </button>
      <button
        type="button"
        onClick={onDelete}
        aria-label={deleteLabel}
        className="flex min-h-10 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-sm font-bold text-red-600 transition hover:border-red-400 hover:bg-red-50 dark:border-red-900 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950"
      >
        <Trash2 className="h-4 w-4" />
        {deleteLabel}
      </button>
    </div>
  );
}
