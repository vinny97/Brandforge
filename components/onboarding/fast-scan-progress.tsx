"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { WaitingExperience, type WaitingTip } from "./waiting-experience";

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
  assets: Array<{
    candidate_url: string;
    preview_url: string | null;
    candidate_type: string;
    confidence: string;
  }>;
};

const EXPECTED_SCAN_SECONDS = 40;
/** After scan completes, wait this long for synthesis before offering review anyway. */
const SYNTHESIS_ESCAPE_SECONDS = 75;

const stageLabels = [
  "Opening your website",
  "Confirming the business",
  "Finding your logo and colours",
  "Collecting useful images",
  "Finishing your profile",
] as const;

const tips: WaitingTip[] = [
  {
    title: "Got photos on your phone?",
    body: "After this scan you can upload a few real shots so posts show your business, not stock.",
  },
  {
    title: "We only use public information",
    body: "BrandForge reads pages anyone can open — then you confirm what looks right.",
  },
  {
    title: "Consistency beats intensity",
    body: "A calm weekly rhythm outperforms last-minute posting every time.",
  },
  {
    title: "You stay in control",
    body: "Nothing is published until you approve it. Edits always stay available.",
  },
];

function scanElapsedSeconds(scan: Scan | null, now: number) {
  if (!scan?.started_at) return 0;
  const startedAt = Date.parse(scan.started_at);
  if (!Number.isFinite(startedAt)) return 0;
  return Math.max(0, Math.floor((now - startedAt) / 1_000));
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
  const secondsRemaining = Math.max(0, EXPECTED_SCAN_SECONDS - elapsedSeconds);

  // Seconds since scan row completed (for synthesis wait / escape hatch).
  const synthesisWaitSeconds = (() => {
    if (!scanComplete) return 0;
    const completedAt = scan?.completed_at
      ? Date.parse(scan.completed_at)
      : NaN;
    if (Number.isFinite(completedAt))
      return Math.max(0, Math.floor((now - completedAt) / 1_000));
    // Fallback if completed_at missing: treat excess scan time as synthesis wait.
    return Math.max(0, elapsedSeconds - EXPECTED_SCAN_SECONDS);
  })();

  const synthesisStuck =
    scanComplete &&
    !complete &&
    !failed &&
    synthesisWaitSeconds >= SYNTHESIS_ESCAPE_SECONDS;

  const canContinue = complete || failed || synthesisStuck;

  const stageIndex = scanComplete
    ? stageLabels.length - 1
    : Math.min(
        stageLabels.length - 2,
        Math.floor(elapsedSeconds / (EXPECTED_SCAN_SECONDS / 4)),
      );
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
                ? 70 + Math.min(25, (synthesisWaitSeconds / SYNTHESIS_ESCAPE_SECONDS) * 25)
                : (elapsedSeconds / EXPECTED_SCAN_SECONDS) * 70,
            ),
          );

  const reviewUrl = useMemo(() => {
    const params = new URLSearchParams({
      brandId,
      step: scan?.preview_ready ? "preview" : "review",
      runId,
    });
    if (returnTo) params.set("returnTo", returnTo);
    return `/app/onboarding?${params.toString()}`;
  }, [brandId, returnTo, runId, scan?.preview_ready]);

  const failedReviewUrl = useMemo(() => {
    const params = new URLSearchParams({
      brandId,
      step: "review",
      scan: "failed",
    });
    if (returnTo) params.set("returnTo", returnTo);
    return `/app/onboarding?${params.toString()}`;
  }, [brandId, returnTo]);

  const synthesisLabel =
    synthesisStatus === "QUEUED"
      ? "Profile synthesis is queued…"
      : synthesisStatus === "PROCESSING"
        ? "Writing your business profile…"
        : synthesisStatus === "SUCCEEDED" || synthesisStatus === "COMPLETED"
          ? "Profile synthesis finished"
          : synthesisStatus
            ? `Profile step: ${synthesisStatus}`
            : "Waiting for profile synthesis…";

  return (
    <WaitingExperience
      eyebrow="Business scan"
      title={
        failed
          ? "We couldn’t finish that scan"
          : complete
            ? "Amazing!"
            : synthesisStuck
              ? "Your website scan is ready"
              : "Learning your business"
      }
      subtitle={
        failed
          ? "You can continue manually and refine details yourself."
          : complete
            ? "Your profile is ready to review."
            : synthesisStuck
              ? "The website scan finished. Profile polish is still running in the background — you can review now."
              : "We’re reading public pages and preparing only the useful bits for you."
      }
      statusTitle={
        failed
          ? "Scan could not finish"
          : complete
            ? "Profile ready"
            : scanComplete
              ? synthesisLabel
              : stageLabels[stageIndex]
      }
      statusDetail={
        failed
          ? scan?.failure_code ??
            scan?.profile_synthesis_error ??
            "You can continue and edit manually."
          : pollWarning
            ? "Reconnecting automatically…"
            : complete
              ? scan?.canonical_url ?? "Ready for review"
              : synthesisStuck
                ? synthesisStatus === "SUCCEEDED" ||
                  synthesisStatus === "COMPLETED"
                  ? "Scan and profile job finished. Continue to review your brand details."
                  : "Background profile job is still running or waiting for a worker. Safe to continue."
                : scanComplete
                  ? `${synthesisLabel} · ${synthesisWaitSeconds}s since scan completed`
                  : secondsRemaining > 0
                    ? `About ${secondsRemaining}s remaining · keep this tab open`
                    : "Almost ready…"
      }
      progress={progress}
      tips={tips}
      done={complete || synthesisStuck}
      failed={failed}
      action={
        canContinue ? (
          <Link
            href={failed && !synthesisStuck ? failedReviewUrl : reviewUrl}
            className="inline-flex h-11 w-full items-center justify-center rounded-full bg-[#171716] px-5 text-sm font-semibold text-white"
          >
            {complete
              ? scan?.preview_ready
                ? "See your content plan →"
                : "Review your profile →"
              : synthesisStuck
                ? "Continue to review →"
                : "Continue manually →"}
          </Link>
        ) : null
      }
    />
  );
}
