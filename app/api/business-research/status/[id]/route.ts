import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace, requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/brandforge/storage";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  await requireWorkspaceAccess(user.id, membership.workspace_id, ["OWNER", "ADMIN", "EDITOR"]);
  const database = createSupabaseAdminClient();
  const { id } = await params;
  const { data: run, error } = await database.from("business_research_runs").select("id,brand_id,status,canonical_url,pages_processed,result_summary,failure_code,warning_codes,started_at,completed_at").eq("id", id).eq("workspace_id", membership.workspace_id).maybeSingle();
  if (error) throw error;
  if (!run) return NextResponse.json({ error: "Scan not found." }, { status: 404 });
  const [{ data: assets, error: assetsError }, { data: onboarding, error: onboardingError }, { data: synthesisJob, error: synthesisError }, { data: previewBatch, error: previewError }] = await Promise.all([
    database.from("business_research_assets").select("candidate_url,candidate_type,confidence").eq("research_run_id", id).order("created_at").limit(12),
    database.from("workspace_onboarding").select("status").eq("workspace_id", membership.workspace_id).maybeSingle(),
    database.from("generation_jobs").select("status,error_code").eq("workspace_id", membership.workspace_id).eq("job_type", "BUSINESS_PROFILE_SYNTHESIS").contains("input_payload", { runId: id }).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    database.from("onboarding_preview_batches").select("id").eq("brand_id", run.brand_id).in("status", ["READY", "UNLOCKED"]).limit(1).maybeSingle(),
  ]);
  if (assetsError) throw assetsError;
  if (onboardingError) throw onboardingError;
  if (synthesisError) throw synthesisError;
  if (previewError) throw previewError;
  const storage = new SupabaseAssetStorage(database);
  const previews = await Promise.all(
    (assets ?? []).map(async (asset) => ({
      ...asset,
      preview_url: await storage.createSignedUrl(asset.candidate_url, 600).catch(() => null),
    })),
  );
  return NextResponse.json({
    ...run,
    assets: previews,
    profile_ready: ["REVIEW_REQUIRED", "PREVIEW_READY", "AWAITING_UPGRADE", "DEEP_SCAN_QUEUED", "DEEP_SCAN_RUNNING", "CORE_COMPLETE", "COMPLETE"].includes(onboarding?.status ?? ""),
    preview_ready: Boolean(previewBatch),
    profile_synthesis_status: synthesisJob?.status ?? null,
    profile_synthesis_error: synthesisJob?.error_code ?? null,
  });
}
