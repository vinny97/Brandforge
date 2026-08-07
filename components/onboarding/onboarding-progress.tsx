import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  POSTPAY_PROGRESS,
  PREPAY_PROGRESS,
  type OnboardingPhase,
} from "@/lib/onboarding/shell-config";

export function OnboardingProgress({
  phase,
  activeIndex,
  compact = false,
}: {
  phase: OnboardingPhase;
  activeIndex: number;
  compact?: boolean;
}) {
  const steps = phase === "postpay" ? POSTPAY_PROGRESS : PREPAY_PROGRESS;
  const safeIndex = Math.max(0, Math.min(steps.length - 1, activeIndex));
  const percent = ((safeIndex + 0.35) / steps.length) * 100;

  return (
    <div className="w-full" aria-label="Onboarding progress">
      <div
        className={cn(
          "w-full overflow-hidden rounded-full bg-[#ebe6ea]",
          compact ? "h-1" : "h-1.5",
        )}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#f36a4a] to-[#c96bff] transition-[width] duration-500 ease-out motion-reduce:transition-none"
          style={{ width: `${Math.min(100, Math.max(8, percent))}%` }}
        />
      </div>
      <ol
        className={cn(
          "hidden sm:flex sm:justify-between",
          compact ? "mt-2 gap-0.5" : "mt-2.5 gap-1",
        )}
      >
        {steps.map((step, index) => {
          const done = index < safeIndex;
          const current = index === safeIndex;
          return (
            <li
              key={step.id}
              className={cn(
                "inline-flex items-center gap-1 text-[10px] font-semibold tracking-[-0.01em]",
                current && "text-[#392A34]",
                done && "text-[#9161b0]",
                !current && !done && "text-[#b0a8b8]",
              )}
            >
              {done ? (
                <Check
                  size={10}
                  strokeWidth={2.5}
                  className="shrink-0 text-[#9161b0]"
                  aria-hidden
                />
              ) : null}
              {step.label}
            </li>
          );
        })}
      </ol>
      <p
        className={cn(
          "text-center text-[11px] font-semibold text-[#9161b0] sm:hidden",
          compact ? "mt-1.5" : "mt-2",
        )}
      >
        {steps[safeIndex]?.label} · {safeIndex + 1} of {steps.length}
      </p>
    </div>
  );
}
