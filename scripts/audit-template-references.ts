import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

type ManifestItem = {
  file: string;
  category: string;
  recognizedText: string;
};

type ReferenceRecord = {
  path: string;
  filename: string;
  width: number | null;
  height: number | null;
  format: string | null;
  dominantColours: string[];
  likelyCategory: string;
  likelyIndustry: string;
  imageSlots: number;
  textHierarchy: string;
  supportsNoImage: boolean;
  complexity: "LOW" | "MEDIUM" | "HIGH";
  duplicateGroup: string | null;
  designFamily: string;
  rebuildDifficulty: "LOW" | "MEDIUM" | "HIGH";
  recommendation: "REBUILD_NOW" | "ART_DIRECTION_ONLY" | "DUPLICATE" | "LOW_QUALITY" | "UNSUPPORTED" | "NEEDS_REVIEW";
  sourceCategory: string;
};

const root = path.resolve("ad-templates-organized");
const outputDirectory = path.resolve("docs/templates/audit");
const imageExtensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);

function hex(channel: number) {
  return Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, "0");
}

function dominantColours(channels: Array<{ mean: number }>) {
  const [red, green, blue] = channels;
  if (!red || !green || !blue) return [];
  return [`#${hex(red.mean)}${hex(green.mean)}${hex(blue.mean)}`];
}

function classifyFamily(category: string, text: string) {
  const value = `${category} ${text}`.toLowerCase();
  if (/before|after/.test(value)) return "Before-and-after proof";
  if (/\b(vs|versus|us them|comparison)\b/.test(value)) return "Comparison columns";
  if (/review|testimonial|star|\"/.test(value)) return "Proof quote";
  if (/benefit|features|why|checklist|\b\d+\b/.test(value)) return "Benefit checklist";
  if (/offer|off|sale|code|free|deal/.test(value)) return "Offer callout";
  if (/new|introducing|launch|back in stock|restock/.test(value)) return "Launch signal";
  if (/season|fall|summer|winter|spring|holiday/.test(value)) return "Seasonal callout";
  if (/food|menu|drink|coffee|tea|meal|restaurant/.test(value)) return "Menu or product feature";
  if (/service|booking|consult|appointment/.test(value)) return "Service CTA";
  return "Product showcase";
}

function industryFor(text: string, category: string) {
  const value = `${category} ${text}`.toLowerCase();
  if (/skin|hair|beauty|brow|collagen/.test(value)) return "Beauty and wellness";
  if (/food|drink|coffee|tea|wine|meal|steak/.test(value)) return "Food and drink";
  if (/golf|belt|apparel|fashion|brow/.test(value)) return "Retail and apparel";
  if (/streamyard|software|dashboard|video quality/.test(value)) return "SaaS";
  if (/cookware|detergent|flask|product/.test(value)) return "Consumer goods";
  return "General small business";
}

function difficultyFor(family: string, width: number | null, height: number | null) {
  if (!width || !height || Math.min(width, height) < 500) return "HIGH" as const;
  if (/Before-and-after|Comparison/.test(family)) return "HIGH" as const;
  if (/Benefit|Offer|Seasonal|Proof/.test(family)) return "MEDIUM" as const;
  return "LOW" as const;
}

function categoryFor(sourceCategory: string, family: string) {
  if (family === "Before-and-after proof") return "BEFORE_AFTER";
  if (family === "Comparison columns") return "FEATURE_SPOTLIGHT";
  if (family === "Proof quote") return "TESTIMONIAL";
  if (family === "Benefit checklist") return "FEATURE_SPOTLIGHT";
  if (family === "Offer callout") return "OFFER";
  if (family === "Launch signal") return "ANNOUNCEMENT";
  if (family === "Seasonal callout") return "SEASONAL";
  if (family === "Menu or product feature") return "MENU_ITEM";
  if (family === "Service CTA") return "CALL_TO_ACTION";
  if (sourceCategory === "education-benefits") return "EDUCATIONAL_TIP";
  return "PRODUCT_SHOWCASE";
}

function recommendationFor(input: { width: number | null; height: number | null; family: string; category: string; duplicate: boolean }) {
  if (input.duplicate) return "DUPLICATE" as const;
  if (!input.width || !input.height || Math.min(input.width, input.height) < 480) return "LOW_QUALITY" as const;
  if (["Before-and-after proof", "Comparison columns"].includes(input.family)) return "NEEDS_REVIEW" as const;
  if (input.category === "general-product") return "ART_DIRECTION_ONLY" as const;
  return "REBUILD_NOW" as const;
}

async function filesIn(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const resolved = path.join(directory, entry.name);
    if (entry.isDirectory()) return filesIn(resolved);
    return imageExtensions.has(path.extname(entry.name).toLowerCase()) ? [resolved] : [];
  }));
  return nested.flat();
}

