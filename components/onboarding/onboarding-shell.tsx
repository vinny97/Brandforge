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
  const hideHeader = hideHeaderOverride ?? meta.hideHeader ?? false;
  const title = titleOverride ?? meta.title;
  const description = descriptionOverride ?? meta.description;
  const isLoadingStep =
    compact || meta.loadingStep || step === "scan" || step === "creating";
  // Forms (review/photos) still centre when they fit; long forms scroll.
  const centreContent = isLoadingStep || hideHeader || step === "workspace";

  return (
    <div className="relative flex min-h-0 w-full flex-1 flex-col">
      <link
        rel="preload"
        as="image"
        href="/onboarding/sky-social.webp"
        type="image/webp"
      />

      {/* Progress + optional back — fixed height, stays at top of content area */}
      <div className="mx-auto w-full max-w-3xl shrink-0 px-0 pb-1 pt-0.5">
        <div className="mb-2 flex min-h-[1.25rem] items-center justify-end">
          {backHref ? (
            <Link
              href={backHref}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#74606A] transition hover:text-[#392A34]"
            >
              <ArrowLeft size={13} aria-hidden />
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

      {/* Remaining viewport: centre short steps; allow scroll when needed */}
      <div
        className={cn(
          "mx-auto flex w-full min-h-0 flex-1 flex-col",
          shellMaxWidthClass(width),
          centreContent
            ? "justify-center py-2 sm:py-3"
            : "justify-start overflow-y-auto py-3 sm:py-4",
        )}
      >
        <div className="w-full animate-[onboarding-fade-in_280ms_ease-out] motion-reduce:animate-none">
          {!hideHeader ? (
            <div
              className={cn(
                "text-center",
                isLoadingStep ? "mb-3" : "mb-4 sm:mb-5",
              )}
            >
              <h1 className="mx-auto max-w-2xl text-[1.45rem] font-semibold tracking-[-0.045em] text-[#171716] sm:text-[1.75rem]">
                {title}
              </h1>
              {description ? (
                <p className="mx-auto mt-1.5 max-w-lg text-sm leading-6 text-[#6c6962]">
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
                <p className="mx-auto mt-1.5 max-w-lg text-sm text-[#6c6962]">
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
            <div className="mt-4 text-center text-xs text-[#8a8391]">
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
        @keyframes onboarding-shimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
      `}</style>
    </div>
  );
}
