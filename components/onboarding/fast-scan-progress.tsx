"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  DiscoveryList,
  type DiscoveryItem,
} from "@/components/onboarding/discovery-list";
import { WaitingExperience, type WaitingTip } from "./waiting-experience";

type ScanDiscoveries = {
  business_name?: string | null;
  category?: string | null;
  offerings?: string[];
  audience?: string | null;
  audience_tags?: string[];
  image_count?: number;
  has_brand_style?: boolean;
  pages_processed?: number;
  short_description?: string | null;
};

type Scan = {
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED";
  started_at: string | null;
  completed_at?: string | null;
  canonical_url: string | null;
  pages_processed: number;
  result_summary: Record<string, unknown>;
  failure_code: string | null;
  profile_ready: boolean;
  preview_ready: boolean;
  profile_synthesis_status: string | null;
  profile_synthesis_error?: string | null;
  discoveries?: ScanDiscoveries;
  image_count?: number;
  assets: Array<{
    candidate_url: string;
    preview_url: string | null;
    candidate_type: string;
    confidence: string;
  }>;
};

/** Realistic expectation — fast scan + synthesis often lands here. */
const EXPECTED_SCAN_SECONDS = 90;
const SYNTHESIS_ESCAPE_SECONDS = 75;

const tips: WaitingTip[] = [
  {
    title: "verified",
    body: "✨ We only use public information from your business.",
  },
  {
    title: "photos",
    body: "🖼 We’ll prefer your real photos and products when creating content.",
  },
  {
    title: "control",
    body: "✓ You can review everything before anything is used.",
  },
  {
    title: "consistency",
    body: "📅 A calm weekly rhythm beats last-minute posting.",
  },
];

function scanElapsedSeconds(scan: Scan | null, now: number) {
  if (!scan?.started_at) return 0;
  const startedAt = Date.parse(scan.started_at);
  if (!Number.isFinite(startedAt)) return 0;
  return Math.max(0, Math.floor((now - startedAt) / 1_000));
}

function buildDiscoveries(
  scan: Scan | null,
  scanComplete: boolean,
  complete: boolean,
  synthesisStatus: string | null | undefined,
): DiscoveryItem[] {
  const d = scan?.discoveries;
  const name = d?.business_name?.trim();
  const offerings = (d?.offerings ?? []).filter(Boolean);
  const audience =
    d?.audience?.trim() ||
    d?.audience_tags?.find((tag) => tag.trim())?.trim() ||
    null;
  const images = d?.image_count ?? scan?.image_count ?? scan?.assets?.length ?? 0;
  const hasStyle = Boolean(d?.has_brand_style);
  const pages = d?.pages_processed ?? scan?.pages_processed ?? 0;
  const running = scan?.status === "RUNNING" || scan?.status === "QUEUED";
  const synthActive =
    scanComplete &&
    !complete &&
    synthesisStatus !== "FAILED" &&
    synthesisStatus !== "SUCCEEDED" &&
    synthesisStatus !== "COMPLETED";

  const items: DiscoveryItem[] = [
    {
      id: "business",
      label: "Business identified",
      detail: name || undefined,
      status: name
        ? "done"
        : running || scanComplete
          ? pages > 0 || scan?.status === "RUNNING"
            ? "active"
            : "pending"
          : "pending",
    },
    {
      id: "offerings",
      label: "What you sell",
      // Never fall back to category — that's not what they sell.
      detail: offerings.length
        ? offerings.slice(0, 3).join(", ")
        : name || pages > 0
          ? "Looking for products & services…"
          : undefined,
      status: offerings.length
        ? "done"
        : name || pages > 0
          ? "active"
          : "pending",
    },
    {
      id: "audience",
      label: "Audience identified",
      detail: audience || undefined,
      status: audience
        ? "done"
        : offerings.length || name
          ? "active"
          : "pending",
    },
    {
      id: "style",
      label: "Brand style detected",
      detail: hasStyle ? "Colours and look captured" : undefined,
      status: hasStyle
        ? "done"
        : scanComplete || pages > 0
          ? "active"
          : "pending",
    },
    {
      id: "images",
      label:
        images > 0
          ? `${images} useful image${images === 1 ? "" : "s"} found`
          : "Looking for useful images",
      detail: images > 0 ? "Ready for your photo step" : undefined,
      status: images > 0 ? "done" : scanComplete ? "done" : pages > 0 ? "active" : "pending",
    },
    {
      id: "profile",
      label: complete
        ? "Business profile ready"
        : "Preparing your business profile",
      detail: complete
        ? "We found enough to create useful content"
        : d?.short_description
          ? "Drafting your summary…"
          : synthActive
            ? "Writing your profile…"
            : undefined,
      status: complete ? "done" : scanComplete ? "active" : "pending",
    },
  ];

  // Soft-promote: if scan running with no name yet, first item is active
  if (running && !name) {
    items[0] = { ...items[0], status: "active", detail: "Opening your website…" };
  }
  return items;
}

