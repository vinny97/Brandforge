"use server";

import { shortlist } from "@/lib/marketing-workflows/core";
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
import {
  isConversionOnboardingV1Enabled,
  isCreativeIntelligenceEnabled,
} from "@/lib/config/features";
import { safeOnboardingReturnPath } from "@/lib/onboarding/state";
import { createQuickCreateProposal } from "@/lib/quick-create/planning-service";
import { confirmQuickCreateProposal } from "@/lib/quick-create/generation-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const optionalUrl = z.preprocess((value) => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : undefined;
}, z.string().url().max(500).optional());

const optionalText = (max: number) =>
  z.preprocess((value) => {
    if (typeof value !== "string") return undefined;
    const trimmed = value.trim();
    return trimmed.length ? trimmed : undefined;
  }, z.string().max(max).optional());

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

export type CreativeIntelligenceActionResult = {
  success?: string;
  error?: string;
};

function actionFailure(
  error: unknown,
  fallback: string,
): CreativeIntelligenceActionResult {
  console.error(fallback, error);
  if (error instanceof z.ZodError) {
    return { error: error.issues[0]?.message ?? fallback };
  }
  if (error instanceof Error && error.message && error.message.length < 180) {
    return { error: error.message };
  }
  return { error: fallback };
}

export async function addCreativeSource(
  formData: FormData,
): Promise<CreativeIntelligenceActionResult> {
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
        "Add a competitor name, Facebook/Meta page URL, or Meta Ad Library page URL.",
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
    // Competitors need an exact page ID for monitoring. Name-only is saved but
    // not scraped via broad keyword search.
    const competitorReady =
      input.sourceType !== "META_COMPETITOR" || Boolean(resolvedMetaPageId);
    if (
      input.sourceType === "META_COMPETITOR" &&
      input.competitorPageUrl &&
      !resolvedMetaPageId
    ) {
      throw new Error(
        "That Meta URL is not a page-specific Ad Library link. Open the competitor’s Ads Library page (view all page ads) and paste that URL, or enter the numeric page ID.",
      );
    }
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
        meta_page_id: resolvedMetaPageId ?? null,
        keyword: input.keyword,
        country_code: input.countryCode ?? "GB",
        exact_page_resolved: Boolean(resolvedMetaPageId),
        page_resolution_method: resolvedMetaPageId ? "CUSTOMER_PROVIDED" : null,
        page_resolved_at: resolvedMetaPageId ? new Date().toISOString() : null,
        collection_enabled: competitorReady,
      })
      .select("id")
      .single();
    if (error) throw error;
    let collectionQueued = false;
    if (!competitorReady) {
      refresh();
      return {
        success:
          "Competitor saved. Add their Meta Ad Library page URL so we can monitor exact ads (not a broad keyword search).",
      };
    }
    try {
      const collectionTaskId = await queueCreativeJob({
        workspaceId: membership.workspace_id,
        brandId: input.brandId,
        jobType: "COLLECT_META_ADS",
        idempotencyKey: `meta-collection:${source.id}:${randomUUID()}`,
        inputPayload: { sourceId: source.id, maxAds: 30 },
      });
      await database
        .from("creative_sources")
        .update({
          last_refresh_status: "QUEUED",
          collection_status: "QUEUED",
          collection_task_id: collectionTaskId ?? null,
        })
        .eq("id", source.id);
      collectionQueued = true;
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
    return {
      success: collectionQueued
        ? "Inspiration source added — exact-page collection queued."
        : "Source saved, but collection could not be queued. Try Refresh.",
    };
  } catch (error) {
    return actionFailure(error, "Could not add that inspiration source.");
  }
}

export async function refreshCreativeSource(
  sourceId: string,
  _formData?: FormData,
): Promise<CreativeIntelligenceActionResult> {
  try {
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
    return { success: "Refresh queued — we'll pull the latest ads shortly." };
  } catch (error) {
    return actionFailure(error, "Could not queue a refresh for that source.");
  }
}

export async function setCreativeSourceActive(
  sourceId: string,
  active: boolean,
  _formData?: FormData,
): Promise<CreativeIntelligenceActionResult> {
  try {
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
    return {
      success: active
        ? "Source resumed."
        : "Source paused — weekly refresh is off for this source.",
    };
  } catch (error) {
    return actionFailure(error, "Could not update that source.");
  }
}

export async function refreshBrandPatternMatches(
  brandId: string,
  _formData?: FormData,
): Promise<CreativeIntelligenceActionResult> {
  try {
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
    return { success: "Pattern matches refreshed." };
  } catch (error) {
    return actionFailure(error, "Could not refresh pattern matches.");
  }
}

export async function setCreativePatternAutopilot(
  brandId: string,
  enabled: boolean,
  _formData?: FormData,
): Promise<CreativeIntelligenceActionResult> {
  try {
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
    return {
      success: enabled
        ? "Pattern Autopilot enabled."
        : "Pattern Autopilot turned off.",
    };
  } catch (error) {
    return actionFailure(error, "Could not update Pattern Autopilot.");
  }
}

