#!/usr/bin/env tsx
/**
 * Phase 1 Firecrawl Intelligence validation harness.
 *
 * Validation only — does NOT enable production flags or write customer data.
 *
 * Usage:
 *   npx tsx scripts/validate-firecrawl-intelligence.ts
 *   npx tsx scripts/validate-firecrawl-intelligence.ts --live
 *   npx tsx scripts/validate-firecrawl-intelligence.ts --live --ids saas-linear,ecom-allbirds
 *   npx tsx scripts/validate-firecrawl-intelligence.ts --live --out out/validation
 *
 * Requires for --live:
 *   FIRECRAWL_API_KEY
 *   Optional: GOOGLE_API_KEY + GOOGLE_CLOUD_PROJECT or OPENROUTER_API_KEY for synthesis
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { runValidationSuite } from "@/lib/business-research/validation";

function parseArgs(argv: string[]) {
  const live = argv.includes("--live");
  const idsEq = argv.find((a) => a.startsWith("--ids="))?.slice("--ids=".length);
  const idsIdx = argv.indexOf("--ids");
  const idsArg =
    idsEq ?? (idsIdx >= 0 ? argv[idsIdx + 1] : undefined);
  const outEq = argv.find((a) => a.startsWith("--out="))?.slice("--out=".length);
  const outIdx = argv.indexOf("--out");
  const outArg =
    outEq ?? (outIdx >= 0 ? argv[outIdx + 1] : undefined) ?? "out/firecrawl-validation";
  const budgetEq = argv
    .find((a) => a.startsWith("--page-budget="))
    ?.slice("--page-budget=".length);
  return {
    live,
    fixtureIds: idsArg
      ? idsArg.split(",").map((s) => s.trim()).filter(Boolean)
      : undefined,
    outDir: outArg,
    pageBudget: budgetEq ? Number(budgetEq) : 5,
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  console.error("Firecrawl Intelligence validation harness");
  console.error(
    args.live
      ? "Mode: LIVE (Firecrawl + synthesis). Production flags remain OFF."
      : "Mode: DRY (no network). Use --live for real Phase 1 quality measurement.",
  );
  if (args.live && !process.env.FIRECRAWL_API_KEY && !process.env.FIRECRAWL_API_KEY_2) {
    console.error("ERROR: FIRECRAWL_API_KEY required for --live");
    process.exit(1);
  }

  const started = Date.now();
  const { summary, markdown } = await runValidationSuite({
    live: args.live,
    fixtureIds: args.fixtureIds,
    pageBudget: args.pageBudget,
  });

  await mkdir(args.outDir, { recursive: true });
  const jsonPath = path.join(args.outDir, "report.json");
  const mdPath = path.join(args.outDir, "report.md");
  await writeFile(jsonPath, JSON.stringify(summary, null, 2), "utf8");
  await writeFile(mdPath, markdown, "utf8");

  console.error(`\nCompleted in ${Date.now() - started}ms`);
  console.error(`Cases: ${summary.completedCount}/${summary.fixtureCount} (errors: ${summary.errorCount})`);
  console.error(
    `Auto PASS ${(summary.passRate * 100).toFixed(1)}% · PARTIAL ${(summary.partialRate * 100).toFixed(1)}% · FAIL ${(summary.failRate * 100).toFixed(1)}%`,
  );
  console.error(
    `Avg Firecrawl credits/business: ${summary.averageFirecrawlCredits.toFixed(2)}`,
  );
  console.error(`Wrote ${jsonPath}`);
  console.error(`Wrote ${mdPath}`);
  console.error(
    "\nHuman review: fill humanReview fields in report.json for each case.",
  );
  console.error("Do not enable production flags based on dry runs alone.");

  // Non-zero exit if live and pass rate is zero (hard fail signal for CI).
  if (args.live && summary.completedCount > 0 && summary.passRate === 0) {
    process.exit(2);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
