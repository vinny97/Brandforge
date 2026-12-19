"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import {
  isFastDeepBusinessScanEnabled,
  isFirecrawlBusinessScanEnabled,
} from "@/lib/config/features";
import { BusinessResearchService } from "@/lib/business-research/service";
import { OnboardingPreviewService } from "@/lib/onboarding/preview-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const mainGoalSchema = z.enum([
  "GET_CUSTOMERS",
  "BUILD_AWARENESS",
  "PROMOTE_OFFERS",
  "FILL_QUIET_TIMES",
  "LAUNCH_SOMETHING",
]);
const visualSchema = z.enum([
  "REAL_PHOTOS",
  "WEBSITE_ASSETS",
  "MIXED_TEMPLATES",
  "AI_WHEN_HELPFUL",
]);
export async function saveOnboardingPreferences(formData: FormData) {
  const user = await requireUser();
  const brandId = String(formData.get("brandId") ?? "");
  const confirmedResearchRunId = String(formData.get("runId") ?? "")
    .trim()
    .slice(0, 80);
  const mainGoal = mainGoalSchema
    .catch("GET_CUSTOMERS")
    .parse(String(formData.get("mainGoal") ?? "GET_CUSTOMERS"));
  const visualPreference = visualSchema
    .catch("MIXED_TEMPLATES")
    .parse(String(formData.get("visualPreference") ?? "MIXED_TEMPLATES"));
  const primaryOffer = String(formData.get("primaryOffer") ?? "")
    .trim()
    .slice(0, 180);
  const audienceFocus = String(formData.get("audienceFocus") ?? "")
    .trim()
    .slice(0, 80);
  const notes = String(formData.get("notes") ?? "")
    .trim()
    .slice(0, 1000);
  const brandVoice = String(formData.get("brandVoice") ?? "")
    .trim()
    .slice(0, 120);
  const postingFrequency = String(formData.get("postingFrequency") ?? "")
    .trim()
    .slice(0, 60);

  const admin = createSupabaseAdminClient();
  const { data: brand, error } = await admin
    .from("brands")
    .select("id,workspace_id,website_url")
    .eq("id", brandId)
    .single();
  if (error || !brand) throw error ?? new Error("Brand not found.");
  await requireWorkspaceAccess(user.id, brand.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);

  if (brandVoice) {
    await admin
      .from("brands")
      .update({ brand_voice: brandVoice })
      .eq("id", brandId);
  }

  const { error: prefsUpdateError } = await admin
    .from("workspace_onboarding")
    .update({
      main_goal_preference: mainGoal,
      primary_offer_preference:
        primaryOffer && primaryOffer !== "GENERAL_BRAND" ? primaryOffer : null,
      audience_focus_preference: audienceFocus || null,
      visual_preference: visualPreference,
      notes_preference: notes || null,
      posting_frequency_preference: postingFrequency || "UNDECIDED",
      approval_preference: "REVIEW_EVERYTHING",
      brand_id: brandId,
      onboarding_brand_brief: {
        version: 1,
        commercialGoal: mainGoal,
        primaryOffer:
          primaryOffer && primaryOffer !== "GENERAL_BRAND"
            ? primaryOffer
            : "GENERAL_BRAND",
        audienceFocus: audienceFocus || "NEW_CUSTOMERS",
        visualDirection: visualPreference,
        brandVoice: brandVoice || null,
        postingFrequency: postingFrequency || null,
        timelyContext: notes || null,
        firstWeekMix: ["conversion", "authority", "proof_or_offer"],
        savedAt: new Date().toISOString(),
      },
      onboarding_brand_brief_updated_at: new Date().toISOString(),
    })
    .eq("workspace_id", brand.workspace_id);
  if (prefsUpdateError) {
    const retryParams = new URLSearchParams({
      brandId,
      step: "preferences",
      reason: "We could not save your preferences. Please try again.",
    });
    if (confirmedResearchRunId) retryParams.set("runId", confirmedResearchRunId);
    redirect(`/app/onboarding?${retryParams.toString()}`);
  }

  const { conversionFunnelEvents, recordConversionFunnelEvent } =
    await import("@/lib/onboarding/conversion/analytics");
  await recordConversionFunnelEvent(admin, {
    workspaceId: brand.workspace_id,
    brandId,
    eventName: conversionFunnelEvents.PREFERENCES_SAVED,
    metadata: {
      main_goal: mainGoal,
      primary_offer: primaryOffer || null,
      audience_focus: audienceFocus || null,
      visual: visualPreference,
      has_notes: Boolean(notes),
    },
  });

  // Queue deep scan if not already running (conversion path).
  let deepScanRunId: string | null = null;
  if (
    brand.website_url &&
    (isFastDeepBusinessScanEnabled() || isFirecrawlBusinessScanEnabled())
  ) {
    try {
      const scan = await new BusinessResearchService(admin).startDeepScan({
        workspaceId: brand.workspace_id,
        brandId,
        userId: user.id,
        requestedUrl: brand.website_url,
      });
      deepScanRunId = scan.runId ?? null;
      await recordConversionFunnelEvent(admin, {
        workspaceId: brand.workspace_id,
        brandId,
        eventName: conversionFunnelEvents.DEEP_SCAN_QUEUED,
        metadata: { run_id: deepScanRunId },
      });
    } catch (error) {
      console.warn("Deep scan after preferences failed", {
        brandId,
        reason: error instanceof Error ? error.message : "UNKNOWN",
      });
    }
  }

  // This is the first point at which the full commercial brief is known, so
  // preview planning starts here rather than during photo upload.
  let previewQueued = false;
  let needsProfileReview = false;
  let profileReviewMessage =
    "Please confirm your business details so we can create your first posts.";
  try {
    // A queued deep scan enriches the brand in the background. It must not
    // hold the first two previews hostage: a provider/queue outage should
    // never strand a customer on the confirmation path. Use the completed
    // fast scan (or supplied confirmed run) as the preview evidence baseline.
    const { data: latestCompletedRun } = await admin
      .from("business_research_runs")
      .select("id")
      .eq("brand_id", brandId)
      .eq("status", "COMPLETED")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const preparation = await new OnboardingPreviewService(admin).prepare({
      runId: confirmedResearchRunId || latestCompletedRun?.id || brandId,
      workspaceId: brand.workspace_id,
      brandId,
    });
    previewQueued = preparation.brandReady;
    const waitingOnDeepScan =
      preparation.readinessReasons?.includes("DEEP_RESEARCH_PENDING") ?? false;
    if (!preparation.brandReady && preparation.deferred && !waitingOnDeepScan) {
      needsProfileReview = true;
      const missingFields = preparation.quickCheckFields ?? [];
      if (missingFields.includes("description")) {
        profileReviewMessage =
          "Add a short description of what your business does (at least 10 characters) so we can create your first posts.";
      } else if (missingFields.includes("category")) {
        profileReviewMessage =
          "Confirm your business category so we can create your first posts.";
      }
    }
  } catch (error) {
    console.warn("Preview prepare after preferences failed", {
      brandId,
      reason: error instanceof Error ? error.message : "UNKNOWN",
    });
  }

  if (needsProfileReview) {
    await admin
      .from("workspace_onboarding")
      .update({
        status: "REVIEW_REQUIRED",
        brand_id: brandId,
      })
      .eq("workspace_id", brand.workspace_id);
    const reviewParams = new URLSearchParams({
      brandId,
      step: "review",
      profile: "invalid",
      reason: profileReviewMessage,
      returnTo: "/app",
    });
    if (confirmedResearchRunId) reviewParams.set("runId", confirmedResearchRunId);
    redirect(`/app/onboarding?${reviewParams.toString()}`);
  }

  // Check if early background kickoff already completed all required previews.
  let alreadyReady = false;
  try {
    const previewService = new OnboardingPreviewService(admin);
    await previewService.ensurePremiumPreviewReady({
      workspaceId: brand.workspace_id,
      brandId,
      userId: user.id,
    });
    const status = await previewService.getPreviewGenerationStatus({ brandId });
    alreadyReady = status.ready;
  } catch {
    // Fall through to creating step.
  }

  const { error: statusUpdateError } = await admin
    .from("workspace_onboarding")
    .update({
      status: alreadyReady
        ? "PREVIEW_READY"
        : previewQueued
          ? "GENERATING_PREVIEW_POSTS"
          : "CREATING_CONTENT_PLAN",
      brand_id: brandId,
    })
    .eq("workspace_id", brand.workspace_id);
  if (statusUpdateError) {
    console.warn("Workspace onboarding status update after preferences failed", {
      brandId,
      code: statusUpdateError.code,
    });
  }
  const next = alreadyReady
    ? new URLSearchParams({ brandId, step: "preview" })
    : new URLSearchParams({ brandId, step: "creating" });
  next.set("returnTo", "/app");
  redirect(`/app/onboarding?${next.toString()}`);
}
