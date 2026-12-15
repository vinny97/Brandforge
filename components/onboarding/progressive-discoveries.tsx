"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { retryOnboardingPreview } from "@/app/actions/onboarding-preview";
import {
  DiscoveryList,
  type DiscoveryItem,
} from "@/components/onboarding/discovery-list";
import { WaitingExperience, type WaitingTip } from "./waiting-experience";

type PreviewStatus = {
  ready: boolean;
  freeCount: number;
  readyCount: number;
  failedCount: number;
  pendingCount: number;
  status: string | null;
  recoverable?: boolean;
  paymentEligible?: boolean;
  failureReasons?: string[];
  researchStatus?: string | null;
  researchPagesProcessed?: number;
  needsProfileReview?: boolean;
  quickCheckFields?: string[];
};

const tips: WaitingTip[] = [
  {
    title: "control",
    body: "✓ Nothing is published until you approve it.",
  },
  {
    title: "photos",
    body: "🖼 Real photos beat stock — we use what you confirmed.",
  },
  {
    title: "voice",
    body: "✨ Every post is written to sound like your brand.",
  },
];

const SOFT_TIMEOUT_MS = 90_000;
const HARD_TIMEOUT_MS = 180_000;

/**
 * Final pre-checkout state. The cards stay hidden until both free posts have
 * finished and passed the server-side quality gate.
 */
