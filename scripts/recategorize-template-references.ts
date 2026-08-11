import { createHash } from "node:crypto";
import { readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";

type ManifestItem = {
  file: string;
  category: string;
  method: string;
  recognizedText: string;
};

const apply = process.argv.includes("--apply");
const root = path.resolve("ad-templates-organized");
const manifestPath = path.join(root, "manifest.json");
const readmePath = path.join(root, "README.md");
const auditPath = path.resolve("docs/templates/audit/reference-recategorization.md");
const imageExtensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const categories = [
  "announcements-seasonal",
  "before-after",
  "comparisons",
  "education-benefits",
  "food-drink",
  "general-product",
  "offers-sales",
  "product-benefits",
  "restocks",
  "service-cta",
  "testimonials-reviews",
];

function familyFor(text: string) {
  const value = text.toLowerCase();
  if (/\bbefore\b.*\bafter\b|\bafter\b.*\bbefore\b/.test(value)) return "before-after";
  if (/\b(vs\.?|versus|us\s+them|comparison)\b/.test(value)) return "comparisons";
  if (/\b(review|testimonial|rated|rating|five.star)\b|["“][^"”]{12,}["”]/.test(value)) return "testimonials-reviews";
  if (/\b(back in stock|restock|restocked|low stock)\b/.test(value)) return "restocks";
  if (/\b(sale|offer|discount|coupon|promo|free shipping|%\s*off|\boff\b)\b/.test(value)) return "offers-sales";
  if (/\b(new|introducing|launch|coming soon|just landed|fall|spring|summer|winter|holiday|christmas|black friday)\b/.test(value)) return "announcements-seasonal";
  if (/\b(food|drink|coffee|tea|wine|restaurant|menu|meal|recipe|cocktail)\b/.test(value)) return "food-drink";
  if (/\b(book now|appointment|consultation|schedule|reserve|service)\b/.test(value)) return "service-cta";
  if (/\b(benefit|benefits|feature|features|checklist|how to|tips|guide|steps|ingredients|clinically|why)\b/.test(value)) return "product-benefits";
  return null;
}

async function digest(file: string) {
  return createHash("sha256").update(await readFile(file)).digest("hex");
}

async function main() {
  const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as { items: ManifestItem[] };
  const files = await Promise.all(manifest.items.map(async (item) => {
    const candidate = path.join(root, item.category, item.file);
    try {
      const info = await stat(candidate);
      return info.isFile() && imageExtensions.has(path.extname(item.file).toLowerCase()) ? [item, candidate] as const : null;
    } catch {
      return null;
    }
  }));
  const digests = new Map<string, ManifestItem[]>();
  for (const entry of files) {
    if (!entry) continue;
    const [item, file] = entry;
    const key = await digest(file);
    digests.set(key, [...(digests.get(key) ?? []), item]);
  }

  const moves = manifest.items.flatMap((item) => {
    if (item.category !== "general-product") return [];
    const destination = familyFor(item.recognizedText);
    const reason = destination ? "OCR family signal" : "";
    return destination ? [{ item, destination, reason }] : [];
  });

  // Duplicate artwork follows an existing non-general placement when that group
  // has exactly one destination. This is intentionally conservative.
  for (const group of digests.values()) {
    const destinations = [...new Set(group.map((item) => item.category).filter((category) => category !== "general-product"))];
    if (destinations.length !== 1) continue;
    for (const item of group.filter((item) => item.category === "general-product")) {
      if (!moves.some((move) => move.item === item)) {
        moves.push({ item, destination: destinations[0], reason: "Exact duplicate of an existing categorized reference" });
      }
    }
  }

  const summary = Object.fromEntries([...new Set(moves.map((move) => move.destination))].sort().map((category) => [category, moves.filter((move) => move.destination === category).length]));
  const report = `# Reference-library recategorization\n\n- Mode: ${apply ? "applied" : "dry run"}\n- References moved from \`general-product\`: ${moves.length}\n- Remaining in \`general-product\`: ${manifest.items.filter((item) => item.category === "general-product").length - moves.length}\n\n## Moves by destination\n\n${Object.entries(summary).map(([category, count]) => `- ${category}: ${count}`).join("\n") || "- None"}\n\n## Move log\n\n${moves.map((move) => `- ${move.item.file}: general-product → ${move.destination} (${move.reason})`).join("\n") || "- None"}\n\nThis pass moves only references with an explicit OCR-family signal or an exact duplicate already placed in another category. Remaining references require visual review and metadata tagging; they are not forced into a folder.\n`;

  if (apply) {
    for (const move of moves) {
      const source = path.join(root, move.item.category, move.item.file);
      const target = path.join(root, move.destination, move.item.file);
      await rename(source, target);
      move.item.category = move.destination;
      move.item.method = "audit-recategorization";
    }
    await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    const categoryCounts = Object.fromEntries(categories.map((category) => [
      category,
      manifest.items.filter((item) => item.category === category).length,
    ]));
    const readme = `# Organized ad templates\n\nThis is a non-destructive categorized view of \`../ad-templates\`. Files are hard-linked where possible, so the originals remain the source of truth.\n\n## Categories\n\n${categories.map((category) => `- ${category}: ${categoryCounts[category]}`).join("\n")}\n\n\`manifest.json\` records every assignment and whether it came from local OCR, the conservative general fallback, or a subsequent audit recategorization.\n`;
    await writeFile(readmePath, readme);
  }
  await writeFile(auditPath, report);
  console.log(JSON.stringify({ apply, moves: moves.length, summary }, null, 2));
}

void main();