export function FastScanProgress({
  runId,
  brandId,
  returnTo,
}: {
  runId: string;
  brandId: string;
  returnTo?: string;
}) {
  const [scan, setScan] = useState<Scan | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [pollWarning, setPollWarning] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    let timer: number | undefined;

    const poll = async () => {
      try {
        const response = await fetch(`/api/business-research/status/${runId}`, {
          cache: "no-store",
        });
        if (!active) return;
        if (!response.ok)
          throw new Error("Scan status is temporarily unavailable");

        const next = (await response.json()) as Scan;
        setScan(next);
        setPollWarning(false);

        if (
          next.status === "QUEUED" ||
          next.status === "RUNNING" ||
          (next.status === "COMPLETED" &&
            !next.profile_ready &&
            next.profile_synthesis_status !== "FAILED")
        ) {
          timer = window.setTimeout(poll, 1_500);
        }
      } catch {
        if (!active) return;
        setPollWarning(true);
        timer = window.setTimeout(poll, 3_000);
      }
    };

    void poll();
    return () => {
      active = false;
      if (timer) window.clearTimeout(timer);
    };
  }, [runId]);

  const scanComplete = scan?.status === "COMPLETED";
  const synthesisStatus = scan?.profile_synthesis_status;
  const synthesisFailed =
    synthesisStatus === "FAILED" || Boolean(scan?.profile_synthesis_error);
  const complete = Boolean(scanComplete && scan?.profile_ready);
  const failed = scan?.status === "FAILED" || (scanComplete && synthesisFailed);

  const elapsedSeconds = scanElapsedSeconds(scan, now);

  const synthesisWaitSeconds = (() => {
    if (!scanComplete) return 0;
    const completedAt = scan?.completed_at
      ? Date.parse(scan.completed_at)
      : NaN;
    if (Number.isFinite(completedAt))
      return Math.max(0, Math.floor((now - completedAt) / 1_000));
    return Math.max(0, elapsedSeconds - EXPECTED_SCAN_SECONDS);
  })();

  const synthesisStuck =
    scanComplete &&
    !complete &&
    !failed &&
    synthesisWaitSeconds >= SYNTHESIS_ESCAPE_SECONDS;

  const canContinue = complete || failed || synthesisStuck;
  const softSlow =
    !complete && !failed && elapsedSeconds >= EXPECTED_SCAN_SECONDS;

  const progress = complete
    ? 100
    : failed
      ? 12
      : synthesisStuck
        ? 96
        : Math.min(
            92,
            Math.round(
              scanComplete
                ? 70 +
                    Math.min(
                      25,
                      (synthesisWaitSeconds / SYNTHESIS_ESCAPE_SECONDS) * 25,
                    )
                : (elapsedSeconds / EXPECTED_SCAN_SECONDS) * 70,
            ),
          );

  const reviewUrl = useMemo(() => {
    const params = new URLSearchParams({
      brandId,
      step: "review",
      runId,
    });
    if (returnTo) params.set("returnTo", returnTo);
    return `/app/onboarding?${params.toString()}`;
  }, [brandId, returnTo, runId]);

  const failedReviewUrl = useMemo(() => {
    const params = new URLSearchParams({
      brandId,
      step: "review",
      scan: "failed",
    });
    if (returnTo) params.set("returnTo", returnTo);
    return `/app/onboarding?${params.toString()}`;
  }, [brandId, returnTo]);

  const discoveries = buildDiscoveries(
    scan,
    scanComplete,
    complete || synthesisStuck,
    synthesisStatus,
  );

  const statusTitle = failed
    ? "We couldn’t finish this step"
    : complete
      ? "Business profile ready"
      : synthesisStuck
        ? "Website scan ready"
        : softSlow
          ? "This is taking a little longer than usual"
          : scanComplete
            ? "Preparing your business profile"
            : scan?.status === "QUEUED"
              ? "Starting your scan"
              : "Learning from your website";

  const statusDetail = failed
    ? scan?.failure_code ??
      scan?.profile_synthesis_error ??
      "You can continue and edit details yourself."
    : pollWarning
      ? "Reconnecting automatically…"
      : complete
        ? "We found enough information to create your content."
        : synthesisStuck
          ? "You can review now — profile polish may still finish in the background."
          : softSlow
            ? "We’re still working. Keep this tab open."
            : "You can keep this tab open — we’ll update as we learn more.";

  return (
    <WaitingExperience
      title={
        failed
          ? "We couldn’t finish that scan"
          : complete
            ? "Business profile ready"
            : synthesisStuck
              ? "Your website scan is ready"
              : "Learning your business"
      }
      subtitle={
        failed
          ? "You can continue manually and refine details yourself."
          : complete || synthesisStuck
            ? "We found enough information to create your content."
            : "We’re finding the details needed to create useful content for your brand."
      }
      estimate={
        !complete && !failed && !synthesisStuck
          ? "Usually takes around 1–2 minutes"
          : undefined
      }
      statusTitle={statusTitle}
      statusDetail={statusDetail}
      progress={progress}
      tips={tips}
      done={complete || synthesisStuck}
      failed={failed}
      action={
        canContinue ? (
          <Link
            href={failed && !synthesisStuck ? failedReviewUrl : reviewUrl}
            className="inline-flex h-11 w-full items-center justify-center rounded-full bg-[#171716] px-5 text-sm font-semibold text-white transition hover:bg-black"
          >
            {complete || synthesisStuck
              ? "Review my business →"
              : "Continue with available information →"}
          </Link>
        ) : null
      }
    >
      <DiscoveryList items={discoveries} />
    </WaitingExperience>
  );
}
