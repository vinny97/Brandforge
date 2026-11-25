import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

import { buildReferenceCreativePrompt } from "../lib/creatives/reference-creative-prompt-builder";
import { createRiverflowOpenRouterProvider } from "../lib/ai-image/providers/riverflow-openrouter-provider";
import type { AiImageReferenceAsset } from "../lib/ai-image/contracts";
import type {
  AiImageReferencePreparer,
  PreparedProviderReference,
} from "../lib/ai-image/references/reference-preparer";
import { onboardingTemplateDefinitions } from "../lib/templates/final-approved/organic-social/onboarding-template-definitions";
import { SharpSvgTemplateRendererV2 } from "../lib/templates/sharp-svg-renderer-v2";
import { referenceExperimentFixtures } from "./reference-ai-experiment-fixtures";

const root = process.cwd();
const outputRoot = path.join(root, "test/gallery/reference-ai");
const predisRoot = path.resolve(root, "..", "predis-template-assets");
const runAi = process.argv.includes("--run-ai");
const experimentLimit = Math.min(
  referenceExperimentFixtures.length,
  Math.max(1, Number(process.env.EXPERIMENT_LIMIT ?? referenceExperimentFixtures.length)),
);
const experimentFixtures = referenceExperimentFixtures.slice(0, experimentLimit);
const experimentVariantLimit = Math.min(
  2,
  Math.max(1, Number(process.env.EXPERIMENT_VARIANT_LIMIT ?? 2)),
);
const experimentVariants = (["A", "B"] as const).slice(0, experimentVariantLimit);

class DirectReferencePreparer implements AiImageReferencePreparer {
  constructor(private readonly urls: Map<string, string>) {}
  async prepare(references: readonly AiImageReferenceAsset[]) {
    const providerReferences: PreparedProviderReference[] = references.map(
      (reference) => ({
        ...reference,
        signedUrl: this.urls.get(reference.assetId) ?? "",
      }),
    );
    if (providerReferences.some((reference) => !reference.signedUrl))
      throw new Error("Experiment reference URL is missing.");
    return {
      providerReferences,
      safeMetadata: providerReferences.map(({ signedUrl: _, ...safe }) => safe),
    };
  }
}

function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function wrap(value: string, maximumCharacters: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of value.split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && candidate.length > maximumCharacters) {
      lines.push(line);
      line = word;
    } else line = candidate;
  }
  if (line) lines.push(line);
  return lines.slice(0, 2);
}

function manualQaTemplate() {
  return {
    overallVisualQuality: null,
    organicInstagramSuitability: null,
    brandFit: null,
    contentRelevance: null,
    referenceInspirationQuality: null,
    customerAssetFidelity: null,
    textAccuracy: "DETERMINISTIC_OVERLAY",
    adLike: null,
    sourceBrandingOrTextLeak: "MANUAL_REVIEW_REQUIRED",
    obviousAiDefects: "MANUAL_REVIEW_REQUIRED",
    overallScore: null,
    decision: "PENDING_MANUAL_REVIEW",
  };
}

async function makeCustomerAsset(input: {
  name: string;
  colours: readonly string[];
  output: string;
}) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080"><rect width="1080" height="1080" fill="${input.colours[2]}"/><circle cx="825" cy="260" r="210" fill="${input.colours[1]}" opacity=".38"/><rect x="190" y="240" width="700" height="610" rx="56" fill="${input.colours[0]}"/><rect x="250" y="304" width="580" height="482" rx="36" fill="#ffffff" opacity=".94"/><circle cx="540" cy="500" r="116" fill="${input.colours[1]}"/><path d="M470 500h140M540 430v140" stroke="${input.colours[0]}" stroke-width="24" stroke-linecap="round"/><text x="540" y="702" text-anchor="middle" font-family="Arial" font-size="34" font-weight="700" fill="${input.colours[0]}">${input.name.replace(/[<&>]/g, "")}</text></svg>`;
  await sharp(Buffer.from(svg)).png().toFile(input.output);
}

