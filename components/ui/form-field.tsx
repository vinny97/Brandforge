import type { ReactNode } from "react";

export function FormField({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-4">
        <label
          htmlFor={htmlFor}
          className="text-sm font-semibold text-[#292824]"
        >
          {label}
        </label>
        {hint && <span className="text-xs text-[#77736b]">{hint}</span>}
      </div>
      {children}
    </div>
  );
}
