"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireInternalAdmin } from "@/lib/brandforge/page-context";
import { queueCreativeJob } from "@/lib/creative-intelligence/service";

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
