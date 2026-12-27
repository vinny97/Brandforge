import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/brandforge/storage";
import { meaningfulOfferingCandidates } from "@/lib/business-research/synthesis";
import { evaluateTargetedResearchReadiness } from "@/lib/business-research/content-readiness";
import { isLikelyBusinessCategory } from "@/lib/websites/profile-heuristics";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership)
    return NextResponse.json(
      { error: "Workspace not found." },
      { status: 404 },
    );
  await requireWorkspaceAccess(user.id, membership.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const database = createSupabaseAdminClient();
  const { id } = await params;
  const { data: run, error } = await database
    .from("business_research_runs")
    .select(
      "id,brand_id,status,canonical_url,pages_processed,result_summary,failure_code,warning_codes,started_at,completed_at",
    )
    .eq("id", id)
    .eq("workspace_id", membership.workspace_id)
    .maybeSingle();
  if (error) throw error;
  if (!run)
    return NextResponse.json({ error: "Scan not found." }, { status: 404 });

  const [
    { data: assets, error: assetsError },
    { data: onboarding, error: onboardingError },
    { data: synthesisJob, error: synthesisError },
    { data: previewBatch, error: previewError },
    { data: brand, error: brandError },
    { data: offerings, error: offeringsError },
  ] = await Promise.all([
    database
      .from("business_research_assets")
      .select("candidate_url,candidate_type,confidence")
      .eq("research_run_id", id)
      .order("created_at")
      .limit(12),
    database
      .from("workspace_onboarding")
      .select("status")
      .eq("workspace_id", membership.workspace_id)
      .maybeSingle(),
    database
      .from("generation_jobs")
      .select("id,status,error_code,created_at")
      .eq("workspace_id", membership.workspace_id)
      .eq("job_type", "BUSINESS_PROFILE_SYNTHESIS")
      .contains("input_payload", { runId: id })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    database
      .from("onboarding_preview_batches")
      .select("id")
      .eq("brand_id", run.brand_id)
      .in("status", ["READY", "UNLOCKED"])
      .limit(1)
      .maybeSingle(),
    database
      .from("brands")
      .select("name,industry,short_description,primary_colour,secondary_colour,accent_colour,heading_font,body_font")
      .eq("id", run.brand_id)
      .maybeSingle(),
    database
      .from("products_services")
      .select("name")
      .eq("brand_id", run.brand_id)
      .eq("is_active", true)
      .limit(12),
  ]);
  if (assetsError) throw assetsError;
  if (onboardingError) throw onboardingError;
  if (synthesisError) throw synthesisError;
  if (previewError) throw previewError;
  if (brandError) throw brandError;
  if (offeringsError) throw offeringsError;

  // Self-heal a lost dispatch: the safety-net drain runs every 5 minutes, so
  // a synthesis job that is still QUEUED after that window means the original
  // Cloud Tasks dispatch never landed. Re-dispatch is idempotent — the claim
  // RPC atomically flips QUEUED→PROCESSING, so a duplicate task is a no-op.
  if (
    synthesisJob?.status === "QUEUED" &&
    synthesisJob.created_at &&
    Date.now() - Date.parse(synthesisJob.created_at) > 5 * 60_000
  ) {
    const { dispatchGenerationJob } = await import(
      "@/lib/jobs/dispatch-generation-job"
    );
    // Never throws: failures are logged and the row stays QUEUED for the drain.
    await dispatchGenerationJob({
      jobId: synthesisJob.id,
      jobType: "BUSINESS_PROFILE_SYNTHESIS",
    });
  }

  const storage = new SupabaseAssetStorage(database);
  const previews = await Promise.all(
    (assets ?? []).map(async (asset) => ({
      ...asset,
      preview_url: await storage
        .createSignedUrl(asset.candidate_url, 600)
        .catch(() => null),
    })),
  );

  const summary = (run.result_summary ?? {}) as Record<string, unknown>;
  const profileSynthesis =
    summary.profileSynthesis && typeof summary.profileSynthesis === "object"
      ? (summary.profileSynthesis as Record<string, unknown>)
      : null;
  const synthesizedCategory =
    typeof profileSynthesis?.category === "string"
      ? profileSynthesis.category.trim()
      : "";
  // Until the customer confirms their core profile, the multi-page synthesis
  // is more reliable than an early homepage headline stored on `brands`.
  const category =
    (onboarding?.status === "REVIEW_REQUIRED" &&
    isLikelyBusinessCategory(synthesizedCategory)
      ? synthesizedCategory
      : "") || brand?.industry?.trim() || null;
  const summaryOfferings = Array.isArray(summary.offerings)
    ? (summary.offerings as Array<{ name?: unknown }>)
        .map((item) => String(item.name ?? "").trim())
        .filter(Boolean)
    : [];
  const cleanedOfferings = meaningfulOfferingCandidates([
    ...(offerings ?? []).map((row) => row.name),
    ...summaryOfferings,
  ]).slice(0, 6);

  const imageCount =
    (assets ?? []).filter((a) => a.candidate_type !== "SCREENSHOT").length ||
    (typeof summary.image_count === "number" ? summary.image_count : 0);
  const rawColours = [
    brand?.primary_colour,
    brand?.secondary_colour,
    brand?.accent_colour,
    ...(Array.isArray(summary.colours) ? summary.colours : []),
  ]
    .map((c) => (typeof c === "string" ? c.trim() : ""))
    .filter((c) => /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c));
  const uniqueColours: string[] = [];
  for (const hex of rawColours) {
    if (!uniqueColours.some((existing) => existing.toLowerCase() === hex.toLowerCase())) {
      uniqueColours.push(hex);
    }
    if (uniqueColours.length >= 4) break;
  }
  const rawFonts = [
    brand?.heading_font,
    brand?.body_font,
    ...(Array.isArray(summary.fonts) ? summary.fonts : []),
  ]
    .map((f) => (typeof f === "string" ? f.trim() : ""))
    .filter(Boolean);
  const uniqueFonts = Array.from(new Set(rawFonts)).slice(0, 2);
  const logoPreviewUrl =
    previews.find((a) => a.candidate_type === "LOGO" && a.preview_url)?.preview_url ?? null;
  const synthesizedDescription =
    typeof profileSynthesis?.businessDescription === "string"
      ? profileSynthesis.businessDescription.trim()
      : "";
  const hasBrandStyle = Boolean(
    uniqueColours.length > 0 || uniqueFonts.length > 0 || logoPreviewUrl,
  );
  const pagesProcessed =
    run.pages_processed ??
    (typeof summary.pages_processed === "number" ? summary.pages_processed : 0);
  const creativeEvidence =
    summary.creativeEvidence && typeof summary.creativeEvidence === "object"
      ? (summary.creativeEvidence as Record<string, unknown>)
      : null;
  const structuredExtraction =
    summary.structuredExtraction &&
    typeof summary.structuredExtraction === "object"
      ? (summary.structuredExtraction as Record<string, unknown>)
      : null;
  const contentOpportunities = Array.isArray(
    structuredExtraction?.contentOpportunities,
  )
    ? structuredExtraction.contentOpportunities.length
    : typeof summary.contentOpportunities === "number"
      ? summary.contentOpportunities
      : 0;
  const researchReadiness = evaluateTargetedResearchReadiness({
    status: run.status,
    pagesProcessed,
    safeCreativeEvidenceCount:
      typeof creativeEvidence?.safeForContent === "number"
        ? creativeEvidence.safeForContent
        : 0,
    contentOpportunityCount: contentOpportunities,
    offeringCount: cleanedOfferings.length,
    extractionConfidence:
      typeof summary.extractionConfidence === "number"
        ? summary.extractionConfidence
        : null,
  });

  return NextResponse.json({
    ...run,
    assets: previews,
    profile_ready: [
      "REVIEW_REQUIRED",
      "PREVIEW_READY",
      "AWAITING_UPGRADE",
      "DEEP_SCAN_QUEUED",
      "DEEP_SCAN_RUNNING",
      "CORE_COMPLETE",
      "COMPLETE",
    ].includes(onboarding?.status ?? ""),
    preview_ready: Boolean(previewBatch),
    profile_synthesis_status: synthesisJob?.status ?? null,
    profile_synthesis_error: synthesisJob?.error_code ?? null,
    content_ready: researchReadiness.ready,
    content_readiness_reasons: researchReadiness.reasons,
    needs_manual_input:
      run.status === "COMPLETED" &&
      synthesisJob?.status === "SUCCEEDED" &&
      !researchReadiness.ready,
    // Real discovery payload for the progressive scan UI (never invent).
    discoveries: {
      business_name: brand?.name?.trim() || null,
      category,
      offerings: cleanedOfferings,
      image_count: imageCount,
      has_brand_style: hasBrandStyle,
      colours: uniqueColours,
      fonts: uniqueFonts,
      logo_url: logoPreviewUrl,
      pages_processed: pagesProcessed,
      short_description:
        synthesizedDescription || brand?.short_description?.trim() || null,
    },
    selected_page_count: pagesProcessed,
    image_count: imageCount,
  });
}
