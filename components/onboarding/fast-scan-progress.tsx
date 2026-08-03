"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Globe2,
  Image as ImageIcon,
  LoaderCircle,
  Palette,
  ScanSearch,
} from "lucide-react";
import { Card } from "@/components/ui/card";

type Scan = {
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED";
  started_at: string | null;
  canonical_url: string | null;
  pages_processed: number;
  result_summary: Record<string, unknown>;
  failure_code: string | null;
  profile_ready: boolean;
  preview_ready: boolean;
  profile_synthesis_status: string | null;
  assets: Array<{
    candidate_url: string;
    preview_url: string | null;
    candidate_type: string;
    confidence: string;
  }>;
};

const EXPECTED_SCAN_SECONDS = 40;
const stageStartSeconds = [0, 8, 18, 28] as const;
const stages = [
  ["Opening your website", Globe2],
  ["Confirming the business", ScanSearch],
  ["Finding your logo and colours", Palette],
  ["Collecting useful images", ImageIcon],
] as const;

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
  const complete = Boolean(scanComplete && scan?.profile_ready);
  const failed =
    scan?.status === "FAILED" ||
    (scanComplete && scan?.profile_synthesis_status === "FAILED");
  const elapsedSeconds = scanElapsedSeconds(scan, now);
  const secondsRemaining = Math.max(0, EXPECTED_SCAN_SECONDS - elapsedSeconds);
  const activeStageIndex = scanComplete
    ? stages.length
    : stageStartSeconds.reduce<number>(
        (current, start, index) => (elapsedSeconds >= start ? index : current),
        0,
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
  const logo = scan?.assets.find((asset) => asset.candidate_type === "LOGO");
  const screenshot = scan?.assets.find(
    (asset) => asset.candidate_type === "SCREENSHOT",
  );
  const preview = (asset: Scan["assets"][number] | undefined) =>
    asset?.preview_url ?? null;

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1fr_.9fr]">
      <Card className="p-6 sm:p-8">
        <p className="eyebrow mb-2">Business scan</p>
        <h1
          className="text-3xl font-semibold tracking-[-.05em]"
          aria-live="polite"
        >
          {failed
            ? "We couldn’t finish that scan."
            : complete
              ? "Your business profile is ready to review."
              : scanComplete
                ? "We’re finishing your business profile."
                : "We’re preparing your business profile."}
        </h1>

        {!complete && !failed && (
          <div
            className="mt-4 rounded-xl bg-[#fff3ee] px-4 py-3"
            aria-live="polite"
          >
            <div className="flex items-center gap-2 font-semibold text-[#b53d20]">
              <LoaderCircle className="animate-spin" size={17} />
              {scanComplete
                ? "Finalising your profile…"
                : secondsRemaining > 0
                  ? `About ${secondsRemaining} seconds remaining`
                  : "Almost ready…"}
            </div>
            <p className="mt-1 text-xs leading-5 text-[#755f58]">
              Please keep this tab open while we prepare your results.
            </p>
          </div>
        )}

        <p className="mt-3 text-sm leading-6 text-[#6c6962]">
          {failed
            ? "You can continue manually, then add sources or try again later."
            : "We’re checking your website and preparing only the useful details for you to review."}
        </p>

        {pollWarning && !complete && !failed && (
          <p
            role="status"
            className="mt-3 rounded-lg bg-[#fff8e7] px-3 py-2 text-xs font-medium text-[#8a6417]"
          >
            The connection paused briefly. We’re reconnecting automatically.
          </p>
        )}

        <ol className="mt-7 grid gap-3" aria-live="polite">
          {stages.map(([label, Icon], index) => {
            const done = Boolean(scanComplete || index < activeStageIndex);
            const active = Boolean(
              !failed && !scanComplete && index === activeStageIndex,
            );
            return (
              <li
                key={label}
                className={`flex items-center gap-3 rounded-xl border p-4 transition-colors ${
                  active
                    ? "border-[#ffb39f] bg-[#fff8f5]"
                    : "border-[#e5e1d9] bg-white"
                }`}
              >
                <span
                  className={`grid size-9 place-items-center rounded-full ${
                    done
                      ? "bg-[#eaf7ee] text-[#2f7046]"
                      : active
                        ? "bg-[#ff5c35] text-white"
                        : "bg-[#f3f0e9] text-[#78736b]"
                  }`}
                >
                  {done ? (
                    <Check size={17} />
                  ) : active ? (
                    <LoaderCircle className="animate-spin" size={17} />
                  ) : (
                    <Icon size={17} />
                  )}
                </span>
                <span className="text-sm font-semibold">{label}</span>
                {active && (
                  <span className="ml-auto text-xs font-semibold text-[#b53d20]">
                    Scanning…
                  </span>
                )}
              </li>
            );
          })}
        </ol>

        {(complete || failed) && (
          <div className="sticky bottom-3 mt-7 rounded-2xl bg-white/95 py-2 backdrop-blur">
            <Link
              href={complete ? reviewUrl : failedReviewUrl}
              className="inline-flex rounded-full bg-[#171716] px-5 py-3 font-semibold text-white"
            >
              {complete
                ? scan?.preview_ready
                  ? "See your content plan"
                  : "Review your profile"
                : "Continue manually"}
            </Link>
          </div>
        )}
      </Card>

      <Card className="overflow-hidden p-5">
        <p className="text-xs font-bold uppercase tracking-[.14em] text-[#77736b]">
          Website identity
        </p>
        <p className="mt-2 truncate font-semibold">
          {scan?.canonical_url ?? "Checking your domain…"}
        </p>
        <div className="mt-5 aspect-[4/3] overflow-hidden rounded-xl bg-[#f2efe7]">
          {preview(screenshot) ? (
            <img
              src={preview(screenshot)!}
              alt="Homepage screenshot"
              className="size-full object-cover"
            />
          ) : (
            <div className="grid size-full place-items-center text-sm text-[#77736b]">
              Homepage capture will appear here
            </div>
          )}
        </div>
        {logo && preview(logo) && (
          <div className="mt-4 flex items-center gap-3">
            <img
              src={preview(logo)!}
              alt="Proposed logo"
              className="size-12 rounded-lg object-contain"
            />
            <span className="text-sm font-medium">Logo candidate found</span>
          </div>
        )}
        {scan?.assets.filter(
          (asset) => asset.candidate_type === "IMAGE" && preview(asset),
        ).length ? (
          <div className="mt-5 flex snap-x gap-3 overflow-x-auto pb-2">
            {scan.assets
              .filter(
                (asset) => asset.candidate_type === "IMAGE" && preview(asset),
              )
              .slice(0, 6)
              .map((asset) => (
                <img
                  key={asset.candidate_url}
                  src={preview(asset)!}
                  alt="Website image candidate"
                  className="h-20 w-28 shrink-0 snap-start rounded-lg object-cover"
                />
              ))}
          </div>
        ) : null}
        {complete && (
          <p className="mt-4 text-sm text-[#6c6962]">
            {scan?.pages_processed ?? 0} focused pages scanned.
          </p>
        )}
      </Card>
    </div>
  );
}
