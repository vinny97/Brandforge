"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import {
  isConversionOnboardingEnabledForWorkspace,
  isConversionOnboardingV1Enabled,
  isCreativeIntelligenceEnabled,
  isFastDeepBusinessScanEnabled,
  isFirecrawlBusinessScanEnabled,
} from "@/lib/config/features";
import { BusinessResearchService } from "@/lib/business-research/service";
import { OnboardingPreviewService } from "@/lib/onboarding/preview-service";
import { safeOnboardingReturnPath } from "@/lib/onboarding/state";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const frequencySchema = z.enum([
  "TWICE_WEEKLY",
  "THREE_WEEKLY",
  "FIVE_WEEKLY",
  "DAILY",
  "UNDECIDED",
]);
const approvalSchema = z.enum([
  "REVIEW_EVERYTHING",
  "AUTO_APPROVED_TYPES",
  "FULL_AUTOPILOT_LATER",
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
  const returnTo = safeOnboardingReturnPath(
    String(formData.get("returnTo") ?? ""),
  );
  const postingFrequency = frequencySchema.catch("THREE_WEEKLY").parse(
    String(formData.get("postingFrequency") ?? "THREE_WEEKLY"),
  );
  const approvalPreference = approvalSchema
    .catch("REVIEW_EVERYTHING")
    .parse(String(formData.get("approvalPreference") ?? "REVIEW_EVERYTHING"));
  const visualPreference = visualSchema
    .catch("MIXED_TEMPLATES")
    .parse(String(formData.get("visualPreference") ?? "MIXED_TEMPLATES"));
  const contentPriorities = formData
    .getAll("contentPriorities")
    .map(String)
    .filter(Boolean)
    .slice(0, 3);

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
      posting_frequency_preference: postingFrequency,
      content_priority_preferences: contentPriorities,
      approval_preference: approvalPreference,
      visual_preference: visualPreference,
      brand_id: brandId,
    })
    .eq("workspace_id", brand.workspace_id);

  const { conversionFunnelEvents, recordConversionFunnelEvent } = await import(
    "@/lib/onboarding/conversion/analytics"
  );
  await recordConversionFunnelEvent(admin, {
    workspaceId: brand.workspace_id,
    brandId,
    eventName: conversionFunnelEvents.PREFERENCES_SAVED,
    metadata: {
      posting_frequency: postingFrequency,
      approval: approvalPreference,
      visual: visualPreference,
      priorities: contentPriorities,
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

  // Ensure content plan + three premium renders are queued.
  try {
    const { data: latestRun } = await admin
      .from("business_research_runs")
      .select("id")
      .eq("brand_id", brandId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    await new OnboardingPreviewService(admin).prepare({
      runId: runId ?? latestRun?.id ?? brandId,
      workspaceId: brand.workspace_id,
      brandId,
    });
  } catch (error) {
    console.warn("Preview prepare after preferences failed", {
      brandId,
      reason: error instanceof Error ? error.message : "UNKNOWN",
    });
  }

  // Conversion path: competitors (market) then creating posts when CI is on.
  const nextStep =
    isCreativeIntelligenceEnabled() &&
    isConversionOnboardingEnabledForWorkspace(brand.workspace_id)
      ? "competitors"
      : "creating";
  const params = new URLSearchParams({ brandId, step: nextStep });
  if (runId) params.set("runId", runId);
  if (returnTo !== "/app") params.set("returnTo", returnTo);
  redirect(`/app/onboarding?${params.toString()}`);
}
