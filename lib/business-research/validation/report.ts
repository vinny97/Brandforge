/**
 * Aggregate case results into summary report + markdown.
 */

import type { ValidationCaseResult, ValidationSummaryReport } from "./types";

function avg(nums: number[]) {
  if (!nums.length) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

export function buildSummaryReport(input: {
  cases: ValidationCaseResult[];
  mode: "live" | "dry" | "mixed";
}): ValidationSummaryReport {
  const cases = input.cases;
  const completed = cases.filter((c) => c.finalVerdict !== "ERROR");
  const errors = cases.filter((c) => c.finalVerdict === "ERROR");

  const pass = completed.filter((c) => c.autoScore.autoVerdict === "PASS").length;
  const partial = completed.filter(
    (c) => c.autoScore.autoVerdict === "PARTIAL",
  ).length;
  const fail = completed.filter((c) => c.autoScore.autoVerdict === "FAIL").length;
  const denom = Math.max(completed.length, 1);

  const failureReasons = new Map<string, number>();
  const wrongFields = new Map<string, number>();
  for (const c of completed) {
    for (const r of c.autoScore.autoReasons) {
      failureReasons.set(r, (failureReasons.get(r) ?? 0) + 1);
    }
    if (c.autoScore.sellsMatch === "no")
      wrongFields.set("description", (wrongFields.get("description") ?? 0) + 1);
    if (c.autoScore.offeringsMatch === "no")
      wrongFields.set("offerings", (wrongFields.get("offerings") ?? 0) + 1);
    if (c.autoScore.audienceInvented === "yes")
      wrongFields.set("audience", (wrongFields.get("audience") ?? 0) + 1);
    if (c.autoScore.forbiddenOfferingHits.length)
      wrongFields.set(
        "forbidden_offerings",
        (wrongFields.get("forbidden_offerings") ?? 0) + 1,
      );
  }

  const byCat = new Map<string, { pass: number; total: number }>();
  for (const c of completed) {
    const row = byCat.get(c.category) ?? { pass: 0, total: 0 };
    row.total += 1;
    if (c.autoScore.autoVerdict === "PASS") row.pass += 1;
    byCat.set(c.category, row);
  }

  const homepageInsufficient = completed
    .filter((c) => c.homepageOnly && c.autoScore.autoVerdict !== "PASS")
    .map((c) => c.fixtureId);
  const secondaryFixed = completed
    .filter((c) => c.secondaryPagesHelped === true)
    .map((c) => c.fixtureId);

  const credits = completed.map((c) => c.firecrawlCredits.estimatedCredits);
  const scanLat = completed
    .map((c) => c.scanLatencyMs)
    .filter((n): n is number => typeof n === "number");
  const synLat = completed
    .map((c) => c.synthesisLatencyMs)
    .filter((n): n is number => typeof n === "number");
  const totLat = completed
    .map((c) => c.totalLatencyMs)
    .filter((n): n is number => typeof n === "number");

  return {
    generatedAt: new Date().toISOString(),
    mode: input.mode,
    fixtureCount: cases.length,
    completedCount: completed.length,
    errorCount: errors.length,
    passRate: pass / denom,
    partialRate: partial / denom,
    failRate: fail / denom,
    averageFirecrawlCredits:
      credits.length > 0
        ? credits.reduce((a, b) => a + b, 0) / credits.length
        : 0,
    averageScanLatencyMs: avg(scanLat),
    averageSynthesisLatencyMs: avg(synLat),
    averageTotalLatencyMs: avg(totLat),
    failureReasons: [...failureReasons.entries()]
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count),
    weakCategories: [...byCat.entries()]
      .map(([category, row]) => ({
        category,
        passRate: row.total ? row.pass / row.total : 0,
        cases: row.total,
      }))
      .sort((a, b) => a.passRate - b.passRate),
    mostCommonWrongFields: [...wrongFields.entries()]
      .map(([field, count]) => ({ field, count }))
      .sort((a, b) => b.count - a.count),
    homepageInsufficientCases: homepageInsufficient,
    secondaryPagesFixedCases: secondaryFixed,
    primaryMetricNote:
      "Primary: correctly understands what the company sells and its offerings before preview generation (autoScore + human review fields).",
    flagsEnabled: false,
    cases,
  };
}