async function main() {
  const manifest = JSON.parse(await readFile(path.join(root, "manifest.json"), "utf8")) as { items: ManifestItem[] };
  const manifestByFilename = new Map(manifest.items.map((item) => [item.file, item]));
  const files = (await filesIn(root)).sort();
  const hashes = new Map<string, string[]>();
  const raw = await Promise.all(files.map(async (file) => {
    const bytes = await readFile(file);
    const digest = createHash("sha256").update(bytes).digest("hex");
    const metadata = await sharp(bytes).metadata();
    const stats = await sharp(bytes).stats();
    const source = manifestByFilename.get(path.basename(file));
    const text = source?.recognizedText ?? "";
    const sourceCategory = source?.category ?? path.basename(path.dirname(file));
    const family = classifyFamily(sourceCategory, text);
    const record = {
      file,
      digest,
      width: metadata.width ?? null,
      height: metadata.height ?? null,
      format: metadata.format ?? null,
      dominantColours: dominantColours(stats.channels),
      sourceCategory,
      text,
      family,
      complexity: stats.channels.some((channel) => channel.stdev > 72) ? "HIGH" as const : stats.channels.some((channel) => channel.stdev > 42) ? "MEDIUM" as const : "LOW" as const,
    };
    hashes.set(digest, [...(hashes.get(digest) ?? []), file]);
    return record;
  }));

  const records: ReferenceRecord[] = raw.map((item) => {
    const duplicates = hashes.get(item.digest) ?? [];
    const duplicate = duplicates.length > 1;
    const likelyCategory = categoryFor(item.sourceCategory, item.family);
    return {
      path: path.relative(process.cwd(), item.file),
      filename: path.basename(item.file),
      width: item.width,
      height: item.height,
      format: item.format,
      dominantColours: item.dominantColours,
      likelyCategory,
      likelyIndustry: industryFor(item.text, item.sourceCategory),
      imageSlots: item.family === "Before-and-after proof" ? 2 : /Benefit checklist|Comparison columns/.test(item.family) ? 1 : 1,
      textHierarchy: /Proof quote/.test(item.family) ? "quote → proof → CTA" : /Benefit|Comparison/.test(item.family) ? "headline → proof points → CTA" : "headline → supporting text → CTA",
      supportsNoImage: ["Offer callout", "Proof quote"].includes(item.family),
      complexity: item.complexity,
      duplicateGroup: duplicate ? `exact-${item.digest.slice(0, 12)}` : null,
      designFamily: item.family,
      rebuildDifficulty: difficultyFor(item.family, item.width, item.height),
      recommendation: recommendationFor({ width: item.width, height: item.height, family: item.family, category: item.sourceCategory, duplicate }),
      sourceCategory: item.sourceCategory,
    };
  });
  const by = (select: (record: ReferenceRecord) => string) => Object.fromEntries(
    Object.entries(records.reduce<Record<string, number>>((summary, record) => {
      const key = select(record);
      summary[key] = (summary[key] ?? 0) + 1;
      return summary;
    }, {})).sort(([left], [right]) => left.localeCompare(right)),
  );
  const formatBreakdown = Object.fromEntries(Object.entries(records.reduce<Record<string, number>>((summary, record) => {
    const key = `${record.format ?? "unknown"} ${record.width ?? "?"}×${record.height ?? "?"}`;
    summary[key] = (summary[key] ?? 0) + 1;
    return summary;
  }, {})).sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0])));
  const duplicateGroups = [...hashes.entries()].filter(([, entries]) => entries.length > 1).map(([digest, entries]) => ({ id: `exact-${digest.slice(0, 12)}`, files: entries.map((file) => path.relative(process.cwd(), file)) }));
  const report = {
    generatedAt: new Date().toISOString(),
    totalReferences: records.length,
    formatBreakdown,
    categorySummary: by((record) => record.likelyCategory),
    sourceCategorySummary: by((record) => record.sourceCategory),
    familySummary: by((record) => record.designFamily),
    recommendationSummary: by((record) => record.recommendation),
    duplicateGroups,
    records,
  };

  await mkdir(outputDirectory, { recursive: true });
  await writeFile(path.join(outputDirectory, "reference-inventory.json"), `${JSON.stringify(report, null, 2)}\n`);
  const markdown = `# Template reference library audit\n\nGenerated: ${report.generatedAt}\n\n## Library summary\n\n- References scanned: ${records.length}\n- Exact duplicate groups: ${duplicateGroups.length}\n- Source is treated as art direction only; no raster reference is shipped in production.\n\n## Format and dimension breakdown\n\n${Object.entries(formatBreakdown).map(([key, value]) => `- ${key}: ${value}`).join("\n")}\n\n## Categories found\n\n${Object.entries(report.categorySummary).map(([key, value]) => `- ${key}: ${value}`).join("\n")}\n\n## Design families found\n\n${Object.entries(report.familySummary).map(([key, value]) => `- ${key}: ${value}`).join("\n")}\n\n## Recommendation summary\n\n${Object.entries(report.recommendationSummary).map(([key, value]) => `- ${key}: ${value}`).join("\n")}\n\n## Exact duplicate groups\n\n${duplicateGroups.length ? duplicateGroups.map((group) => `- ${group.id}: ${group.files.join(", ")}`).join("\n") : "- None"}\n`;
  await writeFile(path.join(outputDirectory, "reference-audit.md"), markdown);
  console.log(JSON.stringify({ totalReferences: records.length, formatBreakdown, categorySummary: report.categorySummary, familySummary: report.familySummary, recommendationSummary: report.recommendationSummary, duplicateGroups: duplicateGroups.length }, null, 2));
}

await main();
