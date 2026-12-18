import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { OnboardingPreviewService } from "@/lib/onboarding/preview-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const kickoffSchema = z.object({
  brandId: z.string().uuid(),
  runId: z.string().max(80).optional().nullable(),
  mainGoal: z
    .enum([
      "GET_CUSTOMERS",
      "BUILD_AWARENESS",
      "PROMOTE_OFFERS",
      "FILL_QUIET_TIMES",
      "LAUNCH_SOMETHING",
    ])
    .catch("GET_CUSTOMERS"),
  primaryOffer: z.string().max(180).optional().default("GENERAL_BRAND"),
  audienceFocus: z.string().max(80).optional().default("NEW_CUSTOMERS"),
  visualPreference: z
    .enum([
      "REAL_PHOTOS",
      "WEBSITE_ASSETS",
      "MIXED_TEMPLATES",
      "AI_WHEN_HELPFUL",
    ])
    .optional()
    .default("MIXED_TEMPLATES"),
});

/**
 * Early background kickoff for onboarding preview posts.
 * Called as soon as the user finishes the core commercial questions
 * (goal, offer, audience) so the Cloud Run worker starts generating posts
 * while the user completes visual style, brand voice, and brief review.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const raw = await request.json().catch(() => null);
    const parsed = kickoffSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid kickoff payload." },
        { status: 400 },
      );
    }

    const {
      brandId,
      runId,
      mainGoal,
      primaryOffer,
      audienceFocus,
      visualPreference,
    } = parsed.data;

    const admin = createSupabaseAdminClient();
    const { data: brand, error } = await admin
      .from("brands")
      .select("id,workspace_id")
      .eq("id", brandId)
      .maybeSingle();
    if (error || !brand) {
      return NextResponse.json(
        { ok: false, error: "Brand not found." },
        { status: 404 },
      );
    }

    await requireWorkspaceAccess(user.id, brand.workspace_id, [
      "OWNER",
      "ADMIN",
      "EDITOR",
    ]);

    const trimmedOffer = primaryOffer.trim();
    const normalizedOffer =
      trimmedOffer && trimmedOffer !== "GENERAL_BRAND" ? trimmedOffer : null;

    await admin
      .from("workspace_onboarding")
      .update({
        main_goal_preference: mainGoal,
        primary_offer_preference: normalizedOffer,
        audience_focus_preference: audienceFocus || "NEW_CUSTOMERS",
        visual_preference: visualPreference,
        brand_id: brandId,
        onboarding_brand_brief: {
          version: 1,
          commercialGoal: mainGoal,
          primaryOffer: normalizedOffer ?? "GENERAL_BRAND",
          audienceFocus: audienceFocus || "NEW_CUSTOMERS",
          visualDirection: visualPreference,
          timelyContext: null,
          firstWeekMix: ["conversion", "authority", "proof_or_offer"],
          savedAt: new Date().toISOString(),
        },
        onboarding_brand_brief_updated_at: new Date().toISOString(),
      })
      .eq("workspace_id", brand.workspace_id);

    const { data: latestCompletedRun } = await admin
      .from("business_research_runs")
      .select("id")
      .eq("brand_id", brandId)
      .eq("status", "COMPLETED")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const service = new OnboardingPreviewService(admin);
    let queued = false;
    try {
      const preparation = await service.prepare({
        runId: runId?.trim() || latestCompletedRun?.id || brandId,
        workspaceId: brand.workspace_id,
        brandId,
      });
      queued = Boolean(preparation.brandReady);
      await service.ensurePremiumPreviewReady({
        workspaceId: brand.workspace_id,
        brandId,
        userId: user.id,
      });
    } catch (prepError) {
      console.warn("Background preview kickoff skipped", {
        brandId,
        reason: prepError instanceof Error ? prepError.message : "UNKNOWN",
      });
    }

    const status = await service.getPreviewGenerationStatus({ brandId });
    return NextResponse.json({
      ok: true,
      queued,
      ready: status.ready,
      readyCount: status.readyCount,
      freeCount: status.freeCount,
      pendingCount: status.pendingCount,
    });
  } catch (error) {
    console.warn("Kickoff preview route error", {
      reason: error instanceof Error ? error.message : "UNKNOWN",
    });
    return NextResponse.json(
      { ok: false, error: "Could not start background generation." },
      { status: 500 },
    );
  }
}
