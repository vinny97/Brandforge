import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Magic UI Bento Grid — clean asymmetric layout for brand identity,
 * business intelligence, and personalised marketing previews.
 */
export function BentoGrid({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("grid w-full gap-3.5 md:grid-cols-12", className)}>
      {children}
    </div>
  );
}

export function BentoCard({
  children,
  className,
  eyebrow,
  title,
  badge,
  icon,
}: {
  children: ReactNode;
  className?: string;
  eyebrow?: string;
  title?: string;
  badge?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "relative flex flex-col overflow-hidden rounded-2xl border border-[#18181B]/[0.09] bg-white p-5 shadow-[0_1px_2px_rgba(24,24,27,0.03)] transition-colors hover:border-[#18181B]/[0.14]",
        className,
      )}
    >
      {(eyebrow || title || icon || badge) && (
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            {icon ? (
              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#FFF3EF] text-[#EA5837]">
                {icon}
              </span>
            ) : null}
            <div>
              {eyebrow ? (
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#71717A]">
                  {eyebrow}
                </p>
              ) : null}
              {title ? (
                <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-[#18181B]">
                  {title}
                </h3>
              ) : null}
            </div>
          </div>
          {badge}
        </div>
      )}
      <div className="flex-1">{children}</div>
    </div>
  );
}
