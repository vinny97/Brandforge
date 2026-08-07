import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BrandMark } from "@/components/brandforge/brand-mark";
import { OnboardingProgress } from "@/components/onboarding/onboarding-progress";
import {
  getOnboardingStepMeta,
  shellMaxWidthClass,
  type OnboardingShellWidth,
} from "@/lib/onboarding/shell-config";
import { cn } from "@/lib/utils";

/**
 * Shared onboarding chrome: header + progress fixed at top, step content
 * centred in the remaining viewport (desktop). Mobile scrolls naturally.
 */
export function OnboardingShell({
  step,
  children,
  title: titleOverride,
  description: descriptionOverride,
  width: widthOverride,
  hideHeader: hideHeaderOverride,
  backHref,
  backLabel = "Back",
  footer,
  businessName,
  /** Compact top chrome for loading steps (scan / creating). */
  compact = false,
}: {
  step: string;
  children: ReactNode;
  title?: string;
  description?: string;
  width?: OnboardingShellWidth;
  hideHeader?: boolean;
  backHref?: string | null;
  backLabel?: string;
  footer?: ReactNode;
  businessName?: string | null;
  compact?: boolean;
}) {
  const meta = getOnboardingStepMeta(step);
  const width = widthOverride ?? meta.width;
  const hideHeader = hideHeaderOverride ?? meta.hideHeader ?? false;
  const title = titleOverride ?? meta.title;
  const description = descriptionOverride ?? meta.description;
  const isLoadingStep =
    compact || meta.loadingStep || step === "scan" || step === "creating";

  return (
    <div className="relative flex min-h-dvh flex-1 flex-col">
      {/* Shared subtle BrandForge atmosphere — continuous across steps */}
      <div
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        aria-hidden
      >
        <div className="absolute inset-0 bg-[#faf9f6]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_85%_55%_at_50%_18%,rgba(255,236,224,0.55)_0%,transparent_62%)]" />
        <div className="absolute -left-28 top-[18%] h-72 w-72 rounded-full bg-[#ffd8c4]/20 blur-3xl" />
        <div className="absolute -right-24 bottom-[12%] h-80 w-80 rounded-full bg-[#e4d4f4]/18 blur-3xl" />
        {/* Faint forge geometry */}
        <div className="absolute left-1/2 top-[42%] h-[28rem] w-[28rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#e8e0d8]/40" />
        <div className="absolute left-1/2 top-[42%] h-[18rem] w-[18rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#f0e6de]/50" />
      </div>

      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-8 pt-4 sm:px-6 sm:pb-10 sm:pt-5">
        <header
          className={cn(
            "mx-auto flex w-full max-w-3xl shrink-0 flex-col items-center",
            isLoadingStep ? "gap-3 sm:gap-3.5" : "gap-4 sm:gap-5",
          )}
        >
          <div className="flex w-full items-center justify-between gap-3">
            <BrandMark href="/" />
            {backHref ? (
              <Link
                href={backHref}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#74606A] transition hover:text-[#392A34]"
              >
                <ArrowLeft size={14} aria-hidden />
                {backLabel}
              </Link>
            ) : (
              <span className="w-16" aria-hidden />
            )}
          </div>
          <div className="w-full">
            <OnboardingProgress
              phase={meta.phase}
              activeIndex={meta.progressIndex}
              compact={isLoadingStep}
            />
          </div>
        </header>

        {/* Flexible content region — centre short steps in remaining viewport */}
        <div
          className={cn(
            "mx-auto flex w-full flex-1 flex-col",
            shellMaxWidthClass(width),
            isLoadingStep
              ? "justify-center py-4 sm:py-6"
              : "justify-start pt-5 sm:pt-7",
          )}
        >
          <div className="w-full animate-[onboarding-fade-in_280ms_ease-out] motion-reduce:animate-none">
            {!hideHeader ? (
              <div
                className={cn(
                  "text-center",
                  isLoadingStep ? "mb-4 sm:mb-5" : "mb-5 sm:mb-6",
                )}
              >
                <h1 className="mx-auto max-w-2xl text-[1.5rem] font-semibold tracking-[-0.045em] text-[#171716] sm:text-[1.85rem]">
                  {title}
                </h1>
                {description ? (
                  <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-[#6c6962]">
                    {description}
                    {businessName && step === "preview" ? (
                      <>
                        {" "}
                        Built for{" "}
                        <span className="font-semibold text-[#392A34]">
                          {businessName}
                        </span>
                        .
                      </>
                    ) : null}
                  </p>
                ) : businessName && step === "preview" ? (
                  <p className="mx-auto mt-2 max-w-lg text-sm text-[#6c6962]">
                    Built for{" "}
                    <span className="font-semibold text-[#392A34]">
                      {businessName}
                    </span>
                    .
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="min-w-0">{children}</div>

            {footer ? (
              <div className="mt-6 text-center text-xs text-[#8a8391]">
                {footer}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <style>{`
        @keyframes onboarding-fade-in {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes onboarding-discovery-in {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes onboarding-shimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
      `}</style>
    </div>
  );
}
