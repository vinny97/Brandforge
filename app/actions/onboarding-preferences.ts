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
  "EDUCATE",
  "STAY_CONSISTENT",
]);
const visualSchema = z.enum([
  "REAL_PHOTOS",
  "WEBSITE_ASSETS",
  "MIXED_TEMPLATES",
  "AI_WHEN_HELPFUL",
]);
const postingFrequencySchema = z.enum([
  "TWICE_WEEKLY",
  "THREE_WEEKLY",
  "FIVE_WEEKLY",
  "DAILY",
  "UNDECIDED",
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
  const postingFrequency = postingFrequencySchema
    .catch("THREE_WEEKLY")
    .parse(String(formData.get("postingFrequency") ?? "THREE_WEEKLY"));
  const contentPriorities = formData
    .getAll("contentPriorities")
    .map(String)
    .filter(Boolean)
    .slice(0, 3);
  const notes = String(formData.get("notes") ?? "")
    .trim()
    .slice(0, 1000);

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

  await admin
    .from("workspace_onboarding")
    .update({
      main_goal_preference: mainGoal,
      content_priority_preferences: contentPriorities,
      visual_preference: visualPreference,
      notes_preference: notes || null,
      // Keep legacy columns stable for older readers.
      posting_frequency_preference: postingFrequency,
      approval_preference: "REVIEW_EVERYTHING",
      brand_id: brandId,
    })
    .eq("workspace_id", brand.workspace_id);

  const { conversionFunnelEvents, recordConversionFunnelEvent } =
    await import("@/lib/onboarding/conversion/analytics");
  await recordConversionFunnelEvent(admin, {
    workspaceId: brand.workspace_id,
    brandId,
    eventName: conversionFunnelEvents.PREFERENCES_SAVED,
    metadata: {
      main_goal: mainGoal,
      posting_frequency: postingFrequency,
      visual: visualPreference,
      priorities: contentPriorities,
      has_notes: Boolean(notes),
    },
  });

  // Queue deep scan if not already running (conversion path).
  let runId: string | null = null;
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
      runId = scan.runId ?? null;
      await recordConversionFunnelEvent(admin, {
        workspaceId: brand.workspace_id,
        brandId,
        eventName: conversionFunnelEvents.DEEP_SCAN_QUEUED,
        metadata: { run_id: runId },
      });
    } catch (error) {
      console.warn("Deep scan after preferences failed", {
        brandId,
        reason: error instanceof Error ? error.message : "UNKNOWN",
      });
    }
  }

  // Safety-net only: core confirmation normally starts this work before the
  // customer gets here. Keep this retry for older/incomplete sessions.
  let previewQueued = false;
  try {
    const { data: latestRun } = await admin
      .from("business_research_runs")
      .select("id")
      .eq("brand_id", brandId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const preparation = await new OnboardingPreviewService(admin).prepare({
      runId: confirmedResearchRunId || runId || latestRun?.id || brandId,
      workspaceId: brand.workspace_id,
      brandId,
    });
    previewQueued = preparation.brandReady;
  } catch (error) {
    console.warn("Preview prepare after preferences failed", {
      brandId,
      reason: error instanceof Error ? error.message : "UNKNOWN",
    });
  }

  // The payment reveal is only useful once both free creatives are finished.
  // Keep generation in the background throughout photos/preferences, then use
  // the short finishing step as the final quality gate before checkout.
  await admin
    .from("workspace_onboarding")
    .update({
      status: previewQueued
        ? "GENERATING_PREVIEW_POSTS"
        : "CREATING_CONTENT_PLAN",
      brand_id: brandId,
    })
    .eq("workspace_id", brand.workspace_id);
  const next = new URLSearchParams({ brandId, step: "creating" });
  next.set("returnTo", "/app");
  redirect(`/app/onboarding?${next.toString()}`);
}
