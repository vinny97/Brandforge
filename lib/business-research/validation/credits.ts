/**
 * Firecrawl credit estimates for validation (not billing truth).
 *
 * Documented baseline (2026 pricing page):
 * - Scrape / Crawl / Map: 1 credit per page
 * - Search: 2 credits per 10 results
 * - Monitor: 1 credit per page per check (not charged in Phase 1 harness)
 *
 * Schema JSON on scrape may cost more in production; we count 1 per scrape call
 * unless Firecrawl returns usage — then prefer measured credits.
 */

export type FirecrawlOperationLog = {
  kind: "scrape" | "map" | "search" | "monitor_check";
  pagesOrResults: number;
  measuredCredits?: number | null;
};

export type CreditEstimate = {
  estimatedCredits: number;
  measuredCredits: number | null;
  breakdown: Array<{ kind: string; units: number; credits: number }>;
  notes: string[];
};

export function estimateFirecrawlCredits(
  operations: FirecrawlOperationLog[],
): CreditEstimate {
  const notes: string[] = [];
  const breakdown: CreditEstimate["breakdown"] = [];
  let estimated = 0;
  let measured = 0;
  let hasMeasured = false;

  for (const op of operations) {
    let credits = 0;
    if (typeof op.measuredCredits === "number" && Number.isFinite(op.measuredCredits)) {
      credits = op.measuredCredits;
      measured += credits;
      hasMeasured = true;
    } else if (op.kind === "search") {
      // 2 credits per 10 results (ceil)
      const units = Math.max(1, op.pagesOrResults);
      credits = Math.ceil(units / 10) * 2;
    } else if (op.kind === "monitor_check") {
      credits = Math.max(0, op.pagesOrResults); // 1 per page per check
    } else {
      // scrape / map: 1 per page
      credits = Math.max(0, op.pagesOrResults);
    }
    estimated += credits;
    breakdown.push({
      kind: op.kind,
      units: op.pagesOrResults,
      credits,
    });
  }

  if (!hasMeasured) {
    notes.push(
      "Credits are estimates (1/page scrape+map; 2/10 search). Prefer Firecrawl usage headers when available.",
    );
  }
  notes.push("Monitor credits not included in Phase 1 onboarding scan totals.");

  return {
    estimatedCredits: estimated,
    measuredCredits: hasMeasured ? measured : null,
    breakdown,
    notes,
  };
}

/** Infer operations from a typical FAST_SCAN result shape. */
export function operationsFromScan(input: {
  pagesProcessed: number;
  mapWasCalled?: boolean;
  mapLinkCount?: number;
}): FirecrawlOperationLog[] {
  const ops: FirecrawlOperationLog[] = [
    {
      kind: "scrape",
      pagesOrResults: Math.max(0, input.pagesProcessed),
    },
  ];
  if (input.mapWasCalled) {
    // Map bills as 1 credit for the map request (page-equivalent).
    ops.push({ kind: "map", pagesOrResults: 1 });
  }
  return ops;
}
