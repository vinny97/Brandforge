import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  recreateAdFromReference,
  recreateFromSupabaseTemplateReference,
} from "@/lib/studio/ai-reference-recreate";
import { renderStaticAdWithPlaywright } from "@/lib/studio/playwright-ad-renderer";
import type { StaticAdLayoutKey } from "@/lib/studio/templates";

const renderStaticRequestSchema = z.object({
  workspaceId: z.string().uuid(),
  mode: z.enum(["playwright_html", "ai_reference_recreate"]).default("playwright_html"),
  layoutKey: z
    .enum([
      "us_vs_them",
      "product_callouts",
      "review_card",
      "stat_hero",
      "before_after",
      "founder_note",
    ])
    .default("product_callouts"),
  aspectRatio: z.enum(["4:5", "9:16"]).default("4:5"),
  templateName: z.string().trim().min(1).max(120).default("Studio Static Ad"),
  templatePreviewUrl: z.string().trim().optional(),
  templateReferenceId: z.string().uuid().optional(),
  assetId: z.string().uuid().optional(),
  badge: z.string().trim().max(80).default(""),
  headline: z.string().trim().min(1).max(180),
  subheadline: z.string().trim().max(260).default(""),
  bullets: z.array(z.string().trim().max(120)).max(6).default([]),
  cta: z.string().trim().max(60).default(""),
  accentColor: z.string().trim().max(20).optional(),
  primaryColor: z.string().trim().max(20).optional(),
  extraDirection: z.string().trim().max(500).optional(),
  saveToLibrary: z.boolean().default(true),
});

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const parsed = renderStaticRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid Studio render request." },
        { status: 400 },
      );
    }

    const input = parsed.data;
    const database = createSupabaseAdminClient();

    // Verify active workspace membership
    const { data: membership } = await database
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", input.workspaceId)
      .eq("user_id", user.id)
      .eq("status", "ACTIVE")
      .maybeSingle();

    if (!membership) {
      return NextResponse.json({ error: "Workspace access denied." }, { status: 403 });
    }

    const { data: brand, error: brandError } = await database
      .from("brands")
      .select("id,name,primary_colour,accent_colour")
      .eq("workspace_id", input.workspaceId)
      .order("created_at", { ascending: true })
      .limit(1)
      .single();

    if (brandError || !brand) {
      return NextResponse.json({ error: "Brand not found for workspace." }, { status: 404 });
    }

    // Load brand photo from Supabase assets
    let assetRow: { id: string; storage_path: string; mime_type: string | null } | null = null;
    if (input.assetId) {
      const { data } = await database
        .from("assets")
        .select("id,storage_path,mime_type")
        .eq("id", input.assetId)
        .eq("workspace_id", input.workspaceId)
        .maybeSingle();
      assetRow = data;
    }
    if (!assetRow) {
      const { data } = await database
        .from("assets")
        .select("id,storage_path,mime_type")
        .eq("workspace_id", input.workspaceId)
        .eq("brand_id", brand.id)
        .eq("do_not_use", false)
        .in("source", ["UPLOAD", "WEBSITE_IMPORT", "AI_GENERATED"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      assetRow = data;
    }

    let brandPhotoBytes: Buffer | null = null;
    let brandPhotoMime = "image/jpeg";
    if (assetRow?.storage_path) {
      const { data: blob } = await database.storage
        .from("brandforge-assets")
        .download(assetRow.storage_path);
      if (blob) {
        brandPhotoBytes = Buffer.from(await blob.arrayBuffer());
        brandPhotoMime = assetRow.mime_type || "image/jpeg";
      }
    }

    const primaryColor = input.primaryColor || brand.primary_colour || "#18181B";
    const accentColor = input.accentColor || brand.accent_colour || "#EA5837";

    let outputBytes: Buffer;
    let outputMime = "image/png";
    let width = 1080;
    let height = input.aspectRatio === "9:16" ? 1920 : 1350;
    let engineUsed: string;
    let latencyMs: number;

    if (input.mode === "ai_reference_recreate") {
      if (!brandPhotoBytes) {
        return NextResponse.json(
          { error: "Upload or import at least one real business photo before running AI Reference Recreate." },
          { status: 400 },
        );
      }

      if (input.templateReferenceId) {
        const res = await recreateFromSupabaseTemplateReference({
          templateReferenceId: input.templateReferenceId,
          brandPhotoBytes,
          brandPhotoMimeType: brandPhotoMime,
          brandName: brand.name,
          headline: input.headline,
          subheadline: input.subheadline || undefined,
          cta: input.cta || undefined,
          badge: input.badge || undefined,
          primaryColor,
          accentColor,
          aspectRatio: input.aspectRatio,
          extraDirection: input.extraDirection,
        });
        outputBytes = res.bytes;
        outputMime = res.mimeType;
        width = res.width;
        height = res.height;
        engineUsed = `ai-reference-recreate:${res.modelUsed}`;
        latencyMs = res.latencyMs;
      } else {
        // Use the Studio template's preview image (or rendered HTML reference) as Image 1
        let refBytes: Buffer | null = null;
        if (input.templatePreviewUrl && input.templatePreviewUrl.startsWith("/")) {
          const localPath = path.join(
            process.cwd(),
            "public",
            input.templatePreviewUrl.replace(/^\/+/, ""),
          );
          if (existsSync(localPath)) {
            refBytes = readFileSync(localPath);
          }
        }
        if (!refBytes) {
          const htmlRef = await renderStaticAdWithPlaywright({
            layoutKey: input.layoutKey as StaticAdLayoutKey,
            aspectRatio: input.aspectRatio,
            brandName: brand.name,
            badge: input.badge,
            headline: input.headline,
            subheadline: input.subheadline,
            bullets: input.bullets,
            cta: input.cta,
            accentColor,
            primaryColor,
            photoDataUri: `data:${brandPhotoMime};base64,${brandPhotoBytes.toString("base64")}`,
          });
          refBytes = htmlRef.bytes;
        }

        const res = await recreateAdFromReference({
          referenceAdBytes: refBytes,
          brandPhotoBytes,
          brandPhotoMimeType: brandPhotoMime,
          brandName: brand.name,
          headline: input.headline,
          subheadline: input.subheadline || undefined,
          cta: input.cta || undefined,
          badge: input.badge || undefined,
          primaryColor,
          accentColor,
          aspectRatio: input.aspectRatio,
          extraDirection: input.extraDirection,
        });
        outputBytes = res.bytes;
        outputMime = res.mimeType;
        width = res.width;
        height = res.height;
        engineUsed = `ai-reference-recreate:${res.modelUsed}`;
        latencyMs = res.latencyMs;
      }
    } else {
      const photoDataUri = brandPhotoBytes
        ? `data:${brandPhotoMime};base64,${brandPhotoBytes.toString("base64")}`
        : input.templatePreviewUrl || null;

      const res = await renderStaticAdWithPlaywright({
        layoutKey: input.layoutKey as StaticAdLayoutKey,
        aspectRatio: input.aspectRatio,
        brandName: brand.name,
        badge: input.badge,
        headline: input.headline,
        subheadline: input.subheadline,
        bullets: input.bullets,
        cta: input.cta,
        accentColor,
        primaryColor,
        photoDataUri,
      });
      outputBytes = res.bytes;
      outputMime = res.mimeType;
      width = res.width;
      height = res.height;
      engineUsed = res.engine;
      latencyMs = res.latencyMs;
    }

    let createdProject: { id: string; libraryUrl: string } | null = null;
    if (input.saveToLibrary) {
      const projectId = randomUUID();
      const versionId = randomUUID();
      const finalAssetId = randomUUID();
      const extension = outputMime.includes("jpeg") ? ".jpg" : ".png";
      const storage = new SupabaseAssetStorage();
      const uploaded = await storage.upload({
        workspaceId: input.workspaceId,
        brandId: brand.id,
        projectId,
        assetId: finalAssetId,
        kind: "final",
        bytes: outputBytes,
        mimeType: outputMime,
        fileName: extension,
      });

      const { error: assetErr } = await database.from("assets").insert({
        id: finalAssetId,
        workspace_id: input.workspaceId,
        brand_id: brand.id,
        type: "FINAL_CREATIVE",
        source: "RENDERED",
        storage_bucket: uploaded.bucket,
        storage_path: uploaded.path,
        mime_type: outputMime,
        width,
        height,
        file_size_bytes: outputBytes.byteLength,
        approval_status: "APPROVED",
        eligibility_status: "READY_TO_USE",
        metadata: {
          studioMode: input.mode,
          engine: engineUsed,
          layoutKey: input.layoutKey,
          templateReferenceId: input.templateReferenceId ?? null,
        },
      });
      if (assetErr) throw assetErr;

      const outputFormat =
        input.aspectRatio === "9:16" ? "INSTAGRAM_STORY" : "INSTAGRAM_PORTRAIT";

      const { error: projErr } = await database.from("creative_projects").insert({
        id: projectId,
        workspace_id: input.workspaceId,
        brand_id: brand.id,
        title: `${input.templateName} — ${input.headline.slice(0, 64)}`,
        objective: "PRODUCT_PROMO",
        creative_type: "IMAGE_POST",
        output_format: outputFormat,
        status: "READY",
        created_by_user_id: user.id,
      });
      if (projErr) throw projErr;

      const { error: verErr } = await database.from("creative_versions").insert({
        id: versionId,
        project_id: projectId,
        version_number: 1,
        change_type: "INITIAL_GENERATION",
        headline: input.headline,
        supporting_copy: input.subheadline,
        call_to_action: input.cta || "Learn more",
        caption: [input.headline, input.subheadline].filter(Boolean).join("\n\n"),
        hashtags: [],
        creative_brief: { summary: `${input.templateName} (${engineUsed})` },
        template_key: "product-spotlight",
        final_asset_id: finalAssetId,
        output_asset_ids: [finalAssetId],
        source_asset_ids: assetRow ? [assetRow.id] : [],
        created_by_user_id: user.id,
        generation_metadata: {
          studioMode: input.mode,
          engine: engineUsed,
          layoutKey: input.layoutKey,
          templateReferenceId: input.templateReferenceId ?? null,
          latencyMs,
        },
      });
      if (verErr) throw verErr;

      await database
        .from("creative_projects")
        .update({ current_version_id: versionId })
        .eq("id", projectId);

      createdProject = {
        id: projectId,
        libraryUrl: `/app/library?projectId=${projectId}`,
      };
    }

    return NextResponse.json({
      engineUsed,
      latencyMs,
      width,
      height,
      createdProject,
      previewDataUrl: `data:${outputMime};base64,${outputBytes.toString("base64")}`,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Studio static ad render failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
