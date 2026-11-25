"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireInternalTestWorkspaceAccess } from "@/lib/internal-testing/access";
import { OnboardingPreviewService } from "@/lib/onboarding/preview-service";
import { BusinessResearchService } from "@/lib/business-research/service";

const feedbackActions = new Set(["approved", "rejected", "dismissed"]);

export async function recordPreviewFeedback(formData: FormData) {
  const user = await requireUser();
  const previewItemId = String(formData.get("previewItemId") ?? "");
  const action = String(formData.get("action") ?? "");
  const reason = String(formData.get("reason") ?? "")
    .trim()
    .slice(0, 500);
  if (!previewItemId || !feedbackActions.has(action))
    throw new Error("Choose a valid feedback action.");
  const admin = createSupabaseAdminClient();
  const { data: item, error: itemError } = await admin
    .from("onboarding_preview_items")
    .select(
      "id,project_id,batch_id,onboarding_preview_batches!inner(workspace_id,brand_id)",
    )
    .eq("id", previewItemId)
    .single();
  if (itemError) throw itemError;
  const batch = Array.isArray(item.onboarding_preview_batches)
    ? item.onboarding_preview_batches[0]
    : item.onboarding_preview_batches;
  if (!batch) throw new Error("Preview content was not found.");
  await requireWorkspaceAccess(user.id, batch.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const { data: post, error: postError } = item.project_id
    ? await admin
        .from("social_posts")
        .select("id,status")
        .eq("project_id", item.project_id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()
    : { data: null, error: null };
  if (postError) throw postError;
  if (
    post &&
    action === "approved" &&
    ["DRAFT", "NEEDS_APPROVAL"].includes(post.status)
  ) {
    const { error } = await admin
      .from("social_posts")
      .update({
        status: "APPROVED",
        approved_by_user_id: user.id,
        approved_at: new Date().toISOString(),
      })
      .eq("id", post.id);
    if (error) throw error;
  }
  if (
    post &&
    action !== "approved" &&
    !["PUBLISHED", "PUBLISHING"].includes(post.status)
  ) {
    const { error } = await admin
      .from("social_posts")
      .update({ status: "CANCELLED", scheduled_for: null })
      .eq("id", post.id);
    if (error) throw error;
  }
  const { error: feedbackError } = await admin
    .from("content_feedback_events")
    .insert({
      workspace_id: batch.workspace_id,
      brand_id: batch.brand_id,
      preview_item_id: item.id,
      content_item_id: post?.id ?? null,
      action,
      reason: reason || null,
      created_by_user_id: user.id,
    });
  if (feedbackError) throw feedbackError;
  const { error: eventError } = await admin
    .from("onboarding_analytics_events")
    .insert({
      workspace_id: batch.workspace_id,
      brand_id: batch.brand_id,
      event_name:
        action === "approved"
          ? "preview_post_approved"
          : "preview_post_rejected",
      metadata: { preview_item_id: item.id, project_id: item.project_id },
    });
  if (eventError) throw eventError;
  revalidatePath("/app/onboarding");
  revalidatePath("/app");
  revalidatePath("/app/library");
}

/** Internal-only recovery control: reuses the latest quick-scan evidence. */
export async function rebuildInternalPreview(internalTestWorkspaceId: string) {
  const user = await requireUser();
  const testWorkspace = await requireInternalTestWorkspaceAccess(
    user.id,
    internalTestWorkspaceId,
    { write: true },
  );
  const admin = createSupabaseAdminClient();
  const { data: run, error } = await admin
    .from("business_research_runs")
    .select("id")
    .eq("workspace_id", testWorkspace.workspace_id)
    .eq("brand_id", testWorkspace.brand_id)
    .eq("scan_type", "FAST_SCAN")
    .eq("status", "COMPLETED")
    .order("completed_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!run)
    throw new Error("Run a quick website scan before rebuilding the preview.");
  await new OnboardingPreviewService(admin).prepare({
    runId: run.id,
    workspaceId: testWorkspace.workspace_id,
    brandId: testWorkspace.brand_id,
  });
  revalidatePath(`/app/testing/${internalTestWorkspaceId}/business`);
  revalidatePath(`/app/onboarding`);
}

/**
 * Customer recovery from the creating step.
 * mode=failed_only (default): retry only failed free posts.
 * mode=all: regenerate all non-ready free posts (same batch).
 */
export async function retryOnboardingPreview(formData: FormData) {
  const user = await requireUser();
  const brandId = String(formData.get("brandId") ?? "");
  if (!brandId) throw new Error("Brand is required.");
  const modeRaw = String(formData.get("mode") ?? "failed_only");
  const mode = modeRaw === "all" ? "all" : "failed_only";
  const admin = createSupabaseAdminClient();
  const { data: brand, error } = await admin
    .from("brands")
    .select("id,workspace_id,website_url")
    .eq("id", brandId)
    .single();
  if (error) throw error;
  await requireWorkspaceAccess(user.id, brand.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);

  const { data: latestDeepRun } = await admin
    .from("business_research_runs")
    .select("id,status")
    .eq("brand_id", brand.id)
    .eq("scan_type", "DEEP_SCAN")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latestDeepRun?.status === "FAILED" && brand.website_url) {
    await new BusinessResearchService(admin).startDeepScan({
      workspaceId: brand.workspace_id,
      brandId: brand.id,
      userId: user.id,
      requestedUrl: brand.website_url,
      forceVersion: `onboarding-user-recovery-${latestDeepRun.id}-${Date.now()}`,
    });
  }

  const result = await new OnboardingPreviewService(
    admin,
  ).retryFailedFreePreviews({
    workspaceId: brand.workspace_id,
    brandId: brand.id,
    userId: user.id,
    mode,
  });

  console.info("retryOnboardingPreview completed", {
    brandId: brand.id,
    mode,
    result,
  });

  revalidatePath("/app/onboarding");
  // Stay before checkout until both replacement creatives pass the quality
  // gate. The finishing step polls and opens the payment reveal when ready.
  const next = new URLSearchParams({
    brandId: brand.id,
    step: "creating",
    returnTo: "/app",
  });
  redirect(`/app/onboarding?${next.toString()}`);
}

export async function beginPreviewUpgrade(formData: FormData) {
  const user = await requireUser();
  const brandId = String(formData.get("brandId") ?? "");
  if (!brandId) throw new Error("Preview brand is required.");
  const admin = createSupabaseAdminClient();
  const { data: brand, error } = await admin
    .from("brands")
    .select("id,workspace_id")
    .eq("id", brandId)
    .single();
  if (error) throw error;
  await requireWorkspaceAccess(user.id, brand.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  await admin.from("onboarding_analytics_events").insert({
    workspace_id: brand.workspace_id,
    brand_id: brand.id,
    event_name: "upgrade_cta_clicked",
    metadata: { source: "onboarding_preview" },
  });
  try {
    const { conversionFunnelEvents, recordConversionFunnelEvent } =
      await import("@/lib/onboarding/conversion/analytics");
    await recordConversionFunnelEvent(admin, {
      workspaceId: brand.workspace_id,
      brandId: brand.id,
      eventName: conversionFunnelEvents.UPGRADE_CTA_CLICKED,
      metadata: { source: "onboarding_preview" },
    });
    await admin
      .from("workspace_onboarding")
      .update({ status: "AWAITING_UPGRADE", brand_id: brand.id })
      .eq("workspace_id", brand.workspace_id)
      .in("status", [
        "PREVIEW_READY",
        "GENERATING_PREVIEW_POSTS",
        "REVIEW_REQUIRED",
      ]);
    await recordConversionFunnelEvent(admin, {
      workspaceId: brand.workspace_id,
      brandId: brand.id,
      eventName: conversionFunnelEvents.AWAITING_UPGRADE,
      metadata: { source: "onboarding_preview" },
    });
  } catch {
    // never block upgrade redirect
  }
  // Paid customers enter the app directly. Connecting channels remains
  // available from settings and should not keep them in onboarding.
  const returnTo = "/app";
  redirect(`/app/subscribe?returnTo=${encodeURIComponent(returnTo)}`);
}
