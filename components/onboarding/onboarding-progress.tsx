import { cn } from "@/lib/utils";
import {
  POSTPAY_PROGRESS,
  PREPAY_PROGRESS,
  type OnboardingPhase,
} from "@/lib/onboarding/shell-config";

export function OnboardingProgress({
  phase,
  activeIndex,
}: {
  phase: OnboardingPhase;
  activeIndex: number;
}) {
  const steps = phase === "postpay" ? POSTPAY_PROGRESS : PREPAY_PROGRESS;
  const safeIndex = Math.max(0, Math.min(steps.length - 1, activeIndex));
  const percent = ((safeIndex + 1) / steps.length) * 100;

  return (
    <div className="w-full" aria-label="Onboarding progress">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ebe6ea]">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#f36a4a] to-[#c96bff] transition-[width] duration-500 ease-out motion-reduce:transition-none"
          style={{ width: `${percent}%` }}
        />
      </div>
      <ol className="mt-3 hidden gap-1 sm:flex sm:justify-between">
        {steps.map((step, index) => {
          const done = index < safeIndex;
          const current = index === safeIndex;
          return (
            <li
              key={step.id}
              className={cn(
                "text-[11px] font-semibold tracking-[-0.01em]",
                current && "text-[#392A34]",
                done && "text-[#9161b0]",
                !current && !done && "text-[#a39aab]",
              )}
            >
              {step.label}
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-center text-[11px] font-semibold text-[#9161b0] sm:hidden">
        {steps[safeIndex]?.label} · {safeIndex + 1} of {steps.length}
      </p>
    </div>
  );
}
