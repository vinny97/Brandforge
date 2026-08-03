"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import {
  queueCreativeJob,
  refreshPatternMatchesForBrand,
} from "@/lib/creative-intelligence/service";
import { isCreativeIntelligenceEnabled } from "@/lib/config/features";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const sourceSchema = z.object({
  brandId: z.string().uuid(),
  sourceType: z.enum(["META_COMPETITOR", "META_KEYWORD"]),
  label: z.string().trim().min(2).max(120),
  competitorName: z.string().trim().max(120).optional(),
  competitorInstagramHandle: z.string().trim().max(100).optional(),
  competitorPageUrl: z.string().url().max(500).optional(),
  metaPageId: z.string().trim().max(120).optional(),
  keyword: z.string().trim().max(160).optional(),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/)
    .optional(),
});

async function member() {
  if (!isCreativeIntelligenceEnabled())
    throw new Error("Creative intelligence is not enabled for this workspace.");
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership)
    throw new Error("Set up a workspace before adding inspiration sources.");
  return { user, membership, database: createSupabaseAdminClient() };
}

function refresh() {
  revalidatePath("/app/inspiration");
  revalidatePath("/app/autopilot");
}

export async function addCreativeSource(formData: FormData) {
  const input = sourceSchema.parse({
    brandId: formData.get("brandId"),
    sourceType: formData.get("sourceType"),
    label: formData.get("label"),
    competitorName: formData.get("competitorName") || undefined,
    competitorInstagramHandle:
      formData.get("competitorInstagramHandle") || undefined,
    competitorPageUrl: formData.get("competitorPageUrl") || undefined,
    metaPageId: formData.get("metaPageId") || undefined,
    keyword: formData.get("keyword") || undefined,
    countryCode: formData.get("countryCode") || undefined,
  });
  if (
    input.sourceType === "META_COMPETITOR" &&
    !input.competitorName &&
    !input.competitorInstagramHandle &&
    !input.competitorPageUrl &&
    !input.metaPageId
  )
    throw new Error(
      "Add a competitor name, Instagram handle, or Meta page URL.",
    );
  if (input.sourceType === "META_KEYWORD" && !input.keyword)
    throw new Error("Add a keyword to follow.");
  const { user, membership, database } = await member();
  const { data: brand, error: brandError } = await database
    .from("brands")
    .select("id,workspace_id")
    .eq("id", input.brandId)
    .single();
  if (brandError) throw brandError;
  if (brand.workspace_id !== membership.workspace_id)
    throw new Error("That brand is not in this workspace.");
  await requireWorkspaceAccess(user.id, membership.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const { data: source, error } = await database
    .from("creative_sources")
    .insert({
      workspace_id: membership.workspace_id,
      brand_id: input.brandId,
      source_type: input.sourceType,
      label: input.label,
      competitor_name: input.competitorName,
      competitor_instagram_handle: input.competitorInstagramHandle?.replace(
        /^@/,
        "",
      ),
      competitor_page_url: input.competitorPageUrl,
      meta_page_id: input.metaPageId,
      keyword: input.keyword,
      country_code: input.countryCode ?? "GB",
    })
    .select("id")
    .single();
  if (error) throw error;
  const collectionTaskId = await queueCreativeJob({
    workspaceId: membership.workspace_id,
    brandId: input.brandId,
    jobType: "COLLECT_META_ADS",
    idempotencyKey: `meta-collection:${source.id}:${randomUUID()}`,
    inputPayload: { sourceId: source.id, maxAds: 50 },
  });
  await database
    .from("creative_sources")
    .update({
      last_refresh_status: "QUEUED",
      collection_status: "QUEUED",
      collection_task_id: collectionTaskId ?? null,
    })
    .eq("id", source.id);
  refresh();
}

export async function refreshCreativeSource(sourceId: string) {
  const id = z.string().uuid().parse(sourceId);
  const { user, membership, database } = await member();
  const { data: source, error } = await database
    .from("creative_sources")
    .select("id,brand_id,workspace_id")
    .eq("id", id)
    .single();
  if (error) throw error;
  if (source.workspace_id !== membership.workspace_id)
    throw new Error("That source is not in this workspace.");
  await requireWorkspaceAccess(user.id, membership.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const collectionTaskId = await queueCreativeJob({
    workspaceId: source.workspace_id,
    brandId: source.brand_id,
    jobType: "COLLECT_META_ADS",
    idempotencyKey: `meta-collection:${source.id}:${randomUUID()}`,
    inputPayload: { sourceId: source.id, maxAds: 50 },
  });
  await database
    .from("creative_sources")
    .update({
      last_refresh_status: "QUEUED",
      collection_status: "QUEUED",
      collection_task_id: collectionTaskId ?? null,
    })
    .eq("id", id);
  refresh();
}

export async function setCreativeSourceActive(
  sourceId: string,
  active: boolean,
) {
  const id = z.string().uuid().parse(sourceId);
  const { user, membership, database } = await member();
  const { data: source, error } = await database
    .from("creative_sources")
    .select("workspace_id")
    .eq("id", id)
    .single();
  if (error) throw error;
  if (source.workspace_id !== membership.workspace_id)
    throw new Error("That source is not in this workspace.");
  await requireWorkspaceAccess(user.id, membership.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const { error: updateError } = await database
    .from("creative_sources")
    .update({
      is_active: active,
      collection_enabled: active,
      collection_status: "IDLE",
    })
    .eq("id", id);
  if (updateError) throw updateError;
  refresh();
}

export async function refreshBrandPatternMatches(brandId: string) {
  const id = z.string().uuid().parse(brandId);
  const { user, membership, database } = await member();
  const { data: brand, error } = await database
    .from("brands")
    .select("workspace_id")
    .eq("id", id)
    .single();
  if (error) throw error;
  if (brand.workspace_id !== membership.workspace_id)
    throw new Error("That brand is not in this workspace.");
  await requireWorkspaceAccess(user.id, membership.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  await refreshPatternMatchesForBrand(id);
  refresh();
}

export async function setCreativePatternAutopilot(
  brandId: string,
  enabled: boolean,
) {
  const id = z.string().uuid().parse(brandId);
  const { user, membership, database } = await member();
  const { data: brand, error } = await database
    .from("brands")
    .select("workspace_id")
    .eq("id", id)
    .single();
  if (error) throw error;
  if (brand.workspace_id !== membership.workspace_id)
    throw new Error("That brand is not in this workspace.");
  await requireWorkspaceAccess(user.id, membership.workspace_id, [
    "OWNER",
    "ADMIN",
  ]);
  const { error: updateError } = await database
    .from("workspace_settings")
    .update({ creative_pattern_autopilot_enabled: enabled })
    .eq("workspace_id", membership.workspace_id);
  if (updateError) throw updateError;
  refresh();
}

export async function startPatternGeneration(patternId: string) {
  const id = z.string().uuid().parse(patternId);
  const { user, membership, database } = await member();
  await requireWorkspaceAccess(user.id, membership.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const { data: match, error } = await database
    .from("pattern_matches")
    .select("creative_pattern_id")
    .eq("workspace_id", membership.workspace_id)
    .eq("creative_pattern_id", id)
    .maybeSingle();
  if (error) throw error;
  if (!match)
    throw new Error(
      "Refresh your pattern matches before generating from this pattern.",
    );
  redirect(`/app/create?pattern=${id}`);
}
