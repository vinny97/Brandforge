import { randomUUID } from "node:crypto";
import { enqueueGpuJob } from "@/lib/gpu/service";
import { isGpuModel } from "@/lib/gpu/registry";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import { InsufficientCreditsError } from "@/lib/billing/credits";
import {
  canUseVideoGeneration,
  isPlanKey,
  type PlanKey,
} from "@/lib/billing/plans";
import { getWorkspaceBilling } from "@/lib/billing/stripe";
import { isInternalTestWorkspace } from "@/lib/internal-testing/billing";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { AiMediaProviderError } from "@/lib/ai-media/errors";
import { createAiMediaVideo } from "@/lib/ai-media/video-service";
import { AUTO_ROUTED_VIDEO_MODEL } from "@/lib/ai-media/auto-routing";
import { isInternalAdminEmail } from "@/lib/brandforge/page-context";
import {
  VIDEO_ASPECT_RATIOS,
  VIDEO_GENERATION_MODEL_KEYS,
} from "@/lib/ai-media/types";

const generateVideoSchema = z.object({
  workflow: z.literal("ugc").optional(),
  workspaceId: z.string().uuid().optional(),
  brandId: z.string().uuid().optional(),
  modelKey: z.enum(VIDEO_GENERATION_MODEL_KEYS).default("veo-3.1-fast"),
  mode: z.enum(["image_to_video", "text_to_video"]).default("image_to_video"),
  prompt: z.string().trim().min(3).max(2000),
  aspectRatio: z.enum(VIDEO_ASPECT_RATIOS).default("9:16"),
  durationSeconds: z.coerce.number().int().min(4).max(10).optional(),
  sourceAssetId: z.string().uuid().optional(),
  seed: z.number().int().min(0).max(4294967295).optional(),
  idempotencyKey: z.string().trim().min(8).max(160).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const parsed = generateVideoSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid video generation request.",
          issues: parsed.error.issues,
        },
        { status: 400 },
      );
    }

    const membership = parsed.data.workspaceId
      ? await requireWorkspaceAccess(user.id, parsed.data.workspaceId)
      : await getCurrentWorkspace(user.id);
    if (!membership) {
      return NextResponse.json(
        { error: "Workspace not found." },
        { status: 404 },
      );
    }

    // Only internal admins may pick a model; everyone else is auto-routed
    // by the backend (see lib/ai-media/auto-routing.ts).
    if (
      parsed.data.workflow === "ugc" &&
      (!parsed.data.brandId ||
        !parsed.data.sourceAssetId ||
        parsed.data.durationSeconds !== 5 ||
        parsed.data.aspectRatio !== "9:16")
    )
      return NextResponse.json(
        { error: "Choose a brand image for a five-second portrait clip." },
        { status: 400 },
      );
    const modelKey =
      parsed.data.workflow === "ugc"
        ? "ltx-video-modal"
        : isInternalAdminEmail(user.email)
          ? parsed.data.modelKey
          : AUTO_ROUTED_VIDEO_MODEL;

    // Respect existing BrandForge subscription plan entitlements
    const isTestWs = await isInternalTestWorkspace(membership.workspace_id);
    if (!isTestWs) {
      const billing = await getWorkspaceBilling(membership.workspace_id);
      const plan: PlanKey = isPlanKey(billing?.plan) ? billing.plan : "FREE";
      if (!canUseVideoGeneration(plan)) {
        return NextResponse.json(
          {
            error:
              "Video generation is available on the Growth plan. Upgrade your subscription to generate AI videos.",
            code: "PLAN_UPGRADE_REQUIRED",
          },
          { status: 403 },
        );
      }
    }

    const admin = createSupabaseAdminClient();
    let resolvedBrandId = parsed.data.brandId;
    let brandName: string | undefined;
    if (resolvedBrandId) {
      const { data: brand } = await admin
        .from("brands")
        .select("name")
        .eq("id", resolvedBrandId)
        .eq("workspace_id", membership.workspace_id)
        .maybeSingle();
      if (!brand)
        return NextResponse.json(
          { error: "Brand unavailable." },
          { status: 404 },
        );
      brandName = brand.name;
    } else {
      const { data: brand } = await admin
        .from("brands")
        .select("id,name")
        .eq("workspace_id", membership.workspace_id)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (!brand?.id) {
        return NextResponse.json(
          { error: "Create a brand before generating videos." },
          { status: 400 },
        );
      }
      resolvedBrandId = String(brand.id);
      brandName = typeof brand.name === "string" ? brand.name : undefined;
    }

    if (isGpuModel(modelKey)) {
      if (parsed.data.mode !== "image_to_video")
        return NextResponse.json(
          { error: "This deployment supports image-to-video only." },
          { status: 400 },
        );
      const generation = await enqueueGpuJob({
        workspaceId: membership.workspace_id,
        brandId: resolvedBrandId,
        userId: user.id,
        modelKey,
        prompt: parsed.data.prompt,
        aspectRatio: parsed.data.aspectRatio,
        seed: parsed.data.seed,
        sourceAssetId: parsed.data.sourceAssetId,
        durationSeconds: parsed.data.durationSeconds,
        idempotencyKey: parsed.data.idempotencyKey ?? `gpu:${randomUUID()}`,
      });
      return NextResponse.json({ generation }, { status: 202 });
    }
    const result = await createAiMediaVideo({
      workspaceId: membership.workspace_id,
      brandId: resolvedBrandId,
      userId: user.id,
      modelKey,
      mode: parsed.data.mode,
      prompt: parsed.data.prompt,
      aspectRatio: parsed.data.aspectRatio,
      durationSeconds: parsed.data.durationSeconds,
      sourceAssetId: parsed.data.sourceAssetId,
      brandName,
      idempotencyKey: parsed.data.idempotencyKey,
    });

    return NextResponse.json(result, { status: 202 });
  } catch (error) {
    if (error instanceof InsufficientCreditsError) {
      return NextResponse.json(
        { error: error.message, code: "INSUFFICIENT_CREDITS" },
        { status: 402 },
      );
    }
    if (error instanceof AiMediaProviderError) {
      const status =
        error.code === "INVALID_REQUEST" ||
        error.code === "UNSUPPORTED_CAPABILITY"
          ? 400
          : error.code === "CONFIGURATION"
            ? 503
            : 502;
      return NextResponse.json(
        { error: error.message, code: error.code, provider: error.provider },
        { status },
      );
    }
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Video generation failed.",
      },
      { status: 500 },
    );
  }
}
