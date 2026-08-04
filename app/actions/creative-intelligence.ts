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
import { extractMetaPageId } from "@/lib/creative-intelligence/meta-page";
import {
  parseCreativePatternPreferences,
  withBlockedPattern,
  withPreferredPattern,
  withoutBlockedPattern,
  withoutPreferredPattern,
} from "@/lib/creative-intelligence/preferences";
import { PATTERN_VARIATION_ANGLES } from "@/lib/creative-intelligence/pattern-templates";
import {
  queueCreativeJob,
  refreshPatternMatchesForBrand,
} from "@/lib/creative-intelligence/service";
import { isCreativeIntelligenceEnabled } from "@/lib/config/features";
import { safeOnboardingReturnPath } from "@/lib/onboarding/state";
import { createQuickCreateProposal } from "@/lib/quick-create/planning-service";
import { confirmQuickCreateProposal } from "@/lib/quick-create/generation-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const optionalUrl = z.preprocess(
  (value) => {
    if (typeof value !== "string") return undefined;
    const trimmed = value.trim();
    return trimmed.length ? trimmed : undefined;
  },
  z.string().url().max(500).optional(),
);

const optionalText = (max: number) =>
  z.preprocess(
    (value) => {
      if (typeof value !== "string") return undefined;
      const trimmed = value.trim();
      return trimmed.length ? trimmed : undefined;
    },
    z.string().max(max).optional(),
  );

