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
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { AiMediaProviderError } from "@/lib/ai-media/errors";
import { generateAiMediaImage } from "@/lib/ai-media/image-generation-service";
import { AUTO_ROUTED_IMAGE_MODEL } from "@/lib/ai-media/auto-routing";
import { isInternalAdminEmail } from "@/lib/brandforge/page-context";
import {
  IMAGE_ASPECT_RATIOS,
  IMAGE_GENERATION_MODEL_KEYS,
  IMAGE_QUALITIES,
} from "@/lib/ai-media/types";

const generateImageSchema = z.object({
  workspaceId: z.string().uuid().optional(),
  brandId: z.string().uuid().optional(),
  modelKey: z.enum(IMAGE_GENERATION_MODEL_KEYS).default("qwen-image-3"),
  preferredProvider: z.enum(["qwen-cloud", "openrouter", "modal"]).optional(),
  prompt: z.string().trim().min(3).max(4000),
  negativePrompt: z.string().trim().max(1000).optional(),
  aspectRatio: z.enum(IMAGE_ASPECT_RATIOS).default("1:1"),
  quality: z.enum(IMAGE_QUALITIES).default("standard"),
  seed: z.number().int().min(0).max(4294967295).optional(),
  idempotencyKey: z.string().trim().min(8).max(160).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const parsed = generateImageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid image generation request.",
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

    // Only internal admins may pick a model or provider; everyone else is
    // auto-routed by the backend (see lib/ai-media/auto-routing.ts).
    const isAdmin = isInternalAdminEmail(user.email);
    const modelKey = isAdmin
      ? parsed.data.modelKey
      : AUTO_ROUTED_IMAGE_MODEL;
    const preferredProvider = isAdmin
      ? parsed.data.preferredProvider
      : undefined;

    const admin = createSupabaseAdminClient();
    let resolvedBrandId = parsed.data.brandId;
    if (!resolvedBrandId) {
      const { data: brand } = await admin
        .from("brands")
        .select("id")
        .eq("workspace_id", membership.workspace_id)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (!brand?.id) {
        return NextResponse.json(
          { error: "Create a brand before generating images." },
          { status: 400 },
        );
      }
      resolvedBrandId = String(brand.id);
    }

    if (isGpuModel(modelKey)) {
      if (parsed.data.negativePrompt) return NextResponse.json({ error: "Qwen does not accept a separate negative prompt." }, { status: 400 });
      const generation = await enqueueGpuJob({
        workspaceId: membership.workspace_id, brandId: resolvedBrandId, userId: user.id,
        modelKey, prompt: parsed.data.prompt, aspectRatio: parsed.data.aspectRatio,
        seed: parsed.data.seed,
        idempotencyKey: parsed.data.idempotencyKey ?? `gpu:${randomUUID()}`,
      });
      return NextResponse.json({ generation }, { status: 202 });
    }
    const result = await generateAiMediaImage({
      workspaceId: membership.workspace_id,
      brandId: resolvedBrandId,
      userId: user.id,
      modelKey,
      preferredProvider,
      prompt: parsed.data.prompt,
      negativePrompt: parsed.data.negativePrompt,
      aspectRatio: parsed.data.aspectRatio,
      quality: parsed.data.quality,
      idempotencyKey: parsed.data.idempotencyKey,
    });

    return NextResponse.json({
      generation: result.generation,
      assetId: result.assetId,
      signedUrl: result.signedUrl,
    });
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
          : error.code === "CONFIGURATION" ||
              error.code === "LICENSE_NOT_APPROVED"
            ? 503
            : error.code === "RATE_LIMITED"
              ? 429
              : 502;
      return NextResponse.json(
        { error: error.message, code: error.code, provider: error.provider },
        { status },
      );
    }
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Image generation failed unexpectedly.",
      },
      { status: 500 },
    );
  }
}
