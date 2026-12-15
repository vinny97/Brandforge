import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { OnboardingPreviewService } from "@/lib/onboarding/preview-service";
import { BusinessResearchService } from "@/lib/business-research/service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Poll free-preview render progress for the creating step.
 */
export async function GET(request: NextRequest) {
  const user = await requireUser();
  const brandId = request.nextUrl.searchParams.get("brandId")?.trim();
  if (!brandId) {
    return NextResponse.json(
      { error: "brandId is required." },
      { status: 400 },
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: brand, error } = await admin
    .from("brands")
    .select("id,workspace_id,website_url")
    .eq("id", brandId)
    .maybeSingle();
  if (error || !brand) {
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  }
  await requireWorkspaceAccess(user.id, brand.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);

  const service = new OnboardingPreviewService(admin);
  let researchStatus: string | null = null;
  let researchPagesProcessed = 0;
  let needsProfileReview = false;
  let quickCheckFields: string[] = [];
  let readinessReasons: string[] = [];
  // If the targeted scan was still finishing at the earlier hand-off, start
  // preparation as soon as a completed evidence pack becomes available.
  try {
    const initialStatus = await service.getPreviewGenerationStatus({
      brandId: brand.id,
    });
    if (!initialStatus.batchId) {
      let { data: latestResearchRun } = await admin
        .from("business_research_runs")
        .select("id,status,pages_processed")
        .eq("brand_id", brand.id)
        .in("scan_type", ["DEEP_SCAN", "FAST_SCAN"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (latestResearchRun?.status === "FAILED" && brand.website_url) {
        const { count: failedDeepScanCount } = await admin
          .from("business_research_runs")
          .select("id", { count: "exact", head: true })
          .eq("brand_id", brand.id)
          .eq("scan_type", "DEEP_SCAN")
          .eq("status", "FAILED");
        // One automatic recovery is enough to cover transient provider or
        // worker failures. More attempts require an explicit customer action.
        if ((failedDeepScanCount ?? 0) < 2) {
          const recovery = await new BusinessResearchService(
            admin,
          ).startDeepScan({
            workspaceId: brand.workspace_id,
            brandId: brand.id,
            userId: user.id,
            requestedUrl: brand.website_url,
            forceVersion: `onboarding-auto-recovery-${latestResearchRun.id}`,
          });
          latestResearchRun = {
            id: recovery.runId,
            status: "QUEUED",
            pages_processed: 0,
          };
        }
      }
      researchStatus = latestResearchRun?.status ?? null;
      researchPagesProcessed = latestResearchRun?.pages_processed ?? 0;
      const preparation = await service.prepare({
        runId: latestResearchRun?.id ?? brand.id,
        workspaceId: brand.workspace_id,
        brandId: brand.id,
      });
      const waitingOnResearch =
        researchStatus === "QUEUED" ||
        researchStatus === "RUNNING" ||
        (preparation.readinessReasons?.includes("DEEP_RESEARCH_PENDING") ??
          false);
      if (
        !preparation.brandReady &&
        preparation.deferred &&
        !waitingOnResearch &&
        (preparation.quickCheckFields?.length ?? 0) > 0
      ) {
        needsProfileReview = true;
        quickCheckFields = preparation.quickCheckFields ?? [];
        readinessReasons = preparation.readinessReasons ?? [];
      }
    }
    // Advance replacement / PREVIEW_READY when possible.
    await service.ensurePremiumPreviewReady({
      workspaceId: brand.workspace_id,
      brandId: brand.id,
      userId: user.id,
    });
  } catch {
    // Status poll should never 500 on gate errors.
  }

  const status = await service.getPreviewGenerationStatus({
    brandId: brand.id,
  });

  return NextResponse.json({
    ...status,
    /** Soft timeout hint for the client. */
    recoverable:
      status.failedCount >= 1 ||
      status.readyCount === 0 ||
      status.pendingCount > 0,
    /** Payment must never appear without both quality-passing free posts. */
    paymentEligible: status.ready,
    researchStatus,
    researchPagesProcessed,
    needsProfileReview: !status.ready && !status.batchId && needsProfileReview,
    quickCheckFields,
    readinessReasons,
  });
}
