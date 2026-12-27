import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { OnboardingProgress } from "@/components/onboarding/onboarding-progress";
import {
  getOnboardingStepMeta,
  shellMaxWidthClass,
  type OnboardingShellWidth,
} from "@/lib/onboarding/shell-config";
import { cn } from "@/lib/utils";

/**
 * Step content chrome. Brand mark + sign-out live in AppShell.
 * Progress is a thin line only; main step content is vertically centred
 * in the remaining viewport so short steps fit without scrolling.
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
  const isScanStep = step === "scan";
  const hideHeader = hideHeaderOverride ?? meta.hideHeader ?? isScanStep;
  const title = titleOverride ?? meta.title;
  const description = descriptionOverride ?? meta.description;
  const isLoadingStep =
    compact || meta.loadingStep || isScanStep || step === "creating";
  // Short steps centre vertically when they fit, and still scroll cleanly when taller than the viewport.
  const centreContent =
    (isLoadingStep || hideHeader || step === "workspace") && step !== "preview";

  return (
    <div className="relative flex min-h-0 w-full flex-1 flex-col">
      {isScanStep ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 bg-[#FAF9F7]"
        />
      ) : (
        <link
          rel="preload"
          as="image"
          href="/onboarding/sky-social.webp"
          type="image/webp"
        />
      )}

      {/* Progress + optional back — hidden completely on full-screen scan reveal */}
      {!isScanStep && (
        <div className="mx-auto w-full max-w-3xl shrink-0 px-0 pb-1.5 pt-0.5">
          <div className="mb-1.5 flex min-h-[1.75rem] items-center justify-end sm:mb-2 sm:min-h-[1.25rem]">
            {backHref ? (
              <Link
                href={backHref}
                className="-mr-2 inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-[#71717A] transition hover:text-[#18181B] sm:mr-0 sm:min-h-0 sm:px-0"
              >
                <ArrowLeft size={14} aria-hidden />
                {backLabel}
              </Link>
            ) : (
              <span className="sr-only">Onboarding</span>
            )}
          </div>
          <OnboardingProgress
            phase={meta.phase}
            activeIndex={meta.progressIndex}
            compact
          />
        </div>
      )}

      {/* Remaining viewport: centre short steps via my-auto without clipping overflow; always allow scroll */}
      <div
        className={cn(
          "relative z-10 mx-auto flex w-full min-h-0 flex-1 flex-col overscroll-y-contain sm:overflow-y-auto",
          isScanStep ? "max-w-4xl" : shellMaxWidthClass(width),
          isLoadingStep
            ? "justify-center py-3 sm:py-3"
            : "justify-start py-3 sm:py-4",
        )}
      >
        <div
          className={cn(
            "w-full animate-[onboarding-fade-in_280ms_ease-out] motion-reduce:animate-none",
            centreContent && !isLoadingStep && "sm:my-auto",
          )}
        >
          {!hideHeader ? (
            <div
              className={cn(
                "text-center",
                isLoadingStep ? "mb-3" : "mb-4 sm:mb-5",
              )}
            >
              <h1 className="mx-auto max-w-2xl text-[1.4rem] font-semibold leading-tight tracking-[-0.03em] text-[#18181B] sm:text-[1.8rem]">
                {title}
              </h1>
              {description ? (
                <p className="mx-auto mt-1.5 max-w-lg text-sm leading-6 text-[#52525B]">
                  {description}
                  {businessName && step === "preview" ? (
                    <>
                      {" "}
                      Built for{" "}
                      <span className="font-semibold text-[#18181B]">
                        {businessName}
                      </span>
                      .
                    </>
                  ) : null}
                </p>
              ) : businessName && step === "preview" ? (
                <p className="mx-auto mt-1.5 max-w-lg text-sm text-[#52525B]">
                  Built for{" "}
                  <span className="font-semibold text-[#18181B]">
                    {businessName}
                  </span>
                  .
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="min-w-0">{children}</div>

          {footer ? (
            <div className="mt-4 text-center text-xs text-[#71717A]">
              {footer}
            </div>
          ) : null}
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
        @keyframes onboarding-scan-step-in {
          from { opacity: 0; transform: translateY(10px) scale(0.99); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes onboarding-scan-step-out {
          from { opacity: 1; transform: translateY(0) scale(1); }
          to { opacity: 0; transform: translateY(-6px) scale(0.99); }
        }
        @keyframes onboarding-tip-in {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes onboarding-scan-sweep {
          0% { transform: translateY(-130%); }
          100% { transform: translateY(480%); }
        }
        @keyframes onboarding-scan-pop {
          0% { opacity: 0; transform: translateY(6px) scale(0.94); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes onboarding-shimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
        @keyframes onboarding-progress-fill {
          from { transform: scaleX(0); }
          to { transform: scaleX(1); }
        }
      `}</style>
    </div>
  );
}
