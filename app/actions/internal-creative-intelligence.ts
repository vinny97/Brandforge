"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireInternalAdmin } from "@/lib/brandforge/page-context";
import { getServerEnvironment } from "@/lib/config/env";
import {
  DEFAULT_APIFY_META_ADS_ACTOR_ID,
  buildApifyActorInput,
} from "@/lib/creative-intelligence/meta-ad-provider";
import { queueCreativeJob } from "@/lib/creative-intelligence/service";
import { isCreativeIntelligenceEnabled } from "@/lib/config/features";

const patternFamilySchema = z.enum([
  "NUMBERED_EDUCATIONAL",
  "PROBLEM_SOLUTION",
  "COMPARISON",
  "FEATURE_BREAKDOWN",
  "TESTIMONIAL_PROOF",
  "OFFER_ANNOUNCEMENT",
]);

function refresh() {
  revalidatePath("/internal/creative-intelligence");
  revalidatePath("/app/inspiration");
}

export async function reviewCreativePattern(
  patternId: string,
  status: "APPROVED" | "REJECTED",
) {
  const id = z.string().uuid().parse(patternId);
  const { user, database } = await requireInternalAdmin();
  const { error } = await database
    .from("creative_patterns")
    .update(
      status === "APPROVED"
        ? {
            status,
            approved_by_user_id: user.id,
            approved_at: new Date().toISOString(),
            archived_at: null,
          }
        : { status },
    )
    .eq("id", id)
    .eq("status", "PROPOSED");
  if (error) throw error;

  // Approved patterns become customer-facing recommendations. Rematch brands
  // that already track competitor sources so Inspiration stays current.
  if (status === "APPROVED") {
    const { data: brands, error: brandError } = await database
      .from("creative_sources")
      .select("brand_id,workspace_id")
      .eq("is_active", true)
      .limit(200);
    if (brandError) throw brandError;
    const seen = new Set<string>();
    await Promise.all(
      (brands ?? []).map(async (row) => {
        if (seen.has(row.brand_id)) return;
        seen.add(row.brand_id);
        await queueCreativeJob({
          workspaceId: row.workspace_id,
          brandId: row.brand_id,
          jobType: "MATCH_PATTERNS_TO_BRAND",
          idempotencyKey: `pattern-match:${row.brand_id}:${id}:${new Date().toISOString().slice(0, 10)}`,
          inputPayload: { brandId: row.brand_id },
        });
      }),
    );
  }
  refresh();
}

export async function updateCreativePattern(formData: FormData) {
  const input = z
    .object({
      patternId: z.string().uuid(),
      family: patternFamilySchema,
      requiredAssets: z.string().max(500).optional(),
    })
    .parse({
      patternId: formData.get("patternId"),
      family: formData.get("family"),
      requiredAssets: formData.get("requiredAssets") || undefined,
    });
  const { database } = await requireInternalAdmin();
  const requiredAssets = input.requiredAssets
    ? input.requiredAssets
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean)
        .slice(0, 12)
    : [];
  const { error } = await database
    .from("creative_patterns")
    .update({ family: input.family, required_assets: requiredAssets })
    .eq("id", input.patternId)
    .in("status", ["PROPOSED", "APPROVED"]);
  if (error) throw error;
  refresh();
}