const sourceSchema = z.object({
  brandId: z.string().uuid(),
  sourceType: z.enum(["META_COMPETITOR", "META_KEYWORD"]),
  label: z.string().trim().min(2).max(120),
  competitorName: optionalText(120),
  competitorInstagramHandle: optionalText(100),
  competitorPageUrl: optionalUrl,
  metaPageId: optionalText(120),
  keyword: optionalText(160),
  countryCode: z.preprocess(
    (value) => {
      if (typeof value !== "string") return undefined;
      const trimmed = value.trim().toUpperCase();
      return trimmed.length ? trimmed : undefined;
    },
    z
      .string()
      .regex(/^[A-Z]{2}$/)
      .optional(),
  ),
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
  try {
    const input = sourceSchema.parse({
      brandId: formData.get("brandId"),
      sourceType: formData.get("sourceType"),
      label: formData.get("label"),
      competitorName: formData.get("competitorName"),
      competitorInstagramHandle: formData.get("competitorInstagramHandle"),
      competitorPageUrl: formData.get("competitorPageUrl"),
      metaPageId: formData.get("metaPageId"),
      keyword: formData.get("keyword"),
      countryCode: formData.get("countryCode"),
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
    const resolvedMetaPageId = extractMetaPageId({
      pageId: input.metaPageId,
      libraryUrl: input.competitorPageUrl,
      pageUrl: input.competitorPageUrl,
    });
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
        meta_page_id: resolvedMetaPageId ?? input.metaPageId,
        keyword: input.keyword,
        country_code: input.countryCode ?? "GB",
      })
      .select("id")
      .single();
    if (error) throw error;
    try {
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
    } catch (queueError) {
      // Source is saved even if background collection cannot queue yet.
      console.error("Creative source collection could not be queued", {
        sourceId: source.id,
        queueError,
      });
      await database
        .from("creative_sources")
        .update({
          collection_status: "FAILED",
          last_refresh_status: "FAILED",
          last_collection_error:
            queueError instanceof Error
              ? queueError.message.slice(0, 1000)
              : "Collection could not be queued.",
        })
        .eq("id", source.id);
    }
    refresh();
  } catch (error) {
    console.error("addCreativeSource failed", error);
    throw error instanceof Error
      ? error
      : new Error("Could not add that inspiration source.");
  }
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

export async function startPatternGeneration(
  patternId: string,
  mode: "SINGLE" | "THREE_VARIATIONS" = "SINGLE",
) {
  const id = z.string().uuid().parse(patternId);
  const generationMode = z
    .enum(["SINGLE", "THREE_VARIATIONS"])
    .parse(mode);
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

  // Three variations are generated as three independent drafts so the customer
  // can compare real alternatives, not one multi-angle brief.
  if (generationMode === "THREE_VARIATIONS") {
    const projectIds: string[] = [];
    for (const variation of PATTERN_VARIATION_ANGLES) {
      const proposal = await createQuickCreateProposal({
        workspaceId: membership.workspace_id,
        userId: user.id,
        source: "CREATIVE_PATTERN",
        prompt: `Pattern variation: ${variation.label}`,
        platform: "INSTAGRAM",
        format: "AUTO",
        selectedAssetIds: [],
        context: {
          creativePatternId: id,
          patternVariationAngle: variation.angle,
        },
      });
      const generated = await confirmQuickCreateProposal({
        proposalId: proposal.id,
        userId: user.id,
      });
      projectIds.push(generated.projectId);
    }
    revalidatePath("/app");
    revalidatePath("/app/inspiration");
    revalidatePath("/app/library");
    redirect(
      `/app?patternVariations=${projectIds.length}&firstProject=${projectIds[0] ?? ""}`,
    );
  }

  redirect(`/app/create?pattern=${id}`);
}

export async function setCreativePatternBlocked(
  patternId: string,
  blocked: boolean,
) {
  const id = z.string().uuid().parse(patternId);
  const { user, membership, database } = await member();
  await requireWorkspaceAccess(user.id, membership.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const { data: settings, error: settingsError } = await database
    .from("workspace_settings")
    .select("creative_pattern_preferences")
    .eq("workspace_id", membership.workspace_id)
    .maybeSingle();
  if (settingsError) throw settingsError;
  const current = parseCreativePatternPreferences(
    settings?.creative_pattern_preferences,
  );
  const next = blocked
    ? withBlockedPattern(current, id)
    : withoutBlockedPattern(current, id);
  const { error: updateError } = await database
    .from("workspace_settings")
    .update({ creative_pattern_preferences: next })
    .eq("workspace_id", membership.workspace_id);
  if (updateError) throw updateError;

  const { data: brands, error: brandError } = await database
    .from("brands")
    .select("id")
    .eq("workspace_id", membership.workspace_id)
    .limit(20);
  if (brandError) throw brandError;
  await Promise.all(
    (brands ?? []).map((brand) => refreshPatternMatchesForBrand(brand.id)),
  );
  refresh();
}

/** Saves or removes a pattern from Autopilot preference ranking. */
export async function setCreativePatternPreferred(
  patternId: string,
  preferred: boolean,
) {
  const id = z.string().uuid().parse(patternId);
  const { user, membership, database } = await member();
  await requireWorkspaceAccess(user.id, membership.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const { data: settings, error: settingsError } = await database
    .from("workspace_settings")
    .select("creative_pattern_preferences")
    .eq("workspace_id", membership.workspace_id)
    .maybeSingle();
  if (settingsError) throw settingsError;
  const current = parseCreativePatternPreferences(
    settings?.creative_pattern_preferences,
  );
  const next = preferred
    ? withPreferredPattern(current, id)
    : withoutPreferredPattern(current, id);
  const { error: updateError } = await database
    .from("workspace_settings")
    .update({ creative_pattern_preferences: next })
    .eq("workspace_id", membership.workspace_id);
  if (updateError) throw updateError;
  refresh();
}

async function createCompetitorSources(input: {
  workspaceId: string;
  brandId: string;
  competitors: Array<{
    name: string;
    domain?: string;
    instagramHandle?: string;
    metaLibraryUrl?: string;
    metaPageId?: string;
  }>;
  countryCode?: string;
}) {
  const database = createSupabaseAdminClient();
  const created: string[] = [];
  for (const competitor of input.competitors.slice(0, 5)) {
    const name = competitor.name.trim().slice(0, 120);
    if (name.length < 2) continue;
    const handle = competitor.instagramHandle?.replace(/^@/, "").trim();
    const resolvedMetaPageId = extractMetaPageId({
      pageId: competitor.metaPageId,
      libraryUrl: competitor.metaLibraryUrl,
      pageUrl: competitor.metaLibraryUrl,
    });
    const { data: source, error } = await database
      .from("creative_sources")
      .insert({
        workspace_id: input.workspaceId,
        brand_id: input.brandId,
        source_type: "META_COMPETITOR",
        label: name,
        competitor_name: name,
        competitor_instagram_handle: handle || null,
        competitor_page_url: competitor.metaLibraryUrl || null,
        meta_page_id: resolvedMetaPageId ?? competitor.metaPageId ?? null,
        country_code: input.countryCode ?? "GB",
      })
      .select("id")
      .single();
    if (error) throw error;
    created.push(source.id);
    // Collection is deferred: queue without blocking the customer action.
    const collectionTaskId = await queueCreativeJob({
      workspaceId: input.workspaceId,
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
  }
  return created;
}

/**
 * Saves confirmed onboarding competitors, queues background collection, and
 * continues onboarding without waiting for ads.
 */
export async function confirmOnboardingCompetitors(formData: FormData) {
  if (!isCreativeIntelligenceEnabled()) {
    const brandId = String(formData.get("brandId") ?? "");
    const returnTo = safeOnboardingReturnPath(
      String(formData.get("returnTo") ?? "/app"),
    );
    redirect(
      brandId
        ? `/app/subscribe?returnTo=${encodeURIComponent(returnTo)}`
        : "/app",
    );
  }

  const brandId = z.string().uuid().parse(formData.get("brandId"));
  const returnTo = safeOnboardingReturnPath(
    String(formData.get("returnTo") ?? "/app"),
  );
  const countryCode = String(formData.get("countryCode") ?? "GB")
    .trim()
    .toUpperCase()
    .slice(0, 2);
  const selected = formData
    .getAll("selectedCompetitor")
    .map(String)
    .filter(Boolean);
  const customName = String(formData.get("customCompetitorName") ?? "").trim();
  const customDomain = String(formData.get("customCompetitorDomain") ?? "").trim();
  const customHandle = String(
    formData.get("customCompetitorHandle") ?? "",
  ).trim();
  const customLibraryUrl = String(
    formData.get("customMetaLibraryUrl") ?? "",
  ).trim();

  const competitors: Array<{
    name: string;
    domain?: string;
    instagramHandle?: string;
    metaLibraryUrl?: string;
  }> = [];

  for (const raw of selected) {
    try {
      const parsed = JSON.parse(raw) as {
        name?: string;
        domain?: string;
        instagramHandle?: string;
      };
      if (parsed.name?.trim()) {
        competitors.push({
          name: parsed.name.trim(),
          domain: parsed.domain?.trim() || undefined,
          instagramHandle: parsed.instagramHandle?.trim() || undefined,
        });
      }
    } catch {
      // Ignore malformed rows from the form.
    }
  }

  if (customName) {
    competitors.push({
      name: customName,
      domain: customDomain || undefined,
      instagramHandle: customHandle || undefined,
      metaLibraryUrl: customLibraryUrl || undefined,
    });
  }

  const { user, membership, database } = await member();
  const { data: brand, error: brandError } = await database
    .from("brands")
    .select("id,workspace_id")
    .eq("id", brandId)
    .single();
  if (brandError) throw brandError;
  if (brand.workspace_id !== membership.workspace_id)
    throw new Error("That brand is not in this workspace.");
  await requireWorkspaceAccess(user.id, membership.workspace_id, [
    "OWNER",
    "ADMIN",
  ]);

  if (competitors.length) {
    await createCompetitorSources({
      workspaceId: membership.workspace_id,
      brandId,
      competitors,
      countryCode: /^[A-Z]{2}$/.test(countryCode) ? countryCode : "GB",
    });
  }

  revalidatePath("/app/inspiration");
  revalidatePath("/app/onboarding");
  const destination =
    returnTo === "/app" ? "/app?welcome=ready&prepared=1" : returnTo;
  redirect(`/app/subscribe?returnTo=${encodeURIComponent(destination)}`);
}

export async function skipOnboardingCompetitors(formData: FormData) {
  const brandId = String(formData.get("brandId") ?? "");
  const returnTo = safeOnboardingReturnPath(
    String(formData.get("returnTo") ?? "/app"),
  );
  if (brandId) {
    const user = await requireUser();
    const membership = await getCurrentWorkspace(user.id);
    if (membership) {
      await requireWorkspaceAccess(user.id, membership.workspace_id, [
        "OWNER",
        "ADMIN",
        "EDITOR",
      ]);
    }
  }
  const destination =
    returnTo === "/app" ? "/app?welcome=ready&prepared=1" : returnTo;
  redirect(`/app/subscribe?returnTo=${encodeURIComponent(destination)}`);
}
