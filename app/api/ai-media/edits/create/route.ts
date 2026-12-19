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
import {
  editAiMediaImage,
  uploadSourceImageForEdit,
} from "@/lib/ai-media/image-edit-service";
import { isInternalAdminEmail } from "@/lib/brandforge/page-context";
import {
  IMAGE_EDIT_MODEL_KEYS,
  IMAGE_QUALITIES,
  type ImageEditTaskType,
} from "@/lib/ai-media/types";

const TASK_TYPES = [
  "background_change",
  "product_replace",
  "object_removal",
  "color_change",
  "lighting_improvement",
  "object_addition",
  "style_transfer",
  "text_logo_preserving",
  "general",
] as const;

const editJsonSchema = z.object({
  workspaceId: z.string().uuid().optional(),
  brandId: z.string().uuid().optional(),
  sourceAssetId: z.string().uuid(),
  rootAssetId: z.string().uuid().optional(),
  parentVersionId: z.string().uuid().nullable().optional(),
  instruction: z.string().trim().min(3).max(2000),
  taskType: z.enum(TASK_TYPES).default("general"),
  preserveTextAndLogos: z.boolean().default(false),
  quality: z.enum(IMAGE_QUALITIES).default("standard"),
  modelKey: z.enum(IMAGE_EDIT_MODEL_KEYS).optional(),
  idempotencyKey: z.string().trim().min(8).max(160).optional(),
});

const ALLOWED_UPLOAD_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const contentType = request.headers.get("content-type") ?? "";
    const admin = createSupabaseAdminClient();

    let workspaceIdParam: string | undefined;
    let brandIdParam: string | undefined;
    let sourceAssetId: string | undefined;
    let rootAssetId: string | undefined;
    let parentVersionId: string | null | undefined;
    let instruction: string;
    let taskType: ImageEditTaskType = "general";
    let preserveTextAndLogos = false;
    let quality: "standard" | "high" | "premium" = "standard";
    let modelKey: (typeof IMAGE_EDIT_MODEL_KEYS)[number] | undefined;
    let idempotencyKey: string | undefined;
    let uploadedFile: { bytes: Buffer; mimeType: string; name: string } | null =
      null;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      if (file instanceof File && file.size > 0) {
        if (!ALLOWED_UPLOAD_MIMES.has(file.type)) {
          return NextResponse.json(
            { error: "Only PNG, JPEG, and WebP images are supported." },
            { status: 400 },
          );
        }
        if (file.size > 20 * 1024 * 1024) {
          return NextResponse.json(
            { error: "Uploaded image exceeds 20 MB limit." },
            { status: 400 },
          );
        }
        uploadedFile = {
          bytes: Buffer.from(await file.arrayBuffer()),
          mimeType: file.type,
          name: file.name,
        };
      }

      workspaceIdParam = (form.get("workspaceId") as string) || undefined;
      brandIdParam = (form.get("brandId") as string) || undefined;
      sourceAssetId = (form.get("sourceAssetId") as string) || undefined;
      rootAssetId = (form.get("rootAssetId") as string) || undefined;
      instruction = String(form.get("instruction") ?? "").trim();
      if (instruction.length < 3) {
        return NextResponse.json(
          { error: "Editing instruction must be at least 3 characters." },
          { status: 400 },
        );
      }
      const rawTask = String(form.get("taskType") ?? "general");
      if ((TASK_TYPES as readonly string[]).includes(rawTask)) {
        taskType = rawTask as ImageEditTaskType;
      }
      preserveTextAndLogos =
        String(form.get("preserveTextAndLogos") ?? "false") === "true";
      const rawQuality = String(form.get("quality") ?? "standard");
      if ((IMAGE_QUALITIES as readonly string[]).includes(rawQuality)) {
        quality = rawQuality as "standard" | "high" | "premium";
      }
      const rawModel = String(form.get("modelKey") ?? "");
      if ((IMAGE_EDIT_MODEL_KEYS as readonly string[]).includes(rawModel)) {
        modelKey = rawModel as (typeof IMAGE_EDIT_MODEL_KEYS)[number];
      }
      idempotencyKey = (form.get("idempotencyKey") as string) || undefined;
    } else {
      const parsed = editJsonSchema.safeParse(await request.json());
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Invalid image edit request.", issues: parsed.error.issues },
          { status: 400 },
        );
      }
      workspaceIdParam = parsed.data.workspaceId;
      brandIdParam = parsed.data.brandId;
      sourceAssetId = parsed.data.sourceAssetId;
      rootAssetId = parsed.data.rootAssetId;
      parentVersionId = parsed.data.parentVersionId;
      instruction = parsed.data.instruction;
      taskType = parsed.data.taskType;
      preserveTextAndLogos = parsed.data.preserveTextAndLogos;
      quality = parsed.data.quality;
      modelKey = parsed.data.modelKey;
      idempotencyKey = parsed.data.idempotencyKey;
    }

    const membership = workspaceIdParam
      ? await requireWorkspaceAccess(user.id, workspaceIdParam)
      : await getCurrentWorkspace(user.id);
    if (!membership) {
      return NextResponse.json(
        { error: "Workspace not found." },
        { status: 404 },
      );
    }

    let resolvedBrandId = brandIdParam;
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
          { error: "Create a brand before editing images." },
          { status: 400 },
        );
      }
      resolvedBrandId = String(brand.id);
    }

    if (uploadedFile) {
      const uploaded = await uploadSourceImageForEdit({
        workspaceId: membership.workspace_id,
        brandId: resolvedBrandId,
        bytes: uploadedFile.bytes,
        mimeType: uploadedFile.mimeType,
        fileName: uploadedFile.name,
      });
      sourceAssetId = uploaded.assetId;
      rootAssetId = uploaded.assetId;
    }

    if (!sourceAssetId) {
      return NextResponse.json(
        { error: "Select an existing image or upload a new image to edit." },
        { status: 400 },
      );
    }

    // Only internal admins may pick an editing model; everyone else is routed
    // through the backend's task-aware recommendation (Nano Banana).
    const resolvedModelKey = isInternalAdminEmail(user.email)
      ? modelKey
      : undefined;

    const result = await editAiMediaImage({
      workspaceId: membership.workspace_id,
      brandId: resolvedBrandId,
      userId: user.id,
      sourceAssetId,
      rootAssetId,
      parentVersionId,
      instruction,
      taskType,
      preserveTextAndLogos,
      quality,
      modelKey: resolvedModelKey,
      idempotencyKey,
    });

    return NextResponse.json(result);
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
            : 502;
      return NextResponse.json(
        { error: error.message, code: error.code, provider: error.provider },
        { status },
      );
    }
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Image editing failed.",
      },
      { status: 500 },
    );
  }
}
