import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import sharp from "sharp";

import { requireUser } from "@/lib/auth/require-user";
import { outputFormats, type OutputFormat } from "@/lib/domain/types";
import { requireInternalTestAdmin } from "@/lib/internal-testing/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  renderStoredLayeredTemplate,
  storedLayeredRenderSchemaV1,
} from "@/lib/templates/stored-layered-templates";

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireUser();
    await requireInternalTestAdmin(user.id);
    const { id } = await context.params;
    const requestedFormat = new URL(request.url).searchParams.get("format");
    const format: OutputFormat = outputFormats.includes(
      requestedFormat as OutputFormat,
    )
      ? (requestedFormat as OutputFormat)
      : "INSTAGRAM_PORTRAIT";

    const database = createSupabaseAdminClient();
    const { data: template, error: templateError } = await database
      .from("instagram_derived_templates")
      .select(
        "id,workspace_id,brand_id,source_post_id,template_key,name,description,status,recommended_mode,quality_score,reusability_score,sample_copy,render_schema,analysis,created_at,updated_at",
      )
      .eq("id", id)
      .maybeSingle();
    if (templateError) throw templateError;
    if (!template) {
      return NextResponse.json(
        { error: "Instagram template was not found." },
        { status: 404 },
      );
    }

    const schema = storedLayeredRenderSchemaV1.parse(template.render_schema);
    const [{ data: brand }, { data: sourcePost }] = await Promise.all([
      database
        .from("brands")
        .select(
          "name,primary_colour,accent_colour,light_background_colour,dark_background_colour",
        )
        .eq("id", template.brand_id)
        .maybeSingle(),
      template.source_post_id
        ? database
            .from("instagram_posts")
            .select(
              "media_storage_path,media_width,media_height,media_mime_type",
            )
            .eq("id", template.source_post_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const assets = new Map<string, Uint8Array>();
    const primaryAssetId = `preview-primary-${template.id.slice(0, 8)}`;
    let primaryAsset = {
      id: primaryAssetId,
      width: sourcePost?.media_width ?? 1080,
      height: sourcePost?.media_height ?? 1350,
    };
    if (sourcePost?.media_storage_path) {
      const { data: blob } = await database.storage
        .from("instagram-media")
        .download(sourcePost.media_storage_path);
      if (blob) {
        const bytes = Buffer.from(await blob.arrayBuffer());
        const metadata = await sharp(bytes).metadata().catch(() => null);
        assets.set(primaryAssetId, new Uint8Array(bytes));
        primaryAsset = {
          id: primaryAssetId,
          width: metadata?.width ?? primaryAsset.width,
          height: metadata?.height ?? primaryAsset.height,
        };
      }
    }
    if (!assets.size) {
      // Derived templates can require a photo slot; render a neutral preview
      // surface so admins can still inspect the layout and typography.
      const placeholder = await sharp({
        create: {
          width: 1080,
          height: 1350,
          channels: 3,
          background: brand?.primary_colour || "#E4DED5",
        },
      })
        .png()
        .toBuffer();
      assets.set(primaryAssetId, new Uint8Array(placeholder));
    }

    const sampleCopy = record(template.sample_copy);
    const isNight = schema.variant === "NIGHT";
    const backgroundColour = isNight
      ? brand?.dark_background_colour || "#18181B"
      : brand?.light_background_colour || "#FAF9F7";
    const foregroundColour = isNight
      ? "#FFFFFF"
      : brand?.dark_background_colour || "#18181B";
    const rendered = await renderStoredLayeredTemplate({
      templateKey: template.template_key,
      templateVersion: 1,
      renderSchema: schema,
      format,
      brand: {
        name: brand?.name || "Brand",
        primaryColour: brand?.primary_colour || "#EA5837",
        accentColour: brand?.accent_colour || "#18181B",
        backgroundColour,
        foregroundColour,
      },
      copy: {
        headline:
          text(sampleCopy.headline) ||
          (template.name ? String(template.name) : "Template preview"),
        supportingText:
          text(sampleCopy.supportingText) ||
          (template.description ? String(template.description) : ""),
        cta: text(sampleCopy.cta) || "Learn more",
        badge: text(sampleCopy.badge),
      },
      primaryAsset,
      documentId: randomUUID(),
      workspaceId: template.workspace_id,
      brandId: template.brand_id,
      projectId: randomUUID(),
      creativeVersionId: randomUUID(),
      createdBy: user.id,
      assets,
      output: "png",
    });

    return new NextResponse(Buffer.from(rendered.rendered.bytes), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, max-age=60",
      },
    });
  } catch (error) {
    console.error("Instagram template preview failed", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not render Instagram template preview.",
      },
      { status: 500 },
    );
  }
}
