import { AlertTriangle } from 'lucide-react';
import Modal from './Modal';

interface ConfirmDialogProps {
  open: boolean;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** سؤال تأكيد بسيط قبل الحذف، بلغة سهلة */
export default function ConfirmDialog({
  open,
  message,
  confirmLabel = 'أيوه، احذف',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      title="متأكد؟"
      onClose={onCancel}
      footer={
        <>
          <button
            type="button"
            onClick={onConfirm}
            className="min-h-12 flex-1 rounded-xl bg-red-600 px-5 py-2.5 text-base font-black text-white transition hover:bg-red-700"
          >
            {confirmLabel}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="min-h-12 flex-1 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-base font-black text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            لا، رجوع
          </button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400">
          <AlertTriangle className="h-6 w-6" />
        </span>
        <p className="text-base font-bold leading-relaxed text-slate-700 dark:text-slate-200">
          {message}
        </p>
      </div>
    </Modal>
  );
}
