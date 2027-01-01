import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { OutputFormat } from "@/lib/domain/types";
import { storedLayeredRenderSchemaV1 } from "@/lib/templates/stored-layered-templates";
import { renderStoredLayeredTemplate } from "@/lib/templates/stored-layered-templates";
import type { VisionBlueprintExtraction } from "@/lib/templates/vision-blueprint-converter";

export type InstagramDerivedTemplate = {
  id: string;
  workspaceId: string;
  brandId: string;
  sourcePostId: string | null;
  templateKey: string;
  name: string;
  family: string;
  description: string | null;
  status: "DRAFT" | "APPROVED" | "ARCHIVED";
  recommendedMode: "EDITABLE_JSON" | "AI_RECREATE";
  qualityScore: number;
  reusabilityScore: number;
  sampleCopy: Record<string, unknown>;
  renderSchema: ReturnType<typeof storedLayeredRenderSchemaV1.parse>;
  analysis: Record<string, unknown>;
};

function slugPart(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
}

export function instagramDerivedTemplateKey(input: {
  handle: string;
  shortcode: string;
}) {
  const handle = slugPart(input.handle) || "brand";
  const shortcode = slugPart(input.shortcode) || Date.now().toString(36);
  return `ig-${handle}-${shortcode}`.slice(0, 80).replace(/-+$/, "");
}

export async function saveInstagramDerivedTemplate(input: {
  database: SupabaseClient;
  workspaceId: string;
  brandId: string;
  sourcePostId: string;
  handle: string;
  shortcode: string;
  sourceUrl?: string | null;
  extraction: VisionBlueprintExtraction;
}): Promise<{
  id: string;
  templateKey: string;
  status: "APPROVED" | "DRAFT";
}> {
  const templateKey = instagramDerivedTemplateKey({
    handle: input.handle,
    shortcode: input.shortcode,
  });
  const status: "APPROVED" | "DRAFT" =
    input.extraction.qualityScore >= 60 &&
    input.extraction.reusabilityScore >= 55
      ? "APPROVED"
      : "DRAFT";
  const now = new Date().toISOString();
  const { data, error } = await input.database
    .from("instagram_derived_templates")
    .upsert(
      {
        workspace_id: input.workspaceId,
        brand_id: input.brandId,
        source_post_id: input.sourcePostId,
        template_key: templateKey,
        name: input.extraction.name,
        family: input.extraction.family,
        description: input.extraction.description,
        status,
        recommended_mode: input.extraction.recommendedMode,
        quality_score: input.extraction.qualityScore,
        reusability_score: input.extraction.reusabilityScore,
        sample_copy: input.extraction.sampleCopy,
        render_schema: input.extraction.renderSchema,
        analysis: {
          source: "instagram_post",
          handle: input.handle,
          shortcode: input.shortcode,
          sourceUrl: input.sourceUrl ?? null,
          recommendedMode: input.extraction.recommendedMode,
          modeRationale: input.extraction.modeRationale,
          supportedPillars: input.extraction.supportedPillars,
          derivedAt: now,
          policy:
            "Abstract layout reused as an original template. Never reuse source imagery, captions, people, logos or claims.",
        },
        updated_at: now,
      },
      { onConflict: "workspace_id,template_key" },
    )
    .select("id,template_key")
    .single();
  if (error || !data) {
    throw new Error(
      `Failed to save Instagram derived template: ${error?.message ?? "unknown error"}`,
    );
  }
  return {
    id: String(data.id),
    templateKey: String(data.template_key),
    status,
  };
}

