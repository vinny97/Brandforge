import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { outputFormats } from "@/lib/domain/types";
import { requireInternalTestWorkspaceAccess } from "@/lib/internal-testing/access";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { renderStoredLayeredTemplate } from "@/lib/templates/stored-layered-templates";
import {
  convertTemplateReferenceToBlueprint,
  saveConvertedBlueprintToSupabase,
} from "@/lib/templates/vision-blueprint-converter";

const convertRequestSchema = z.object({
  templateReferenceId: z.string().uuid("Valid templateReferenceId is required."),
  assetId: z.string().uuid().optional(),
  outputFormat: z.enum(outputFormats).default("INSTAGRAM_PORTRAIT"),
  saveToLibrary: z.boolean().default(true),
  createEditablePost: z.boolean().default(false),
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
    const parsed = convertRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid blueprint conversion request." },
        { status: 400 },
      );
    }

    const startedAt = Date.now();
    const { reference, extraction } = await convertTemplateReferenceToBlueprint({
      templateReferenceId: parsed.data.templateReferenceId,
    });

    const database = createSupabaseAdminClient();
    const { data: brand, error: brandError } = await database
      .from("brands")
      .select("id,name,primary_colour,accent_colour")
      .eq("id", testWorkspace.brand_id)
      .single();
    if (brandError || !brand) {
      throw new Error("Could not load test workspace brand.");
    }

    // Load a real brand asset for the live preview render
    let assetRow: { id: string; storage_path: string } | null = null;
    if (parsed.data.assetId) {
      const { data } = await database
        .from("assets")
        .select("id,storage_path")
        .eq("id", parsed.data.assetId)
        .eq("workspace_id", testWorkspace.workspace_id)
        .maybeSingle();
      assetRow = data;
    }
    if (!assetRow) {
      const { data } = await database
        .from("assets")
        .select("id,storage_path")
        .eq("workspace_id", testWorkspace.workspace_id)
        .eq("brand_id", testWorkspace.brand_id)
        .eq("do_not_use", false)
        .in("source", ["UPLOAD", "WEBSITE_IMPORT", "AI_GENERATED"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      assetRow = data;
    }

    const storage = new SupabaseAssetStorage();
    const assetsMap = new Map<string, Uint8Array>();
    const primaryAssetId = assetRow?.id ?? `ref-asset-${reference.id.slice(0, 8)}`;

    if (assetRow?.storage_path) {
      try {
        const { data: assetBlob } = await database.storage
          .from("brandforge-assets")
          .download(assetRow.storage_path);
        if (assetBlob) {
          assetsMap.set(primaryAssetId, new Uint8Array(await assetBlob.arrayBuffer()));
        }
      } catch {
        // Fallback to reference image if workspace asset missing
      }
    }

    if (assetsMap.size === 0) {
      const { data: refBlob } = await database.storage
        .from("template-references")
        .download(reference.storagePath);
      if (refBlob) {
        assetsMap.set(primaryAssetId, new Uint8Array(await refBlob.arrayBuffer()));
      }
    }

    const documentId = randomUUID();
    const projectId = randomUUID();
    const creativeVersionId = randomUUID();
    const isNight = extraction.renderSchema.variant === "NIGHT";

    const renderedResult = await renderStoredLayeredTemplate({
      templateKey: extraction.templateKey,
      templateVersion: 1,
      renderSchema: extraction.renderSchema,
      format: parsed.data.outputFormat,
      brand: {
        name: brand.name,
        primaryColour: brand.primary_colour || "#EA5837",
        accentColour: brand.accent_colour || "#18181B",
        backgroundColour: isNight ? "#18181B" : "#FAF9F7",
        foregroundColour: isNight ? "#FFFFFF" : "#18181B",
      },
      copy: {
        headline: extraction.sampleCopy.headline,
        supportingText: extraction.sampleCopy.supportingText,
        cta: extraction.sampleCopy.cta,
        badge: extraction.sampleCopy.badge,
      },
      primaryAsset: { id: primaryAssetId, width: 1080, height: 1350 },
      documentId,
      workspaceId: testWorkspace.workspace_id,
      brandId: brand.id,
      projectId,
      creativeVersionId,
      createdBy: user.id,
      assets: assetsMap,
      output: "png",
    });

    let savedTemplate: { templateId: string; templateKey: string } | null = null;
    if (parsed.data.saveToLibrary) {
      savedTemplate = await saveConvertedBlueprintToSupabase({
        extraction,
        templateReferenceId: reference.id,
        status: "APPROVED",
      });
    }

    let createdProject: { id: string; editorUrl: string } | null = null;
    if (parsed.data.createEditablePost) {
      const uploaded = await storage.upload({
        workspaceId: testWorkspace.workspace_id,
        brandId: brand.id,
        projectId,
        assetId: creativeVersionId,
        kind: "final",
        bytes: Buffer.from(renderedResult.rendered.bytes),
        mimeType: "image/png",
        fileName: "v1.png",
      });

      const { error: projectError } = await database
        .from("creative_projects")
        .insert({
          id: projectId,
          workspace_id: testWorkspace.workspace_id,
          brand_id: brand.id,
          title: `${extraction.name} (Blueprint Test)`,
          creative_type: "SINGLE_IMAGE",
          channel: "INSTAGRAM",
          output_format: parsed.data.outputFormat,
          status: "DRAFT",
          created_by_user_id: user.id,
        });

      if (!projectError) {
        const { error: versionError } = await database
          .from("creative_versions")
          .insert({
            id: creativeVersionId,
            project_id: projectId,
            workspace_id: testWorkspace.workspace_id,
            version_number: 1,
            storage_path: uploaded.path,
            mime_type: "image/png",
            width: renderedResult.rendered.width,
            height: renderedResult.rendered.height,
            template_key: extraction.templateKey,
            template_version: 1,
            renderer_version: "sharp-svg-v2",
            is_current: true,
            created_by_user_id: user.id,
          });

        if (!versionError) {
          await database.from("creative_documents").insert({
            id: documentId,
            workspace_id: testWorkspace.workspace_id,
            brand_id: brand.id,
            project_id: projectId,
            base_creative_version_id: creativeVersionId,
            saved_creative_version_id: creativeVersionId,
            schema_version: 1,
            status: "SAVED",
            revision: 0,
            document_json: renderedResult.document,
            document_checksum: renderedResult.documentChecksum,
            visual_checksum: renderedResult.visualChecksum,
            created_by_user_id: user.id,
          });

          createdProject = {
            id: projectId,
            editorUrl: `/app/projects/${projectId}/editor`,
          };
        }
      }
    }

    const previewDataUrl = `data:image/png;base64,${Buffer.from(
      renderedResult.rendered.bytes,
    ).toString("base64")}`;

    return NextResponse.json({
      latencyMs: Date.now() - startedAt,
      reference,
      extraction,
      savedTemplate,
      createdProject,
      previewDataUrl,
      renderDimensions: {
        width: renderedResult.rendered.width,
        height: renderedResult.rendered.height,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Blueprint conversion failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
