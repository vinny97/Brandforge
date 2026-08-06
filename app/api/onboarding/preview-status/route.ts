import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { OnboardingPreviewService } from "@/lib/onboarding/preview-service";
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
    return NextResponse.json({ error: "brandId is required." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: brand, error } = await admin
    .from("brands")
    .select("id,workspace_id")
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
  // Advance replacement / PREVIEW_READY when possible.
  try {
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
    /** Payment must never unlock without three quality-passing posts. */
    paymentEligible: status.ready,
  });
}