export async function loadInstagramDerivedTemplate(
  database: SupabaseClient,
  input: {
    workspaceId: string;
    templateKey: string;
    includeDrafts?: boolean;
  },
): Promise<InstagramDerivedTemplate | null> {
  let query = database
    .from("instagram_derived_templates")
    .select(
      "id,workspace_id,brand_id,source_post_id,template_key,name,family,description,status,recommended_mode,quality_score,reusability_score,sample_copy,render_schema,analysis",
    )
    .eq("workspace_id", input.workspaceId)
    .eq("template_key", input.templateKey);
  if (!input.includeDrafts) query = query.eq("status", "APPROVED");
  const { data, error } = await query.maybeSingle();
  if (error || !data) return null;
  return {
    id: String(data.id),
    workspaceId: String(data.workspace_id),
    brandId: String(data.brand_id),
    sourcePostId: data.source_post_id ? String(data.source_post_id) : null,
    templateKey: String(data.template_key),
    name: String(data.name),
    family: String(data.family),
    description: typeof data.description === "string" ? data.description : null,
    status: data.status,
    recommendedMode: data.recommended_mode,
    qualityScore: Number(data.quality_score ?? 0),
    reusabilityScore: Number(data.reusability_score ?? 0),
    sampleCopy:
      data.sample_copy && typeof data.sample_copy === "object"
        ? (data.sample_copy as Record<string, unknown>)
        : {},
    renderSchema: storedLayeredRenderSchemaV1.parse(data.render_schema),
    analysis:
      data.analysis && typeof data.analysis === "object"
        ? (data.analysis as Record<string, unknown>)
        : {},
  };
}

export async function listInstagramDerivedTemplates(
  database: SupabaseClient,
  input: {
    workspaceId: string;
    brandId?: string;
    limit?: number;
  },
): Promise<InstagramDerivedTemplate[]> {
  let query = database
    .from("instagram_derived_templates")
    .select(
      "id,workspace_id,brand_id,source_post_id,template_key,name,family,description,status,recommended_mode,quality_score,reusability_score,sample_copy,render_schema,analysis",
    )
    .eq("workspace_id", input.workspaceId)
    .neq("status", "ARCHIVED")
    .order("created_at", { ascending: false })
    .limit(Math.min(Math.max(input.limit ?? 20, 1), 100));
  if (input.brandId) query = query.eq("brand_id", input.brandId);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    brandId: String(row.brand_id),
    sourcePostId: row.source_post_id ? String(row.source_post_id) : null,
    templateKey: String(row.template_key),
    name: String(row.name),
    family: String(row.family),
    description: typeof row.description === "string" ? row.description : null,
    status: row.status,
    recommendedMode: row.recommended_mode,
    qualityScore: Number(row.quality_score ?? 0),
    reusabilityScore: Number(row.reusability_score ?? 0),
    sampleCopy:
      row.sample_copy && typeof row.sample_copy === "object"
        ? (row.sample_copy as Record<string, unknown>)
        : {},
    renderSchema: storedLayeredRenderSchemaV1.parse(row.render_schema),
    analysis:
      row.analysis && typeof row.analysis === "object"
        ? (row.analysis as Record<string, unknown>)
        : {},
  }));
}

/**
 * Recreates a derived Instagram template with the existing stored_layered
 * Sharp renderer (and returns the editable document for the Fabric editor).
 */
export async function renderInstagramDerivedTemplate(input: {
  database: SupabaseClient;
  workspaceId: string;
  brandId: string;
  templateKey: string;
  format: OutputFormat;
  platform?: "INSTAGRAM" | "FACEBOOK" | "LINKEDIN";
  brand: {
    name: string;
    primaryColour: string;
    accentColour: string;
    backgroundColour: string;
    foregroundColour: string;
  };
  copy: {
    headline: string;
    supportingText?: string;
    cta?: string;
    badge?: string;
  };
  primaryAsset?: { id: string; width: number; height: number };
  logoAsset?: { id: string; width: number; height: number };
  assets: Map<string, Uint8Array>;
  documentId: string;
  projectId: string;
  creativeVersionId: string;
  createdBy: string;
  output?: "png" | "jpeg";
}) {
  const template = await loadInstagramDerivedTemplate(input.database, {
    workspaceId: input.workspaceId,
    templateKey: input.templateKey,
  });
  if (!template) {
    throw new Error(
      `Instagram derived template "${input.templateKey}" was not found or is not approved.`,
    );
  }
  return {
    template,
    result: await renderStoredLayeredTemplate({
      templateKey: template.templateKey,
      templateVersion: 1,
      renderSchema: template.renderSchema,
      format: input.format,
      platform: input.platform,
      brand: input.brand,
      copy: input.copy,
      primaryAsset: input.primaryAsset,
      logoAsset: input.logoAsset,
      assets: input.assets,
      documentId: input.documentId,
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      projectId: input.projectId,
      creativeVersionId: input.creativeVersionId,
      createdBy: input.createdBy,
      output: input.output,
    }),
  };
}
