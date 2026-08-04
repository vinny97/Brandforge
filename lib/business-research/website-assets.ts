import "server-only";

import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PrivateResearchAsset } from "./private-assets";

type ResearchAssetRow = {
  id: string;
  candidate_url: string;
  candidate_type: string;
};

export type WebsiteAssetImportPlan = {
  type: "SCREENSHOT" | "PRODUCT_IMAGE" | "WEBSITE_IMAGE";
  subjectTags: string[];
  metadata: Record<string, unknown>;
};

function usefulTerms(value?: string | null) {
  return (value ?? "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((term) => term.length >= 3)
    .slice(0, 12);
}

function pathFromPageUrl(value?: string | null) {
  if (!value) return "";
  try {
    return new URL(value).pathname;
  } catch {
    return value;
  }
}

export function websiteAssetSubjectTags(input: {
  inferredAssetType?: string | null;
  inferredSubjects?: string[] | null;
  pageUrl?: string | null;
  pageTitle?: string | null;
  nearbyHeading?: string | null;
  relatedProductOrService?: string | null;
}) {
  const path = pathFromPageUrl(input.pageUrl);
  return [
    ...new Set(
      [
        input.inferredAssetType,
        ...(input.inferredSubjects ?? []),
        ...usefulTerms(path),
        ...usefulTerms(input.pageTitle),
        ...usefulTerms(input.nearbyHeading),
        ...usefulTerms(input.relatedProductOrService),
      ].filter((value): value is string => Boolean(value && value.trim())),
    ),
  ].slice(0, 20);
}

/**
 * Only imports meaningful assets from a verified domain. Decorative elements,
 * icons, avatars, and undersized files stay in the review queue instead.
 */
export function planWebsiteAssetImport(
  asset: PrivateResearchAsset,
): WebsiteAssetImportPlan | null {
  const context = asset.websiteContext;
  if (asset.candidateType !== "IMAGE" || !context) return null;
  if (
    ["decorative", "icon", "logo", "testimonial_avatar"].includes(
      context.inferredAssetType,
    )
  )
    return null;
  if (
    asset.qualityWarning ||
    (asset.width ?? 0) < 600 ||
    (asset.height ?? 0) < 600
  )
    return null;
  const type =
    context.inferredAssetType === "product_screenshot"
      ? "SCREENSHOT"
      : context.inferredAssetType === "product_photo"
        ? "PRODUCT_IMAGE"
        : "WEBSITE_IMAGE";
  return {
    type,
    subjectTags: websiteAssetSubjectTags({
      inferredAssetType: context.inferredAssetType,
      inferredSubjects: context.inferredSubjects,
      pageUrl: context.pageUrl,
      pageTitle: context.pageTitle,
      nearbyHeading: context.nearbyHeading,
      relatedProductOrService: context.relatedProductOrService,
    }),
    metadata: {
      classification: context.inferredAssetType,
      assetRole:
        type === "SCREENSHOT" ? "software_screenshot" : "website_evidence",
      sourcePageUrl: context.pageUrl,
      sourcePageTitle: context.pageTitle ?? null,
      sourcePageHeading: context.nearbyHeading ?? null,
      sourcePageText: context.nearbyText ?? null,
      relatedProductOrService: context.relatedProductOrService ?? null,
      sourceProvenance: "FIRECRAWL_CONFIRMED_DOMAIN",
      websiteAssetAutoImported: true,
    },
  };
}

export async function importEligibleWebsiteAssets(input: {
  database: SupabaseClient;
  workspaceId: string;
  brandId: string;
  assets: PrivateResearchAsset[];
  researchAssets: ResearchAssetRow[];
}) {
  const rowsByCandidate = new Map(
    input.researchAssets.map((row) => [
      `${row.candidate_url}:${row.candidate_type}`,
      row,
    ]),
  );
  const importedAssetIds: string[] = [];
  for (const asset of input.assets) {
    const plan = planWebsiteAssetImport(asset);
    const researchAsset = rowsByCandidate.get(
      `${asset.url}:${asset.candidateType}`,
    );
    if (!plan || !researchAsset) continue;
    const existing = await input.database
      .from("assets")
      .select("id")
      .eq("brand_id", input.brandId)
      .eq("source_fingerprint", asset.sourceFingerprint)
      .maybeSingle();
    if (existing.error) throw existing.error;
    const importedAssetId = existing.data?.id ?? randomUUID();
    if (!existing.data) {
      // Keep auto-imported website media as pending so customers still review
      // before BrandForge treats assets as approved brand library media.
      const { error } = await input.database.from("assets").insert({
        id: importedAssetId,
        workspace_id: input.workspaceId,
        brand_id: input.brandId,
        type: plan.type,
        source: "WEBSITE_IMPORT",
        storage_bucket:
          process.env.SUPABASE_ASSET_BUCKET || "brandforge-assets",
        storage_path: asset.url,
        mime_type: asset.mimeType,
        width: asset.width,
        height: asset.height,
        file_size_bytes: asset.fileSizeBytes,
        approval_status: "PENDING",
        eligibility_status: "NEEDS_REVIEW",
        is_preferred: false,
        do_not_use: false,
        source_fingerprint: asset.sourceFingerprint,
        subject_tags: plan.subjectTags,
        metadata: {
          ...plan.metadata,
          researchAssetId: researchAsset.id,
          approval_state: "proposed",
        },
      });
      if (error) throw error;
    }
    const { error: updateError } = await input.database
      .from("business_research_assets")
      .update({
        approval_status: "PENDING",
        classification: asset.websiteContext?.inferredAssetType ?? null,
        imported_asset_id: importedAssetId,
        do_not_use: false,
      })
      .eq("id", researchAsset.id)
      .eq("workspace_id", input.workspaceId);
    if (updateError) throw updateError;
    importedAssetIds.push(importedAssetId);
  }
  return importedAssetIds;
}
