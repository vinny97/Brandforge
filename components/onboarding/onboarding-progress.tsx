import { cn } from "@/lib/utils";
import {
  POSTPAY_PROGRESS,
  PREPAY_PROGRESS,
  type OnboardingPhase,
} from "@/lib/onboarding/shell-config";

/**
 * Thin progress line only — step names live in the page title, not under the bar.
 */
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
  const percent = ((safeIndex + 0.45) / steps.length) * 100;
  const currentLabel = steps[safeIndex]?.label ?? "Onboarding";

  return (
    <div
      className="w-full"
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={steps.length}
      aria-valuenow={safeIndex + 1}
      aria-label={`${currentLabel}, step ${safeIndex + 1} of ${steps.length}`}
    >
      <div
        className={cn(
          "w-full overflow-hidden rounded-full bg-[#ebe6ea]/90",
          compact ? "h-1" : "h-1",
        )}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#f36a4a] to-[#c96bff] transition-[width] duration-500 ease-out motion-reduce:transition-none"
          style={{ width: `${Math.min(100, Math.max(10, percent))}%` }}
        />
      </div>
    </div>
  );
}
