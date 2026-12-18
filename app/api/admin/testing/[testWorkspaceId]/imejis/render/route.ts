import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { getServerEnvironment } from "@/lib/config/env";
import { outputFormats } from "@/lib/domain/types";
import { requireInternalTestWorkspaceAccess } from "@/lib/internal-testing/access";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ImejisApiRenderer } from "@/lib/templates/imejis-renderer";

const imejisTestRequestSchema = z.object({
  templateId: z.string().trim().min(1, "Imejis design/template ID is required."),
  slots: z.record(
    z.string(),
    z.union([z.string(), z.number(), z.boolean(), z.null()]),
  ),
  imageFormat: z.enum(["png", "jpeg", "webp"]).default("png"),
  createPost: z.boolean().default(false),
  postTitle: z.string().trim().max(120).optional(),
  postCaption: z.string().trim().max(2_200).optional(),
  outputFormat: z.enum(outputFormats).default("INSTAGRAM_PORTRAIT"),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ testWorkspaceId: string }> },
) {
  try {
    const { testWorkspaceId } = await context.params;
    const user = await requireUser();
    const testWorkspace = await requireInternalTestWorkspaceAccess(
      user.id,
      testWorkspaceId,
    );

    const body = await request.json();
    const parsed = imejisTestRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid Imejis render request.",
        },
        { status: 400 },
      );
    }

    const env = getServerEnvironment();
    const apiKey = env.IMEJIS_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "IMEJIS_API_KEY is not set in the server environment.",
          errorCode: "IMEJIS_NOT_CONFIGURED",
        },
        { status: 400 },
      );
    }

    const renderer = new ImejisApiRenderer({ apiKey });
    const renderResult = await renderer.render({
      templateId: parsed.data.templateId,
      slots: parsed.data.slots,
      outputFormat: parsed.data.imageFormat,
    });

    if (!renderResult.success) {
      return NextResponse.json(
        {
          error: `Imejis render failed (${renderResult.errorCode}).`,
          errorCode: renderResult.errorCode,
          latencyMs: renderResult.latencyMs,
        },
        { status: 502 },
      );
    }

    let createdProject: { id: string; url: string; versionId: string } | null =
      null;

    if (parsed.data.createPost) {
      const imageResponse = await fetch(renderResult.outputUrl, {
        signal: AbortSignal.timeout(15_000),
      });
      if (!imageResponse.ok) {
        return NextResponse.json(
          {
            error: `Imejis returned an image URL, but downloading it failed (HTTP ${imageResponse.status}).`,
            outputUrl: renderResult.outputUrl,
            latencyMs: renderResult.latencyMs,
          },
          { status: 502 },
        );
      }

      const rawBytes = Buffer.from(await imageResponse.arrayBuffer());
      const metadata = await sharp(rawBytes).metadata();
      const mimeType =
        parsed.data.imageFormat === "jpeg"
          ? "image/jpeg"
          : parsed.data.imageFormat === "webp"
            ? "image/webp"
            : "image/png";
      const extension =
        parsed.data.imageFormat === "jpeg"
          ? ".jpg"
          : parsed.data.imageFormat === "webp"
            ? ".webp"
            : ".png";

      const projectId = randomUUID();
      const versionId = randomUUID();
      const finalAssetId = randomUUID();
      const storage = new SupabaseAssetStorage();
      const stored = await storage.upload({
        workspaceId: testWorkspace.workspace_id,
        projectId,
        assetId: finalAssetId,
        kind: "final",
        bytes: rawBytes,
        mimeType,
        fileName: extension,
      });

      const database = createSupabaseAdminClient();
      const { error: assetError } = await database.from("assets").insert({
        id: finalAssetId,
        workspace_id: testWorkspace.workspace_id,
        brand_id: testWorkspace.brand_id,
        type: "FINAL_CREATIVE",
        source: "RENDERED",
        storage_bucket: stored.bucket,
        storage_path: stored.path,
        mime_type: mimeType,
        width: metadata.width ?? 1080,
        height: metadata.height ?? 1080,
        file_size_bytes: rawBytes.byteLength,
        approval_status: "APPROVED",
        eligibility_status: "READY_TO_USE",
        metadata: {
          templateProvider: "IMEJIS",
          providerTemplateId: renderResult.providerTemplateId,
          latencyMs: renderResult.latencyMs,
        },
      });
      if (assetError) throw assetError;

      const title =
        parsed.data.postTitle?.trim() ||
        (typeof parsed.data.slots.headline === "string" &&
        parsed.data.slots.headline.trim()
          ? parsed.data.slots.headline.trim().slice(0, 80)
          : `Imejis test (${parsed.data.templateId})`);
      const headline =
        typeof parsed.data.slots.headline === "string"
          ? parsed.data.slots.headline
          : title;
      const supportingCopy =
        typeof parsed.data.slots.subheadline === "string"
          ? parsed.data.slots.subheadline
          : typeof parsed.data.slots.supportingText === "string"
            ? parsed.data.slots.supportingText
            : "";
      const callToAction =
        typeof parsed.data.slots.cta === "string"
          ? parsed.data.slots.cta
          : "Learn more";

      const { error: projectError } = await database
        .from("creative_projects")
        .insert({
          id: projectId,
          workspace_id: testWorkspace.workspace_id,
          brand_id: testWorkspace.brand_id,
          title,
          creative_type: "IMAGE_POST",
          output_format: parsed.data.outputFormat,
          status: "READY",
          created_by_user_id: user.id,
        });
      if (projectError) throw projectError;

      const { error: versionError } = await database
        .from("creative_versions")
        .insert({
          id: versionId,
          project_id: projectId,
          version_number: 1,
          change_type: "INITIAL_GENERATION",
          headline,
          supporting_copy: supportingCopy,
          call_to_action: callToAction,
          caption: parsed.data.postCaption?.trim() || headline,
          hashtags: [],
          final_asset_id: finalAssetId,
          output_asset_ids: [finalAssetId],
          source_asset_ids: [],
          created_by_user_id: user.id,
          generation_metadata: {
            templateProvider: "IMEJIS",
            providerTemplateId: renderResult.providerTemplateId,
            imejisSlots: parsed.data.slots,
            latencyMs: renderResult.latencyMs,
            ...(renderResult.usage ? { usage: renderResult.usage } : {}),
          },
        });
      if (versionError) throw versionError;

      const { error: updateProjectError } = await database
        .from("creative_projects")
        .update({ current_version_id: versionId })
        .eq("id", projectId);
      if (updateProjectError) throw updateProjectError;

      createdProject = {
        id: projectId,
        versionId,
        url: `/app/projects/${projectId}`,
      };
    }

    return NextResponse.json({
      success: true,
      outputUrl: renderResult.outputUrl,
      providerTemplateId: renderResult.providerTemplateId,
      latencyMs: renderResult.latencyMs,
      usage: renderResult.usage ?? null,
      createdProject,
    });
  } catch (error) {
    console.error("admin_imejis_render_failed", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unexpected error calling Imejis renderer.",
      },
      { status: 500 },
    );
  }
}
