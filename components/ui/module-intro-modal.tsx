"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, HelpCircle, ShieldCheck, X } from "lucide-react";

export type ModuleIntroStep = {
  title: string;
  detail: string;
};

export type ModuleIntroModalProps = {
  moduleKey: string;
  eyebrow: string;
  title: string;
  description: string;
  steps: readonly ModuleIntroStep[];
  highlight?: {
    title: string;
    detail: string;
    tone?: "safety" | "tip";
  };
  ctaLabel?: string;
  triggerLabel?: string;
  triggerClassName?: string;
};

const STORAGE_PREFIX = "brandforge:module-intro:v1:";

export function ModuleIntroModal({
  moduleKey,
  eyebrow,
  title,
  description,
  steps,
  highlight,
  ctaLabel = "Got it, let’s get started",
  triggerLabel = "How it works",
  triggerClassName,
}: ModuleIntroModalProps) {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const seen = window.localStorage.getItem(`${STORAGE_PREFIX}${moduleKey}`);
      if (!seen) {
        setOpen(true);
      }
    } catch {
      // Ignore storage access failures in private browsing.
    }
  }, [moduleKey]);

  const dismiss = () => {
    setOpen(false);
    try {
      window.localStorage.setItem(`${STORAGE_PREFIX}${moduleKey}`, "1");
    } catch {
      // Ignore storage errors.
    }
  };

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        dismiss();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, moduleKey]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          triggerClassName ??
          "inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[rgba(24,24,27,0.12)] bg-white px-3 text-[13px] font-medium text-[#52525B] transition hover:border-[rgba(24,24,27,0.22)] hover:bg-[#FAF9F7] hover:text-[#18181B]"
        }
      >
        <HelpCircle size={15} className="text-[#71717A]" />
        {triggerLabel}
      </button>

      {mounted &&
        open &&
        createPortal(
          <div
            className="fixed inset-0 z-[110] grid place-items-center bg-[#18181B]/50 p-4 backdrop-blur-[2px]"
            onClick={(event) => {
              if (event.target === event.currentTarget) dismiss();
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={`module-intro-title-${moduleKey}`}
              aria-describedby={`module-intro-desc-${moduleKey}`}
              className="flex max-h-[90dvh] w-full max-w-[600px] flex-col overflow-hidden rounded-[20px] border border-[rgba(24,24,27,0.1)] bg-[#FAF9F7] text-[#18181B] shadow-[0_24px_80px_rgba(24,24,27,0.22)]"
            >
              <header className="flex items-start justify-between gap-4 border-b border-[rgba(24,24,27,0.09)] px-6 py-5">
                <div>
                  <p className="text-xs font-medium text-[#71717A]">
                    {eyebrow}
                  </p>
                  <h2
                    id={`module-intro-title-${moduleKey}`}
                    className="mt-1 text-xl font-semibold tracking-[-0.025em] text-[#18181B] sm:text-2xl"
                  >
                    {title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={dismiss}
                  aria-label="Close introduction"
                  className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-[rgba(24,24,27,0.09)] bg-white text-[#52525B] transition hover:border-[rgba(24,24,27,0.2)] hover:text-[#18181B]"
                >
                  <X size={16} />
                </button>
              </header>

              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
                <p
                  id={`module-intro-desc-${moduleKey}`}
                  className="text-[14px] leading-6 text-[#52525B]"
                >
                  {description}
                </p>

                <div className="grid gap-2.5 sm:grid-cols-3">
                  {steps.map((step, index) => (
                    <div
                      key={step.title}
                      className="rounded-[12px] border border-[rgba(24,24,27,0.08)] bg-white p-3.5"
                    >
                      <span className="inline-flex size-6 items-center justify-center rounded-[7px] bg-[#18181B] text-[11px] font-semibold tabular-nums text-white">
                        {index + 1}
                      </span>
                      <p className="mt-2.5 text-[13px] font-semibold text-[#18181B]">
                        {step.title}
                      </p>
                      <p className="mt-1 text-xs leading-5 text-[#71717A]">
                        {step.detail}
                      </p>
                    </div>
                  ))}
                </div>

                {highlight && (
                  <div className="flex items-start gap-3 rounded-[12px] border border-[rgba(24,24,27,0.08)] bg-[#F3F1EC] p-4">
                    <span className="mt-0.5 shrink-0 text-[#EA5837]">
                      {highlight.tone === "tip" ? (
                        <CheckCircle2 size={17} />
                      ) : (
                        <ShieldCheck size={17} />
                      )}
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-[#18181B]">
                        {highlight.title}
                      </p>
                      <p className="mt-0.5 text-xs leading-5 text-[#52525B]">
                        {highlight.detail}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[rgba(24,24,27,0.09)] bg-white px-6 py-4">
                <p className="text-xs text-[#71717A]">
                  You can reopen this anytime via &ldquo;{triggerLabel}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={dismiss}
                  className="inline-flex h-10 items-center justify-center rounded-[10px] bg-[#EA5837] px-5 text-xs font-semibold text-white transition hover:bg-[#D44828] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA5837]"
                >
                  {ctaLabel}
                </button>
              </footer>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
