"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { DiscoveryItem } from "@/components/onboarding/discovery-list";
import { OnboardingDiscoveryStage } from "@/components/onboarding/onboarding-discovery-stage";

type ScanDiscoveries = {
  business_name?: string | null;
  category?: string | null;
  offerings?: string[];
  image_count?: number;
  has_brand_style?: boolean;
  colours?: string[];
  fonts?: string[];
  logo_url?: string | null;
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
  content_ready?: boolean;
  content_readiness_reasons?: string[];
  needs_manual_input?: boolean;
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
/**
 * Beyond this, a completed scan with a queued synthesis means the dispatch was
 * lost (the status route re-dispatches automatically). Show an honest stall
 * state with a support escape hatch instead of polling silently forever.
 */
const SYNTHESIS_STALL_SECONDS = 240;
/** Hold each revealed chapter long enough to register before transitioning to the next. */
const DISCOVERY_REVEAL_DELAY_MS = 2_400;
const DISCOVERY_REVEAL_ORDER = [
  "style",
  "business",
  "offerings",
  "images",
] as const;

function scanElapsedSeconds(scan: Scan | null, now: number) {
  if (!scan?.started_at) return 0;
  const startedAt = Date.parse(scan.started_at);
  if (!Number.isFinite(startedAt)) return 0;
  return Math.max(0, Math.floor((now - startedAt) / 1_000));
}

function buildDiscoveries(
  scan: Scan | null,
  scanComplete: boolean,
): DiscoveryItem[] {
  const d = scan?.discoveries;
  const name = d?.business_name?.trim();
  const offerings = (d?.offerings ?? []).filter(Boolean);
  const images =
    d?.image_count ?? scan?.image_count ?? scan?.assets?.length ?? 0;
  const hasStyle = Boolean(d?.has_brand_style);
  const pages = d?.pages_processed ?? scan?.pages_processed ?? 0;
  const running = scan?.status === "RUNNING" || scan?.status === "QUEUED";

  const hasScannedPages = pages > 0 || scanComplete;

  const items: DiscoveryItem[] = [
    {
      id: "business",
      label: name ? "Business identified" : "Business website reviewed",
      detail: name || (scanComplete ? "Ready for you to confirm" : undefined),
      status:
        (name && hasScannedPages) || scanComplete
          ? "done"
          : running
            ? "active"
            : "pending",
    },
    {
      id: "offerings",
      label: "What you sell",
      // Never fall back to category — that's not what they sell.
      detail: offerings.length
        ? offerings.slice(0, 3).join(", ")
        : scanComplete
          ? "We’ll ask you to confirm this"
          : name || pages > 0
            ? "Looking for products & services…"
            : undefined,
      status: offerings.length
        ? "done"
        : scanComplete
          ? "done"
          : name || pages > 0
            ? "active"
            : "pending",
    },
    {
      id: "style",
      label: hasStyle ? "Brand style detected" : "Brand style checked",
      detail: hasStyle
        ? "Colours and look captured"
        : scanComplete
          ? "We’ll ask you to confirm your style"
          : undefined,
      status:
        (hasStyle && hasScannedPages) || scanComplete
          ? "done"
          : running
            ? "active"
            : "pending",
    },
    {
      id: "images",
      label:
        images > 0
          ? `${images} useful image${images === 1 ? "" : "s"} found`
          : scanComplete
            ? "Useful images checked"
            : "Looking for useful images",
      detail:
        images > 0
          ? "Ready for your photo step"
          : scanComplete
            ? "You can add photos later"
            : undefined,
      status:
        images > 0
          ? "done"
          : scanComplete
            ? "done"
            : pages > 0
              ? "active"
              : "pending",
    },
  ];

  // Soft-promote: if scan running with no name yet, first item is active
  if (running && !name) {
    items[0] = {
      ...items[0],
      status: "active",
      detail: "Opening your website…",
    };
  }
  return items;
}

/**
 * The API may return every discovery in one response. Reveal just one current
 * item at a time so the scan feels deliberate and leaves room for the rest of
 * the onboarding interface to load.
 */
export function paceDiscoveries(
  items: DiscoveryItem[],
  revealedCount: number,
): DiscoveryItem[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const paced: DiscoveryItem[] = [];
  for (const [index, id] of DISCOVERY_REVEAL_ORDER.entries()) {
    const item = byId.get(id);
    if (!item) continue;
    if (index < revealedCount) {
      paced.push({ ...item, status: "done" });
      continue;
    }
    if (index === revealedCount) paced.push({ ...item, status: "active" });
    else paced.push({ ...item, detail: undefined, status: "pending" });
  }
  return paced;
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
  const router = useRouter();
  const [scan, setScan] = useState<Scan | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [pollWarning, setPollWarning] = useState(false);
  const [revealedDiscoveryCount, setRevealedDiscoveryCount] = useState(0);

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
  const complete = Boolean(
    scanComplete && scan?.profile_ready && scan?.content_ready,
  );
  const needsManualInput = Boolean(scan?.needs_manual_input);
  const failed =
    scan?.status === "FAILED" ||
    (scanComplete && synthesisFailed) ||
    needsManualInput;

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

  const synthesisStalled =
    !complete &&
    !failed &&
    scanComplete &&
    synthesisWaitSeconds >= SYNTHESIS_STALL_SECONDS;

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

  const rawDiscoveries = useMemo(
    () => buildDiscoveries(scan, scanComplete),
    [scan, scanComplete],
  );
  const currentDiscovery = rawDiscoveries.find(
    (item) => item.id === DISCOVERY_REVEAL_ORDER[revealedDiscoveryCount],
  );

  useEffect(() => {
    if (
      !currentDiscovery ||
      currentDiscovery.status !== "done" ||
      revealedDiscoveryCount >= DISCOVERY_REVEAL_ORDER.length
    )
      return;
    const timer = window.setTimeout(
      () =>
        setRevealedDiscoveryCount((count) =>
          Math.min(count + 1, DISCOVERY_REVEAL_ORDER.length),
        ),
      DISCOVERY_REVEAL_DELAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [currentDiscovery, revealedDiscoveryCount]);

  const discoveries = useMemo(() => {
    const paced = paceDiscoveries(rawDiscoveries, revealedDiscoveryCount);
    if (!currentDiscovery || currentDiscovery.status !== "done") return paced;
    return paced.map((item) =>
      item.id === currentDiscovery.id
        ? {
            ...item,
            status: "done" as const,
            detail: currentDiscovery.detail ?? item.detail,
          }
        : item,
    );
  }, [rawDiscoveries, revealedDiscoveryCount, currentDiscovery]);

  const screenshotUrl = useMemo(
    () =>
      (scan?.assets ?? []).find(
        (asset) => asset.candidate_type === "SCREENSHOT" && asset.preview_url,
      )?.preview_url ?? null,
    [scan?.assets],
  );

  const logoUrl = useMemo(
    () =>
      scan?.discoveries?.logo_url ??
      (scan?.assets ?? []).find(
        (asset) => asset.candidate_type === "LOGO" && asset.preview_url,
      )?.preview_url ??
      null,
    [scan?.assets, scan?.discoveries?.logo_url],
  );

  const previewImages = useMemo(
    () =>
      (scan?.assets ?? [])
        .filter((asset) => asset.candidate_type !== "SCREENSHOT" && asset.candidate_type !== "LOGO")
        .map((asset) => asset.preview_url)
        .filter((url): url is string => Boolean(url))
        .slice(0, 8),
    [scan?.assets],
  );

  const canonicalUrl = scan?.canonical_url;
  const websiteHost = useMemo(() => {
    if (!canonicalUrl) return null;
    try {
      return new URL(canonicalUrl).hostname.replace(/^www\./, "");
    } catch {
      return null;
    }
  }, [canonicalUrl]);

  const readinessReasons = scan?.content_readiness_reasons ?? [];
  const manualInputDetail = readinessReasons.includes("research_not_multi_page")
    ? "We could only read one part of your website, so please check what we found and add anything that’s missing."
    : readinessReasons.includes("low_extraction_confidence")
      ? "We weren’t quite sure about some of the details we read, so please check and correct anything that looks off."
      : "Your website didn’t give us enough reusable detail to write posts automatically. Check what we found and fill in anything that’s missing.";

  const allChaptersRevealed =
    revealedDiscoveryCount >= DISCOVERY_REVEAL_ORDER.length;

  useEffect(() => {
    if (!complete) return;
    if (!allChaptersRevealed) return;
    const timer = window.setTimeout(() => {
      router.replace(reviewUrl);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [complete, allChaptersRevealed, reviewUrl, router]);

  if (failed || synthesisStalled) {
    return (
      <div className="mx-auto flex min-h-[calc(100dvh-11rem)] w-full max-w-lg flex-col items-center justify-center px-4 text-center animate-[scan-reveal-in_360ms_ease-out]">
        <div className="w-full rounded-2xl border border-[#18181B]/[0.09] bg-white p-7 sm:p-9">
          <p className="text-[12px] font-medium text-[#EA5837]">
            {failed
              ? needsManualInput
                ? "Quick confirmation needed"
                : "Scan interrupted"
              : "Taking a little longer"}
          </p>
          <h1 className="mt-2 font-serif text-[2rem] leading-[1.1] tracking-[-0.02em] text-[#18181B]">
            {failed
              ? needsManualInput
                ? "Let’s confirm your business details"
                : "We couldn’t finish that scan"
              : "Finishing your business profile"}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#52525B]">
            {failed
              ? needsManualInput
                ? manualInputDetail
                : (scan?.failure_code ??
                  scan?.profile_synthesis_error ??
                  "You can continue and edit your details directly.")
              : "We’re finishing the last details in the background."}
          </p>
          <div className="mt-6">
            {failed ? (
              <Link
                href={failedReviewUrl}
                className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#18181B] px-5 text-sm font-semibold text-white transition hover:bg-black"
              >
                Review and confirm details →
              </Link>
            ) : (
              <a
                href="mailto:hello@brand-forge.co.uk?subject=Business%20scan%20stuck"
                className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-[#18181B]/15 bg-[#FAF9F7] px-5 text-sm font-medium text-[#18181B] transition hover:bg-[#F3F1EC]"
              >
                Email us and we’ll finish it for you
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      <span className="sr-only">
        {pollWarning
          ? "Reconnecting automatically"
          : "Analysing your website. Under a minute."}
      </span>
      <OnboardingDiscoveryStage
        items={discoveries}
        websiteHost={websiteHost}
        canonicalUrl={canonicalUrl ?? null}
        screenshotUrl={screenshotUrl}
        logoUrl={logoUrl}
        previewImages={previewImages}
        pagesProcessed={
          scan?.discoveries?.pages_processed ?? scan?.pages_processed ?? 0
        }
        businessName={scan?.discoveries?.business_name}
        shortDescription={scan?.discoveries?.short_description}
        colours={scan?.discoveries?.colours}
        fonts={scan?.discoveries?.fonts}
        offerings={scan?.discoveries?.offerings}
        imageCount={
          scan?.discoveries?.image_count ??
          scan?.image_count ??
          previewImages.length
        }
        pollWarning={pollWarning}
      />
    </div>
  );
}
