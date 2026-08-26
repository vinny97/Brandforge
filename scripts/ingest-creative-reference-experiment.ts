import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

import { referenceExperimentFixtures } from "./reference-ai-experiment-fixtures";

const apply = process.argv.includes("--apply");
const root = process.cwd();
const predisRoot = path.resolve(root, "..", "predis-template-assets");

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required for --apply.`);
  return value;
}

async function records() {
  return Promise.all(
    referenceExperimentFixtures.map(async (reference) => {
      const bytes = await readFile(path.join(predisRoot, reference.localFile));
      const image = await sharp(bytes).metadata();
      return {
        source: "PREDIS_REFERENCE",
        source_url: reference.sourceUrl,
        checksum: createHash("sha256").update(bytes).digest("hex"),
        width: image.width ?? null,
        height: image.height ?? null,
        aspect_ratio:
          image.width && image.height
            ? `${image.width}:${image.height}`
            : null,
        business_types: reference.businessTypes,
        content_purposes: [reference.contentPurpose],
        marketing_goals: [reference.contentPurpose],
        creative_context: reference.creativeContext,
        layout_family: reference.layoutFamily,
        style_tags: reference.styleTags,
        tone_tags: reference.styleTags.slice(0, 2),
        asset_requirements: reference.fixture.hasCustomerAsset
          ? ["CUSTOMER_ASSET_OPTIONAL"]
          : [],
        image_count: 1,
        text_density: "LOW",
        organic_suitability_score: reference.organicSuitability,
        promotional_suitability_score: 0.45,
        paid_ad_suitability_score: 0.2,
        reusability_score: reference.reusability,
        visual_quality_score: reference.visualQuality,
        // These ten, and only these ten, are enabled for this isolated test.
        enabled: true,
        classification: {
          referenceId: reference.id,
          approvedFor: "REFERENCE_AI_EXPERIMENT_ONLY",
          sourceUse: "STYLE_AND_COMPOSITION_REFERENCE_ONLY",
          localSourcePath: path.join(predisRoot, reference.localFile),
          approvedAt: new Date().toISOString(),
          approvedBy: "controlled-experiment",
        },
      };
    }),
  );
}

async function main() {
  const payload = await records();
  if (!apply) {
    console.log(
      JSON.stringify(
        {
          mode: "dry-run",
          count: payload.length,
          note: "All other references remain unclassified and disabled. Run with --apply only after the creative-reference migration has been deployed.",
          references: payload.map((row) => ({
            referenceId: row.classification.referenceId,
            sourceUrl: row.source_url,
            enabled: row.enabled,
            businessTypes: row.business_types,
          })),
        },
        null,
        2,
      ),
    );
    return;
  }
  const database = createClient(
    required("NEXT_PUBLIC_SUPABASE_URL"),
    required("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  const { error } = await database
    .from("creative_references")
    .upsert(payload, { onConflict: "checksum" });
  if (error) throw error;
  const { data, error: verificationError } = await database
    .from("creative_references")
    .select("id, source_url, enabled, classification, layout_family")
    .in("checksum", payload.map((row) => row.checksum));
  if (verificationError) throw verificationError;
  if ((data ?? []).length !== payload.length)
    throw new Error("Reference ingestion verification did not find all ten rows.");
  console.log(JSON.stringify({ mode: "applied", inserted: data?.length ?? 0 }, null, 2));
}

await main();