export function formatSummaryMarkdown(report: ValidationSummaryReport) {
  const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
  const lines: string[] = [
    `# Firecrawl Intelligence Layer — Phase 1 Validation Report`,
    ``,
    `Generated: ${report.generatedAt}`,
    `Mode: **${report.mode}** (production flags remain **disabled**)`,
    ``,
    `## Primary metric`,
    ``,
    report.primaryMetricNote,
    ``,
    `## Headline results`,
    ``,
    `| Metric | Value |`,
    `|--------|-------|`,
    `| Fixtures | ${report.fixtureCount} |`,
    `| Completed | ${report.completedCount} |`,
    `| Errors | ${report.errorCount} |`,
    `| Auto PASS rate | ${pct(report.passRate)} |`,
    `| Auto PARTIAL rate | ${pct(report.partialRate)} |`,
    `| Auto FAIL rate | ${pct(report.failRate)} |`,
    `| Avg Firecrawl credits / business | ${report.averageFirecrawlCredits.toFixed(2)} |`,
    `| Avg scan latency | ${report.averageScanLatencyMs != null ? `${Math.round(report.averageScanLatencyMs)} ms` : "n/a"} |`,
    `| Avg synthesis latency | ${report.averageSynthesisLatencyMs != null ? `${Math.round(report.averageSynthesisLatencyMs)} ms` : "n/a"} |`,
    `| Avg total latency | ${report.averageTotalLatencyMs != null ? `${Math.round(report.averageTotalLatencyMs)} ms` : "n/a"} |`,
    ``,
    `## Failure reasons`,
    ``,
  ];

  if (!report.failureReasons.length) {
    lines.push(`_None recorded._`, ``);
  } else {
    for (const row of report.failureReasons.slice(0, 15)) {
      lines.push(`- \`${row.reason}\`: ${row.count}`);
    }
    lines.push(``);
  }

  lines.push(`## Weak business types`, ``);
  for (const row of report.weakCategories) {
    lines.push(
      `- **${row.category}**: pass ${pct(row.passRate)} (${row.cases} cases)`,
    );
  }
  lines.push(``);

  lines.push(`## Most common wrong fields`, ``);
  if (!report.mostCommonWrongFields.length) {
    lines.push(`_None recorded._`, ``);
  } else {
    for (const row of report.mostCommonWrongFields) {
      lines.push(`- ${row.field}: ${row.count}`);
    }
    lines.push(``);
  }

  lines.push(
    `## Homepage insufficient`,
    ``,
    report.homepageInsufficientCases.length
      ? report.homepageInsufficientCases.map((id) => `- ${id}`).join("\n")
      : `_None_`,
    ``,
    `## Secondary pages helped`,
    ``,
    report.secondaryPagesFixedCases.length
      ? report.secondaryPagesFixedCases.map((id) => `- ${id}`).join("\n")
      : `_Not measured or none_`,
    ``,
    `## Per-business results`,
    ``,
    `| ID | Business | Auto | Ready | Credits | Description (trunc) |`,
    `|----|----------|------|-------|---------|---------------------|`,
  );

  for (const c of report.cases) {
    const desc = (c.generatedDescription ?? "")
      .replace(/\|/g, "/")
      .slice(0, 80);
    lines.push(
      `| ${c.fixtureId} | ${c.businessName} | ${c.autoScore.autoVerdict} | ${c.previewGenerationAllowed ? "yes" : "no"} | ${c.firecrawlCredits.estimatedCredits} | ${desc || "—"} |`,
    );
  }

  lines.push(
    ``,
    `## Human review template`,
    ``,
    `For each case in the JSON report, fill \`humanReview\`:`,
    ``,
    `- accuratelyExplainsWhatTheySell: yes | partial | no`,
    `- offeringsCorrect: yes | partial | no`,
    `- inventedAudience: yes | no | unclear`,
    `- trustForTwoPreviewPosts: yes | no | borderline`,
    `- reviewerNotes: free text`,
    ``,
    `Do **not** enable production flags from this report alone.`,
    ``,
  );

  return lines.join("\n");
}