async function deterministicRender(input: {
  fixture: (typeof referenceExperimentFixtures)[number];
  customerAsset?: Buffer;
  directory: string;
}) {
  const template = onboardingTemplateDefinitions.find(
    (candidate) => candidate.id === input.fixture.fixture.deterministicTemplateId,
  );
  if (!template) throw new Error("Experiment template is missing.");
  const rendered = await new SharpSvgTemplateRendererV2().render({
    template,
    copy: {
      headline: input.fixture.fixture.headline,
      supportingText: input.fixture.fixture.supportingCopy,
      cta: "Learn more",
      factReferences: [],
    },
    format: "INSTAGRAM_PORTRAIT",
    platform: "INSTAGRAM",
    brand: {
      name: input.fixture.fixture.businessName,
      primaryColour: input.fixture.fixture.brandColours[0],
      accentColour: input.fixture.fixture.brandColours[1],
      backgroundColour: input.fixture.fixture.brandColours[2],
      foregroundColour: "#1C1C1C",
    },
    ...(input.customerAsset ? { approvedImages: [input.customerAsset] } : {}),
  });
  const output = path.join(input.directory, "deterministic.png");
  await writeFile(output, rendered.bytes);
  return output;
}

async function overlayApprovedCopy(input: {
  source: Uint8Array;
  output: string;
  headline: string;
  supportingCopy: string;
  colours: readonly string[];
}) {
  const image = sharp(input.source).resize(1080, 1350, { fit: "cover" });
  const safeHeadline = input.headline.replace(/[<&>]/g, "");
  const safeSupporting = input.supportingCopy.replace(/[<&>]/g, "");
  const headlineLines = wrap(safeHeadline, 29)
    .map((line, index) => `<tspan x="70" dy="${index ? 76 : 0}">${line}</tspan>`)
    .join("");
  const supportingLines = wrap(safeSupporting, 58)
    .map((line, index) => `<tspan x="70" dy="${index ? 38 : 0}">${line}</tspan>`)
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350"><defs><linearGradient id="shade" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".78"/><stop offset=".58" stop-color="#000" stop-opacity=".05"/></linearGradient></defs><rect y="730" width="1080" height="620" fill="url(#shade)"/><rect x="70" y="835" width="84" height="10" rx="5" fill="${input.colours[1]}"/><text x="70" y="925" font-family="Arial" font-size="65" font-weight="700" fill="#fff">${headlineLines}</text><text x="70" y="1090" font-family="Arial" font-size="31" fill="#fff">${supportingLines}</text><rect x="70" y="1180" width="260" height="56" rx="28" fill="${input.colours[2]}"/><text x="200" y="1217" text-anchor="middle" font-family="Arial" font-size="25" font-weight="700" fill="${input.colours[0]}">BrandForge preview</text></svg>`;
  await image.composite([{ input: Buffer.from(svg), top: 0, left: 0 }]).png().toFile(input.output);
}

