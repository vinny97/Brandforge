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
}) {
  const meta = getOnboardingStepMeta(step);
  const width = widthOverride ?? meta.width;
  const hideHeader = hideHeaderOverride ?? meta.hideHeader ?? false;
  const title = titleOverride ?? meta.title;
  const description = descriptionOverride ?? meta.description;

  return (
    <div className="relative flex min-h-[min(100dvh,920px)] flex-1 flex-col">
      {/* Calm premium atmosphere */}
      <div
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        aria-hidden
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_90%_70%_at_50%_-10%,#fff4ec_0%,#faf9f5_42%,#f4f0ea_100%)]" />
        <div className="absolute -left-24 top-24 h-64 w-64 rounded-full bg-[#ffd8c4]/25 blur-3xl" />
        <div className="absolute -right-20 bottom-32 h-72 w-72 rounded-full bg-[#e8d8f5]/22 blur-3xl" />
      </div>

      <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-5 sm:px-6 sm:pb-14 sm:pt-7">
        <header className="mb-6 flex flex-col items-center gap-5 sm:mb-8">
          <div className="flex w-full max-w-3xl items-center justify-between gap-3">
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
          <div className="w-full max-w-3xl">
            <OnboardingProgress
              phase={meta.phase}
              activeIndex={meta.progressIndex}
            />
          </div>
        </header>

        <div
          className={cn(
            "mx-auto w-full animate-[onboarding-fade-in_280ms_ease-out] motion-reduce:animate-none",
            shellMaxWidthClass(width),
          )}
        >
          {!hideHeader ? (
            <div className="mb-6 text-center sm:mb-8">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#9161b0]">
                {meta.stepLabel}
              </p>
              <h1 className="mx-auto mt-2 max-w-2xl text-[1.65rem] font-semibold tracking-[-0.045em] text-[#171716] sm:text-[2rem]">
                {title}
              </h1>
              {description ? (
                <p className="mx-auto mt-2.5 max-w-xl text-sm leading-6 text-[#6c6962] sm:text-[0.95rem]">
                  {description}
                </p>
              ) : null}
              {businessName && step === "preview" ? (
                <p className="mx-auto mt-2 max-w-xl text-xs font-medium text-[#9161b0]">
                  Built for {businessName}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="min-w-0">{children}</div>

          {footer ? (
            <div className="mt-8 text-center text-xs text-[#8a8391]">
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
      `}</style>
    </div>
  );
}
