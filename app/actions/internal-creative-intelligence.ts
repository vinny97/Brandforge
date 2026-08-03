"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireInternalAdmin } from "@/lib/brandforge/page-context";
import { queueCreativeJob } from "@/lib/creative-intelligence/service";

function refresh() {
  revalidatePath("/internal/creative-intelligence");
  revalidatePath("/app/inspiration");
}

export async function reviewCreativePattern(
  patternId: string,
  status: "APPROVED" | "REJECTED",
) {
  const id = z.string().uuid().parse(patternId);
  const { database } = await requireInternalAdmin();
  const { error } = await database
    .from("creative_patterns")
    .update({ status })
    .eq("id", id)
    .eq("status", "PROPOSED");
  if (error) throw error;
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