async function main() {
  await mkdir(outputRoot, { recursive: true });
  const urls = new Map(
    experimentFixtures.map((fixture) => [fixture.id, fixture.sourceUrl]),
  );
  const provider = createRiverflowOpenRouterProvider({
    environment: process.env,
    referencePreparer: new DirectReferencePreparer(urls),
  });
  const report: Record<string, unknown>[] = [];
  for (const reference of experimentFixtures) {
    const directory = path.join(outputRoot, reference.id);
    await mkdir(directory, { recursive: true });
    const customerAssetPath = path.join(directory, "customer-asset.png");
    // Every deterministic comparison gets an original, local fixture visual.
    // It is marked as a customer asset only where the scenario says one exists.
    await makeCustomerAsset({
      name: reference.fixture.businessName,
      colours: reference.fixture.brandColours,
      output: customerAssetPath,
    });
    const customerAsset = await readFile(customerAssetPath);
    if (reference.fixture.hasCustomerAsset)
      urls.set(
        `customer:${reference.id}`,
        `data:image/png;base64,${customerAsset.toString("base64")}`,
      );
    const deterministic = await deterministicRender({
      fixture: reference,
      customerAsset,
      directory,
    });
    const prompt = buildReferenceCreativePrompt({
      businessName: reference.fixture.businessName,
      businessDescription: reference.fixture.businessDescription,
      contentPurpose: reference.contentPurpose,
      headline: reference.fixture.headline,
      supportingCopy: reference.fixture.supportingCopy,
      brandColours: reference.fixture.brandColours,
      visualDirection: reference.fixture.visualDirection,
      hasCustomerAsset: reference.fixture.hasCustomerAsset,
      mode: "AI_REFERENCE_VISUAL_ONLY",
    });
    const variants: Record<string, unknown>[] = [];
    for (const variant of experimentVariants) {
      const output = path.join(directory, `ai-reference-${variant}.png`);
      const base = {
        referenceId: reference.id,
        variant,
        model: "sourceful/riverflow-v2.5-fast",
        provider: "openrouter",
        strategy: "AI_REFERENCE_CREATIVE",
        promptHash: hash(`${prompt}:${variant}`),
        status: runAi ? "PENDING" : "NOT_RUN",
        estimatedCostUsd: null,
        latencyMs: null,
        attempts: 0,
        output,
        qa: manualQaTemplate(),
      } as Record<string, unknown>;
      if (runAi) {
        try {
          const started = Date.now();
          const result = await provider.generate({
            model: "sourceful/riverflow-v2.5-fast",
            prompt: `${prompt}\nVariant direction: ${variant === "A" ? "editorial and restrained" : "warmer, more tactile and human"}.`,
            candidateCount: 1,
            // Riverflow Fast supports 3:4 but not Instagram's 4:5. The
            // deterministic overlay stage crops the visual base to 1080x1350.
            aspectRatio: "3:4",
            resolution: "1K",
            outputFormat: "jpeg",
            referenceAssets: [
              { assetId: reference.id, role: "STYLE_AND_COMPOSITION_REFERENCE", order: 0 },
              ...(reference.fixture.hasCustomerAsset
                ? [{ assetId: `customer:${reference.id}`, role: "CUSTOMER_ASSET" as const, order: 1 }]
                : []),
            ],
            idempotencyKey: `reference-ai-experiment:${reference.id}:${variant}`,
            metadata: { promptVersion: "reference-ai-experiment-v1", experiment: true },
          });
          await overlayApprovedCopy({
            source: result.outputs[0]!.bytes,
            output,
            headline: reference.fixture.headline,
            supportingCopy: reference.fixture.supportingCopy,
            colours: reference.fixture.brandColours,
          });
          base.status = "GENERATED";
          base.latencyMs = result.durationMs || Date.now() - started;
          base.attempts = 1;
          base.estimatedCostUsd = result.actualCost?.amount ?? null;
          base.providerRequestId = result.providerRequestId ?? null;
          const metadata = await sharp(output).metadata();
          base.qa = {
            ...manualQaTemplate(),
            decode: Boolean(metadata.width && metadata.height),
            dimensions: `${metadata.width}x${metadata.height}`,
            aspectRatioPass: metadata.width && metadata.height ? Math.abs(metadata.width / metadata.height - 0.8) < 0.02 : false,
          };
        } catch (error) {
          base.status = "FAILED";
          base.error = error instanceof Error ? error.message : String(error);
          base.errorCode =
            error && typeof error === "object" && "code" in error
              ? String(error.code)
              : null;
          base.errorStatus =
            error && typeof error === "object" && "details" in error
              ? (error as { details?: { status?: number } }).details?.status ?? null
              : null;
          base.attempts = 1;
        }
      }
      variants.push(base);
    }
    report.push({
      reference: {
        ...reference,
        enabled: true,
        approvedForExperimentOnly: true,
        sourceUse: "STYLE_AND_COMPOSITION_REFERENCE_ONLY",
      },
      deterministic: { strategy: "DETERMINISTIC", output: deterministic },
      variants,
    });
  }
  const generations = report.flatMap((row) => row.variants as Record<string, unknown>[]);
  await writeFile(
    path.join(outputRoot, "report.json"),
    JSON.stringify(
      {
        experiment: "reference-ai-riverflow-v1",
        generatedAt: new Date().toISOString(),
        productionEnabled: false,
        onboardingEnabled: false,
        referenceCount: experimentFixtures.length,
        requestedAiOutputs: experimentFixtures.length * experimentVariants.length,
        deterministicComparisons: experimentFixtures.length,
        totals: {
          generated: generations.filter((item) => item.status === "GENERATED").length,
          failed: generations.filter((item) => item.status === "FAILED").length,
          pendingManualQa: generations.filter((item) => item.status === "GENERATED").length,
        },
        rows: report,
      },
      null,
      2,
    ),
  );
  const markdown = [
    "# Reference AI experiment",
    "",
    "Experiment-only. `AI_REFERENCE_CREATIVE` is not enabled in onboarding or normal production generation.",
    "",
    "| Reference | Business | Deterministic | AI A | AI B |",
    "| --- | --- | --- | --- | --- |",
    ...report.map((row) => {
      const item = row.reference as (typeof referenceExperimentFixtures)[number];
      const folder = item.id;
      return `| ${item.id} | ${item.fixture.businessName} | [view](${folder}/deterministic.png) | [view](${folder}/ai-reference-A.png) | [view](${folder}/ai-reference-B.png) |`;
    }),
    "",
    "Review `report.json` to score every AI output and decide: PROMISING, NEEDS_PROMPT_WORK, or NOT_WORTH_PRODUCTION.",
  ].join("\n");
  await writeFile(path.join(outputRoot, "summary.md"), markdown);
  console.log(JSON.stringify({ outputRoot, runAi, references: report.length }, null, 2));
}

await main();