export async function archiveCreativePattern(patternId: string) {
  const id = z.string().uuid().parse(patternId);
  const { database } = await requireInternalAdmin();
  const { error } = await database
    .from("creative_patterns")
    .update({ status: "ARCHIVED", archived_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
  refresh();
}

export async function mergeCreativePatterns(formData: FormData) {
  const input = z
    .object({
      sourcePatternId: z.string().uuid(),
      targetPatternId: z.string().uuid(),
    })
    .refine((value) => value.sourcePatternId !== value.targetPatternId, {
      message: "Choose a different target pattern.",
    })
    .parse({
      sourcePatternId: formData.get("sourcePatternId"),
      targetPatternId: formData.get("targetPatternId"),
    });
  const { database } = await requireInternalAdmin();
  const { data: patterns, error: fetchError } = await database
    .from("creative_patterns")
    .select("id,source_creative_ids,quality_score,status")
    .in("id", [input.sourcePatternId, input.targetPatternId]);
  if (fetchError) throw fetchError;
  const source = patterns?.find((pattern) => pattern.id === input.sourcePatternId);
  const target = patterns?.find((pattern) => pattern.id === input.targetPatternId);
  if (!source || !target) throw new Error("Both patterns must exist before merging.");
  if (source.status === "ARCHIVED" || target.status === "ARCHIVED")
    throw new Error("Archived patterns cannot be merged.");
  const { error: targetError } = await database
    .from("creative_patterns")
    .update({
      source_creative_ids: [
        ...new Set([
          ...(target.source_creative_ids ?? []),
          ...(source.source_creative_ids ?? []),
        ]),
      ],
      quality_score: Math.max(
        Number(target.quality_score),
        Number(source.quality_score),
      ),
    })
    .eq("id", target.id);
  if (targetError) throw targetError;
  const { error: archiveError } = await database
    .from("creative_patterns")
    .update({
      status: "ARCHIVED",
      archived_at: new Date().toISOString(),
      merged_into_pattern_id: target.id,
    })
    .eq("id", source.id);
  if (archiveError) throw archiveError;
  refresh();
}

export async function queueInternalCreativeSourceRefresh(sourceId: string) {
  const id = z.string().uuid().parse(sourceId);
  const { database } = await requireInternalAdmin();
  const { data: source, error } = await database
    .from("creative_sources")
    .select("id,workspace_id,brand_id,is_active,collection_enabled")
    .eq("id", id)
    .single();
  if (error) throw error;
  if (!source.is_active || !source.collection_enabled)
    throw new Error("Resume this source before queuing a collection.");
  const taskId = await queueCreativeJob({
    workspaceId: source.workspace_id,
    brandId: source.brand_id,
    jobType: "COLLECT_META_ADS",
    idempotencyKey: `internal-meta-collection:${source.id}:${randomUUID()}`,
    inputPayload: { sourceId: source.id, maxAds: 50 },
  });
  const { error: updateError } = await database
    .from("creative_sources")
    .update({
      last_refresh_status: "QUEUED",
      collection_status: "QUEUED",
      collection_task_id: taskId ?? null,
    })
    .eq("id", source.id);
  if (updateError) throw updateError;
  refresh();
}

export async function queueInternalBrandRefresh(brandId: string) {
  const id = z.string().uuid().parse(brandId);
  const { database } = await requireInternalAdmin();
  const { data: sources, error } = await database
    .from("creative_sources")
    .select("id,workspace_id,brand_id")
    .eq("brand_id", id)
    .eq("is_active", true)
    .eq("collection_enabled", true);
  if (error) throw error;
  await Promise.all(
    (sources ?? []).map(async (source) => {
      const taskId = await queueCreativeJob({
        workspaceId: source.workspace_id,
        brandId: source.brand_id,
        jobType: "COLLECT_META_ADS",
        idempotencyKey: `internal-brand-meta-collection:${source.id}:${randomUUID()}`,
        inputPayload: { sourceId: source.id, maxAds: 50 },
      });
      const { error: updateError } = await database
        .from("creative_sources")
        .update({
          last_refresh_status: "QUEUED",
          collection_status: "QUEUED",
          collection_task_id: taskId ?? null,
        })
        .eq("id", source.id);
      if (updateError) throw updateError;
    }),
  );
  refresh();
}

/** Re-queues eligibility + analysis for a discovered creative. */
export async function requeueCreativeAnalysis(creativeId: string) {
  const id = z.string().uuid().parse(creativeId);
  const { database } = await requireInternalAdmin();
  const { data: creative, error } = await database
    .from("discovered_creatives")
    .select("id,workspace_id,brand_id")
    .eq("id", id)
    .single();
  if (error) throw error;
  await queueCreativeJob({
    workspaceId: creative.workspace_id,
    brandId: creative.brand_id,
    jobType: "FILTER_CREATIVE_ELIGIBILITY",
    idempotencyKey: `creative-eligibility-rerun:${creative.id}:${Date.now()}`,
    inputPayload: { creativeId: creative.id },
  });
  await database
    .from("discovered_creatives")
    .update({
      analysis_status: "PENDING",
      analysis_error: null,
      fetch_status: "DISCOVERED",
    })
    .eq("id", creative.id);
  revalidatePath("/internal/creative-intelligence");
  revalidatePath(`/internal/creative-intelligence/${creative.id}`);
}

/**
 * Verifies Creative Intelligence + Apify configuration without scraping a
 * customer page. Useful before enabling the feature for beta workspaces.
 */
export async function smokeTestCreativeIntelligenceCollection() {
  await requireInternalAdmin();
  const env = getServerEnvironment();
  const checks: Array<{ name: string; ok: boolean; detail: string }> = [];
  checks.push({
    name: "Feature flag",
    ok: isCreativeIntelligenceEnabled(),
    detail: isCreativeIntelligenceEnabled()
      ? "FEATURE_CREATIVE_INTELLIGENCE is true"
      : "FEATURE_CREATIVE_INTELLIGENCE is false — collection jobs will skip",
  });
  checks.push({
    name: "Apify token",
    ok: Boolean(env.APIFY_TOKEN),
    detail: env.APIFY_TOKEN
      ? "APIFY_TOKEN is configured"
      : "APIFY_TOKEN is missing",
  });
  const actorId = env.APIFY_META_ADS_ACTOR_ID || DEFAULT_APIFY_META_ADS_ACTOR_ID;
  checks.push({
    name: "Apify actor",
    ok: Boolean(actorId),
    detail: `Using actor ${actorId}`,
  });
  try {
    const sample = buildApifyActorInput({
      pageId: "123456789012345",
      country: "GB",
      maxResults: 3,
    });
    checks.push({
      name: "Actor input builder",
      ok: Array.isArray(sample.urls) && sample.urls.length === 1,
      detail: `Sample page URL ready (${sample.urls[0]?.url?.slice(0, 80)}…)`,
    });
  } catch (error) {
    checks.push({
      name: "Actor input builder",
      ok: false,
      detail: error instanceof Error ? error.message : "Input builder failed",
    });
  }
  if (env.APIFY_TOKEN) {
    try {
      const actor = actorId.replace("/", "~");
      const response = await fetch(
        `https://api.apify.com/v2/acts/${encodeURIComponent(actor)}?token=${encodeURIComponent(env.APIFY_TOKEN)}`,
        { signal: AbortSignal.timeout(15_000) },
      );
      checks.push({
        name: "Apify actor reachable",
        ok: response.ok,
        detail: response.ok
          ? `Actor API responded ${response.status}`
          : `Actor API responded HTTP ${response.status}`,
      });
    } catch (error) {
      checks.push({
        name: "Apify actor reachable",
        ok: false,
        detail:
          error instanceof Error
            ? error.message
            : "Could not reach Apify API",
      });
    }
  }
  return {
    ok: checks.every((check) => check.ok),
    checks,
  };
}

export async function queueInternalWorkspaceRefresh(workspaceId: string) {
  const id = z.string().uuid().parse(workspaceId);
  const { database } = await requireInternalAdmin();
  const { data: sources, error } = await database
    .from("creative_sources")
    .select("id,workspace_id,brand_id")
    .eq("workspace_id", id)
    .eq("is_active", true)
    .eq("collection_enabled", true);
  if (error) throw error;
  await Promise.all(
    (sources ?? []).map(async (source) => {
      const taskId = await queueCreativeJob({
        workspaceId: source.workspace_id,
        brandId: source.brand_id,
        jobType: "COLLECT_META_ADS",
        idempotencyKey: `internal-workspace-meta-collection:${source.id}:${randomUUID()}`,
        inputPayload: { sourceId: source.id, maxAds: 50 },
      });
      const { error: updateError } = await database
        .from("creative_sources")
        .update({
          last_refresh_status: "QUEUED",
          collection_status: "QUEUED",
          collection_task_id: taskId ?? null,
        })
        .eq("id", source.id);
      if (updateError) throw updateError;
    }),
  );
  refresh();
}