export function ProgressiveDiscoveries({
  brandId,
  runId,
  continueHref,
  returnTo,
}: {
  brandId: string;
  runId?: string | null;
  continueHref: string;
  returnTo?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [startedAt] = useState(() => Date.now());
  const [elapsedMs, setElapsedMs] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const [previewStatus, setPreviewStatus] = useState<PreviewStatus | null>(
    null,
  );
  const [discoveries, setDiscoveries] = useState<DiscoveryItem[]>([
    {
      id: "brand",
      label: "Using your confirmed brand",
      detail: "Profile and offerings",
      status: "active",
    },
    {
      id: "plan",
      label: "Planning your first posts",
      detail: "Choosing useful angles…",
      status: "pending",
    },
    {
      id: "visuals",
      label: "Selecting your best visuals",
      status: "pending",
    },
    {
      id: "posts",
      label: "Creating your first posts",
      status: "pending",
    },
  ]);

  useEffect(() => {
    const tick = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 1000);
    return () => window.clearInterval(tick);
  }, [startedAt]);

  useEffect(() => {
    let stopped = false;

    const applyProgress = (status: PreviewStatus) => {
      const researchStillRunning =
        status.freeCount === 0 &&
        (status.researchStatus === "QUEUED" ||
          status.researchStatus === "RUNNING");
      setDiscoveries([
        {
          id: "brand",
          label: "Using your confirmed brand",
          detail: "Profile loaded",
          status: "done",
        },
        {
          id: "plan",
          label: researchStillRunning
            ? "Finishing your website research"
            : "Planning your first posts",
          detail:
            status.freeCount > 0
              ? "First-week directions selected"
              : researchStillRunning
                ? status.researchPagesProcessed
                  ? `${status.researchPagesProcessed} useful pages reviewed…`
                  : "Reading your most useful pages…"
                : "Choosing useful angles…",
          status: status.freeCount > 0 ? "done" : "active",
        },
        {
          id: "visuals",
          label: "Selecting your best visuals",
          detail:
            status.readyCount > 0
              ? "Brand style applied"
              : status.freeCount > 0
                ? "Matching photos and brand cues…"
                : undefined,
          status:
            status.readyCount > 0
              ? "done"
              : status.freeCount > 0
                ? "active"
                : "pending",
        },
        {
          id: "posts",
          label:
            status.readyCount > 0
              ? `${status.readyCount} of 2 posts ready`
              : "Creating your first posts",
          detail: status.ready
            ? "Your first posts are ready"
            : status.failedCount >= 1
              ? `${status.failedCount} need another attempt`
              : status.freeCount > 0
                ? "Designing each post…"
                : undefined,
          status: status.ready
            ? "done"
            : status.readyCount > 0 || status.freeCount > 0
              ? "active"
              : "pending",
        },
      ]);
    };

    const pollPreview = async () => {
      try {
        const response = await fetch(
          `/api/onboarding/preview-status?brandId=${encodeURIComponent(brandId)}`,
          { cache: "no-store" },
        );
        if (!response.ok || stopped) return;
        const data = (await response.json()) as PreviewStatus;
        if (stopped) return;
        setPreviewStatus(data);
        applyProgress(data);
        // Checkout is the reveal. Never send the customer there while either
        // creative is still planned, rendering, failed, or missing final copy.
        if (data.ready) {
          router.replace(continueHref);
          return;
        }
        if (data.needsProfileReview) {
          const reason = data.quickCheckFields?.includes("description")
            ? "Add a short description of what your business does (at least 10 characters) so we can create your first posts."
            : "Please confirm your business details so we can create your first posts.";
          const reviewParams = new URLSearchParams({
            brandId,
            step: "review",
            profile: "invalid",
            reason,
          });
          if (returnTo) reviewParams.set("returnTo", returnTo);
          if (runId) reviewParams.set("runId", runId);
          stopped = true;
          router.replace(`/app/onboarding?${reviewParams.toString()}`);
        }
      } catch {
        // ignore poll errors
      }
    };

    void pollPreview();
    const interval = window.setInterval(() => {
      void pollPreview();
    }, 2500);

    return () => {
      stopped = true;
      window.clearInterval(interval);
    };
  }, [brandId, continueHref, returnTo, router, runId]);

  const doneCount = discoveries.filter((item) => item.status === "done").length;
  const active = discoveries.find((item) => item.status === "active");
  const progress = useMemo(() => {
    if (previewStatus?.ready) return 100;
    const base = Math.round((doneCount / discoveries.length) * 100);
    const renderBoost = Math.min(30, (previewStatus?.readyCount ?? 0) * 15);
    return Math.min(96, Math.max(base, 18 + renderBoost));
  }, [doneCount, discoveries.length, previewStatus]);

  const hardTimeout = elapsedMs >= HARD_TIMEOUT_MS;
  const softTimeout = elapsedMs >= SOFT_TIMEOUT_MS;
  const allFailed =
    (previewStatus?.failedCount ?? 0) >= 2 &&
    (previewStatus?.readyCount ?? 0) === 0;
  const someFailed =
    (previewStatus?.failedCount ?? 0) >= 1 &&
    (previewStatus?.readyCount ?? 0) < 2;
  const hungWithNone = softTimeout && (previewStatus?.readyCount ?? 0) === 0;
  const showRecovery = allFailed || someFailed || hungWithNone;
  const ready = Boolean(previewStatus?.ready);
  const takingLongerThanExpected = hardTimeout && !showRecovery && !ready;
  const showSupport = showRecovery && retryCount >= 2;

  const runRecovery = (mode: "failed_only" | "all") => {
    const formData = new FormData();
    formData.set("brandId", brandId);
    formData.set("mode", mode);
    if (returnTo) formData.set("returnTo", returnTo);
    startTransition(async () => {
      setRetryCount((count) => count + 1);
      await retryOnboardingPreview(formData);
    });
  };

  return (
    <WaitingExperience
      title={
        ready
          ? "Your first posts are ready"
          : showRecovery
            ? "We hit a snag creating your posts"
            : "Creating your first posts"
      }
      subtitle={
        ready
          ? "Opening your preview…"
          : showRecovery
            ? "Retry failed posts first. You stay in onboarding — payment unlocks only after two valid posts."
            : takingLongerThanExpected || softTimeout
              ? "This is taking a little longer than usual. We’re still working."
              : "Using your website, brand and content goals."
      }
      estimate={
        !ready && !showRecovery ? "Usually takes 1–2 minutes" : undefined
      }
      statusTitle={active?.label ?? "Working…"}
      statusDetail={active?.detail ?? undefined}
      progress={progress}
      tips={tips}
      done={ready}
      failed={showRecovery && allFailed}
      action={
        <div className="flex w-full flex-col items-center gap-2.5">
          {showRecovery ? (
            <>
              <button
                type="button"
                disabled={pending}
                aria-busy={pending || undefined}
                onClick={() => runRecovery("failed_only")}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#171716] px-5 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-70"
              >
                {pending ? "Retrying failed posts…" : "Retry failed posts"}
              </button>
              <button
                type="button"
                disabled={pending}
                aria-busy={pending || undefined}
                onClick={() => runRecovery("all")}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-[#d9d4df] bg-white px-5 text-sm font-semibold text-[#302b34] disabled:cursor-wait disabled:opacity-70"
              >
                {pending ? "Regenerating preview…" : "Regenerate preview"}
              </button>
            </>
          ) : null}

          {ready ? (
            <Link
              href={continueHref}
              className="inline-flex h-11 w-full items-center justify-center rounded-full bg-[#171716] px-5 text-sm font-semibold text-white"
            >
              See your first posts →
            </Link>
          ) : null}

          {showSupport ? (
            <a
              href="mailto:hello@brand-forge.co.uk?subject=Onboarding%20preview%20stuck"
              className="text-xs font-semibold text-[#6c6962] underline-offset-2 hover:underline"
            >
              Contact support
            </a>
          ) : null}

          <p className="text-center text-[11px] text-[#8a8490]">
            {previewStatus
              ? `${previewStatus.readyCount} of 2 posts ready${
                  previewStatus.failedCount
                    ? ` · ${previewStatus.failedCount} need retry`
                    : ""
                }`
              : "Planning your content…"}
          </p>
        </div>
      }
    >
      <DiscoveryList items={discoveries} />
    </WaitingExperience>
  );
}