export async function startPatternGeneration(
  patternId: string,
  mode: "SINGLE" | "THREE_VARIATIONS" = "SINGLE",
) {
  const id = z.string().uuid().parse(patternId);
  const generationMode = z.enum(["SINGLE", "THREE_VARIATIONS"]).parse(mode);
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
    const monitoringReady = Boolean(resolvedMetaPageId);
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
        competitor_domain: competitor.domain || null,
        meta_page_id: resolvedMetaPageId ?? null,
        country_code: input.countryCode ?? "GB",
        exact_page_resolved: monitoringReady,
        page_resolution_method: monitoringReady ? "CUSTOMER_PROVIDED" : null,
        page_resolved_at: monitoringReady ? new Date().toISOString() : null,
        // Do not enable collection until an exact page ID is known — avoids
        // keyword_unordered scrapes for bare competitor names.
        collection_enabled: monitoringReady,
        collection_status: monitoringReady ? "IDLE" : "IDLE",
        last_collection_error: monitoringReady
          ? null
          : "Waiting for a verified Meta page ID before monitoring.",
      })
      .select("id")
      .single();
    if (error) throw error;
    created.push(source.id);
    if (!monitoringReady) continue;
    // Collection is deferred: queue without blocking the customer action.
    const collectionTaskId = await queueCreativeJob({
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      jobType: "COLLECT_META_ADS",
      idempotencyKey: `meta-collection:${source.id}:${randomUUID()}`,
      inputPayload: { sourceId: source.id, maxAds: 30 },
    });
    await database
      .from("creative_sources")
      .update({
        last_refresh_status: "QUEUED",
        collection_status: "QUEUED",
        collection_task_id: collectionTaskId ?? null,
        last_collection_error: null,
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
  const customDomain = String(
    formData.get("customCompetitorDomain") ?? "",
  ).trim();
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
    metaPageId?: string;
  }> = [];

  for (const raw of selected) {
    try {
      const parsed = JSON.parse(raw) as {
        name?: string;
        domain?: string;
        instagramHandle?: string;
        metaLibraryUrl?: string;
        metaPageId?: string;
      };
      if (parsed.name?.trim()) {
        competitors.push({
          name: parsed.name.trim(),
          domain: parsed.domain?.trim() || undefined,
          instagramHandle: parsed.instagramHandle?.trim() || undefined,
          metaLibraryUrl: parsed.metaLibraryUrl?.trim() || undefined,
          metaPageId: parsed.metaPageId?.trim() || undefined,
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
      metaPageId: extractMetaPageId({
        libraryUrl: customLibraryUrl,
        pageUrl: customLibraryUrl,
      }),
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

  // Conversion path continues into progressive post creation after market step.
  if (isConversionOnboardingV1Enabled()) {
    try {
      const { conversionFunnelEvents, recordConversionFunnelEvent } =
        await import("@/lib/onboarding/conversion/analytics");
      await recordConversionFunnelEvent(database, {
        workspaceId: membership.workspace_id,
        brandId,
        eventName: conversionFunnelEvents.COMPETITORS_CONFIRMED,
        metadata: { count: competitors.length },
      });
    } catch {
      // ignore analytics
    }
    const params = new URLSearchParams({ brandId, step: "creating" });
    if (returnTo && returnTo !== "/app") params.set("returnTo", returnTo);
    redirect(`/app/onboarding?${params.toString()}`);
  }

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
      if (isConversionOnboardingV1Enabled()) {
        try {
          const { conversionFunnelEvents, recordConversionFunnelEvent } =
            await import("@/lib/onboarding/conversion/analytics");
          await recordConversionFunnelEvent(createSupabaseAdminClient(), {
            workspaceId: membership.workspace_id,
            brandId,
            eventName: conversionFunnelEvents.COMPETITORS_SKIPPED,
          });
        } catch {
          // ignore
        }
        const params = new URLSearchParams({ brandId, step: "creating" });
        if (returnTo && returnTo !== "/app") params.set("returnTo", returnTo);
        redirect(`/app/onboarding?${params.toString()}`);
      }
    }
  }
  const destination =
    returnTo === "/app" ? "/app?welcome=ready&prepared=1" : returnTo;
  redirect(`/app/subscribe?returnTo=${encodeURIComponent(destination)}`);
}

export async function planPatternBatch(brandId: string, ids: string[]) {
  const { membership, user, database } = await member();
  const workspaceId = membership.workspace_id;
  await requireWorkspaceAccess(user.id, workspaceId, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  z.string().uuid().parse(brandId);
  z.array(z.string().uuid()).length(3).parse(ids);
  const settings = await database
    .from("workspace_settings")
    .select("creative_pattern_preferences")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (settings.error) throw settings.error;
  const prefs = parseCreativePatternPreferences(
    settings.data?.creative_pattern_preferences,
  );
  const patterns = await database
    .from("creative_patterns")
    .select("id,family,status")
    .in("id", ids);
  if (patterns.error || shortlist(patterns.data, prefs).length !== 3)
    throw Error("Refresh your recommendations.");
  const plans = [];
  for (const creativePatternId of ids) {
    const p = await createQuickCreateProposal({
      workspaceId,
      brandId,
      userId: user.id,
      source: "CREATIVE_PATTERN",
      prompt: "Create an original post from this pattern",
      platform: "INSTAGRAM",
      format: "AUTO",
      selectedAssetIds: [],
      context: { creativePatternId },
    });
    plans.push({
      id: p.id,
      credits: p.estimatedCredits,
      title: p.headlineDirection,
    });
  }
  return plans;
}

export async function confirmPatternDraft(brandId: string, proposalId: string) {
  const { membership, user, database } = await member();
  const { data, error } = await database
    .from("quick_create_proposals")
    .select("id")
    .eq("workspace_id", membership.workspace_id)
    .eq("brand_id", brandId)
    .eq("id", proposalId)
    .eq("created_by_user_id", user.id)
    .maybeSingle();
  if (error || !data) throw Error("Plan unavailable");
  const result = await confirmQuickCreateProposal({
    proposalId,
    userId: user.id,
  });
  return result.projectId;
}
