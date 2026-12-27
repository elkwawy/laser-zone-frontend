import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';

/** خانات إدخال كبيرة وواضحة، مناسبة لأي حد */

const inputClass =
  'min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-bold text-slate-900 outline-none transition placeholder:font-semibold placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:ring-blue-900';

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-base font-black text-slate-800 dark:text-slate-100">
        {label}
      </span>
      {children}
      {hint && (
        <span className="mt-1 block text-sm font-semibold text-slate-500 dark:text-slate-400">
          {hint}
        </span>
      )}
    </label>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={inputClass} />;
}

export function NumberInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      {...props}
      className={`${inputClass} text-left [direction:ltr]`}
    />
  );
}

export function DateInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input type="date" {...props} className={inputClass} />;
}

export function SelectInput(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={inputClass} />;
}

/** عنوان مجموعة اختيارات — من غير label عشان الضغط ما يتلخبطش بين الأزرار */
export function ChoiceField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <span className="mb-1.5 block text-base font-black text-slate-800 dark:text-slate-100">
        {label}
      </span>
      {children}
    </div>
  );
}

/** اختيارين كبار واضحين بدل قائمة صغيرة */
export function BigChoice<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; hint?: string }[];
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            aria-pressed={active}
            className={`min-h-14 rounded-2xl border-2 px-3 py-3 text-center transition ${
              active
                ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950 dark:text-blue-200'
                : 'border-slate-300 bg-white text-slate-700 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            <span className="block text-base font-black">{opt.label}</span>
            {opt.hint && (
              <span className="mt-0.5 block text-xs font-bold opacity-75">{opt.hint}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p className="rounded-xl bg-red-50 px-4 py-3 text-base font-bold text-red-700 dark:bg-red-950 dark:text-red-300">
      {message}
    </p>
  );
}

/** صندوق ملخص الحساب اللي بيظهر وانت بتكتب */
export function SummaryBox({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-1.5 rounded-2xl bg-blue-50 px-4 py-3.5 text-base font-bold text-blue-900 dark:bg-blue-950/60 dark:text-blue-100">
      {children}
    </div>
  );
}
