"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { retryOnboardingPreview } from "@/app/actions/onboarding-preview";
import { WaitingExperience, type WaitingTip } from "./waiting-experience";

type Discovery = {
  id: string;
  label: string;
  detail: string;
  done: boolean;
};

type PreviewStatus = {
  ready: boolean;
  freeCount: number;
  readyCount: number;
  failedCount: number;
  pendingCount: number;
  status: string | null;
  recoverable?: boolean;
};

const tips: WaitingTip[] = [
  {
    title: "Consistency beats intensity",
    body: "Brands that post regularly see ~67% more engagement than sporadic posters.",
  },
  {
    title: "Real photos win trust",
    body: "Your products, place and people outperform stock every time. Add them when you can.",
  },
  {
    title: "Approval stays with you",
    body: "We prepare drafts and a week of ideas — nothing goes live until you say so.",
  },
  {
    title: "One brand voice, every channel",
    body: "Instagram, TikTok, LinkedIn and more can all sound like you without rewriting from scratch.",
  },
  {
    title: "Learning compounds",
    body: "The more BrandForge understands your business, the sharper the next week of content gets.",
  },
];

const SOFT_TIMEOUT_MS = 90_000;
const HARD_TIMEOUT_MS = 180_000;

/**
 * Progressive UI while previews generate, with timeout + regenerate recovery.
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
  const [previewStatus, setPreviewStatus] = useState<PreviewStatus | null>(
    null,
  );
  const [discoveries, setDiscoveries] = useState<Discovery[]>([
    {
      id: "pages",
      label: "Learning your brand",
      detail: "Reading your confirmed business profile…",
      done: false,
    },
    {
      id: "plan",
      label: "Planning your first content",
      detail: "Picking promo, education and brand-story angles…",
      done: false,
    },
    {
      id: "assets",
      label: "Selecting your best assets",
      detail: "Matching photos and brand cues…",
      done: false,
    },
    {
      id: "posts",
      label: "Creating your first posts",
      detail: "Rendering three on-brand creatives…",
      done: false,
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
      setDiscoveries((current) =>
        current.map((row) => {
          if (row.id === "pages")
            return {
              ...row,
              done: true,
              detail: "Brand profile loaded.",
            };
          if (row.id === "plan")
            return {
              ...row,
              done: status.freeCount > 0 || status.ready,
              detail:
                status.freeCount > 0
                  ? "First-week directions selected."
                  : "Building your content plan…",
            };
          if (row.id === "assets")
            return {
              ...row,
              done: status.readyCount > 0 || status.ready,
              detail:
                status.readyCount > 0
                  ? "Assets and layouts applied."
                  : "Selecting brand-safe visuals…",
            };
          if (row.id === "posts")
            return {
              ...row,
              done: status.ready,
              detail: status.ready
                ? "Your first posts are ready."
                : status.failedCount >= 2
                  ? "Some renders failed — you can retry."
                  : `Rendered ${status.readyCount} of 3…`,
            };
          return row;
        }),
      );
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
        if (data.ready) {
          router.replace(continueHref);
        }
      } catch {
        // ignore poll errors
      }
    };

    const pollScan = async () => {
      if (!runId) return;
      try {
        const response = await fetch(`/api/business-research/status/${runId}`);
        if (!response.ok || stopped) return;
        const data = (await response.json()) as {
          profile_ready?: boolean;
          selected_page_count?: number;
          offerings_count?: number;
          image_count?: number;
          status?: string;
        };
        if (stopped) return;
        setDiscoveries((current) =>
          current.map((row) => {
            if (row.id === "pages" && (data.selected_page_count ?? 0) > 0)
              return {
                ...row,
                done: true,
                detail: `Found ${data.selected_page_count} useful pages.`,
              };
            if (row.id === "assets" && (data.image_count ?? 0) > 0)
              return {
                ...row,
                done: true,
                detail: `Found ${data.image_count} usable images.`,
              };
            return row;
          }),
        );
      } catch {
        // ignore
      }
    };

    void pollPreview();
    void pollScan();
    const interval = window.setInterval(() => {
      void pollPreview();
      void pollScan();
    }, 3000);

    return () => {
      stopped = true;
      window.clearInterval(interval);
    };
  }, [brandId, continueHref, router, runId]);

  const doneCount = discoveries.filter((item) => item.done).length;
  const active = discoveries.find((item) => !item.done) ?? discoveries.at(-1);
  const progress = useMemo(() => {
    if (previewStatus?.ready) return 100;
    const base = Math.round((doneCount / discoveries.length) * 100);
    const renderBoost = Math.min(
      30,
      (previewStatus?.readyCount ?? 0) * 10,
    );
    return Math.min(96, Math.max(base, 20 + renderBoost));
  }, [doneCount, discoveries.length, previewStatus]);

  const hardTimeout = elapsedMs >= HARD_TIMEOUT_MS;
  const softTimeout = elapsedMs >= SOFT_TIMEOUT_MS;
  const failedOut =
    (previewStatus?.failedCount ?? 0) >= 2 &&
    (previewStatus?.readyCount ?? 0) < 3;
  const showRecovery =
    hardTimeout || failedOut || (softTimeout && (previewStatus?.readyCount ?? 0) === 0);

  const ready = Boolean(previewStatus?.ready);

  return (
    <WaitingExperience
      eyebrow="Creating your posts"
      title={
        ready
          ? "Your first posts are ready"
          : showRecovery
            ? "We hit a snag creating your posts"
            : "BrandForge is creating your first posts"
      }
      subtitle={
        ready
          ? "Opening your preview…"
          : showRecovery
            ? "You can regenerate the free previews. Nothing is stuck permanently."
            : softTimeout
              ? "Still working — high-quality renders can take a couple of minutes."
              : "Learning your brand, planning content, and rendering three on-brand posts."
      }
      statusTitle={active?.label ?? "Working…"}
      statusDetail={active?.detail}
      progress={progress}
      tips={tips}
      done={ready}
      action={
        <div className="flex w-full flex-col items-center gap-3">
          {showRecovery ? (
            <form
              action={(formData) => {
                startTransition(async () => {
                  await retryOnboardingPreview(formData);
                });
              }}
              className="w-full"
            >
              <input type="hidden" name="brandId" value={brandId} />
              {returnTo ? (
                <input type="hidden" name="returnTo" value={returnTo} />
              ) : null}
              <button
                type="submit"
                disabled={pending}
                className="inline-flex h-11 w-full items-center justify-center rounded-full bg-[#171716] px-5 text-sm font-semibold text-white disabled:opacity-60"
              >
                {pending ? "Regenerating…" : "Regenerate my first posts"}
              </button>
            </form>
          ) : null}

          <Link
            href={continueHref}
            className={`inline-flex h-11 w-full items-center justify-center rounded-full px-5 text-sm font-semibold ${
              ready
                ? "bg-[#171716] text-white"
                : "border border-[#d9d4df] bg-white text-[#302b34]"
            }`}
          >
            {ready ? "See your first posts →" : "Check preview status"}
          </Link>

          <p className="text-center text-[11px] text-[#8a8490]">
            {previewStatus
              ? `${previewStatus.readyCount} of 3 posts ready`
              : `${doneCount} of ${discoveries.length} steps`}
            {elapsedMs > 0
              ? ` · ${Math.floor(elapsedMs / 1000)}s`
              : ""}
          </p>
        </div>
      }
    />
  );
}
