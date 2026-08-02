"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { uploadBrandAssetForUser } from "@/lib/assets/upload-service";
import {
  getInternalTestWorkspaceForWorkspace,
  requireInternalTestWorkspaceAccess,
} from "@/lib/internal-testing/access";
import {
  isBrandAssetLibraryCategory,
  type BrandAssetLibraryCategory,
} from "@/lib/assets/library-categories";
import { isWebsiteAssetApprovalEnabled } from "@/lib/config/features";
import { websiteAssetSubjectTags } from "@/lib/business-research/website-assets";
import { BusinessResearchService } from "@/lib/business-research/service";

const websiteAssetClassifications = [
  "product_photo",
  "service_photo",
  "product_screenshot",
  "founder_photo",
  "team_photo",
  "location_photo",
  "packaging_photo",
  "customer_evidence",
  "testimonial_evidence",
  "background",
  "illustration",
  "logo",
  "decorative",
  "unknown",
] as const;

const websiteAssetReviewSchema = z.object({
  candidateId: z.string().uuid(),
  brandId: z.string().uuid(),
  intent: z.enum([
    "approve",
    "reject",
    "prefer",
    "exclude",
    "decorative",
    "classify",
  ]),
  classification: z.enum(websiteAssetClassifications),
});

function assetTypeForClassification(classification: string) {
  if (classification === "logo") return "LOGO";
  if (classification === "product_screenshot") return "SCREENSHOT";
  if (["product_photo", "packaging_photo"].includes(classification))
    return "PRODUCT_IMAGE";
  if (classification === "location_photo") return "LOCATION";
  if (["founder_photo", "team_photo"].includes(classification)) return "TEAM";
  return "WEBSITE_IMAGE";
}

const refreshWebsiteAssetsSchema = z.object({ brandId: z.string().uuid() });

/** Queues a fresh, versioned scan so old research can gain page-aware images. */
export async function refreshWebsiteAssets(formData: FormData) {
  const user = await requireUser();
  const { brandId } = refreshWebsiteAssetsSchema.parse({
    brandId: formData.get("brandId"),
  });
  const database = createSupabaseAdminClient();
  const { data: brand, error } = await database
    .from("brands")
    .select("id,workspace_id,website_url")
    .eq("id", brandId)
    .maybeSingle();
  if (error) throw error;
  if (!brand?.website_url)
    throw new Error(
      "Add a website to this brand before refreshing website images.",
    );
  await requireWorkspaceAccess(user.id, brand.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  await new BusinessResearchService(database).startDeepScan({
    workspaceId: brand.workspace_id,
    brandId: brand.id,
    userId: user.id,
    requestedUrl: brand.website_url,
    forceVersion: "page-aware-website-assets-v1",
  });
  revalidatePath("/app/brand/assets");
  revalidatePath("/app/brand/business-intelligence");
}

async function ownedAsset(assetId: string, brandId: string, userId: string) {
  const database = createSupabaseAdminClient();
  const { data, error } = await database
    .from("assets")
    .select("id,workspace_id,brand_id")
    .eq("id", assetId)
    .eq("brand_id", brandId)
    .single();
  if (error) throw error;
  await requireWorkspaceAccess(userId, data.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const testWorkspace = await getInternalTestWorkspaceForWorkspace(
    data.workspace_id,
  );
  if (testWorkspace)
    await requireInternalTestWorkspaceAccess(userId, testWorkspace.id, {
      write: true,
    });
  return data;
}

export async function updateBrandAssetPreferences(formData: FormData) {
  const user = await requireUser();
  const assetId = String(formData.get("assetId") ?? "");
  const brandId = String(formData.get("brandId") ?? "");
  const doNotUse = formData.get("doNotUse") === "true";
  const isPreferred = formData.get("isPreferred") === "true";
  const approvalStatus = String(formData.get("approvalStatus") ?? "APPROVED");
  if (!["PENDING", "APPROVED", "REJECTED", "ARCHIVED"].includes(approvalStatus))
    throw new Error("Invalid asset approval status.");
  const asset = await ownedAsset(assetId, brandId, user.id);
  const { error } = await createSupabaseAdminClient()
    .from("assets")
    .update({
      is_preferred: doNotUse ? false : isPreferred,
      do_not_use: doNotUse,
      approval_status: approvalStatus,
    })
    .eq("id", asset.id)
    .eq("workspace_id", asset.workspace_id)
    .eq("brand_id", brandId);
  if (error) throw error;
  revalidatePath("/app/brand/assets");
}

export async function uploadBrandAsset(formData: FormData) {
  const user = await requireUser();
  const brandId = String(formData.get("brandId") ?? "");
  const file = formData.get("file");
  if (!(file instanceof File)) throw new Error("Choose an image to upload.");
  const rawCategory = String(formData.get("category") ?? "");
  const category = isBrandAssetLibraryCategory(rawCategory)
    ? rawCategory
    : undefined;
  await uploadBrandAssetForUser({ userId: user.id, brandId, file, category });
  revalidatePath("/app/brand/assets");
  revalidatePath(`/app/brands/${brandId}`);
}

export async function uploadBrandAssets(formData: FormData) {
  const user = await requireUser();
  const brandId = String(formData.get("brandId") ?? "");
  const rawCategory = String(formData.get("category") ?? "");
  if (!isBrandAssetLibraryCategory(rawCategory))
    throw new Error("Choose where these images belong.");
  const category: BrandAssetLibraryCategory = rawCategory;
  const files = formData
    .getAll("files")
    .filter((file): file is File => file instanceof File && file.size > 0)
    .slice(0, 10);
  if (!files.length) throw new Error("Choose at least one image to upload.");
  for (const file of files)
    await uploadBrandAssetForUser({
      userId: user.id,
      brandId,
      file,
      category,
    });
  revalidatePath("/app/brand/assets");
  revalidatePath(`/app/brands/${brandId}`);
}

export async function reviewDiscoveredWebsiteAsset(formData: FormData) {
  if (!isWebsiteAssetApprovalEnabled())
    throw new Error("Website asset approval is not enabled.");
  const user = await requireUser();
  const input = websiteAssetReviewSchema.parse({
    candidateId: formData.get("candidateId"),
    brandId: formData.get("brandId"),
    intent: formData.get("intent"),
    classification: formData.get("classification"),
  });
  const database = createSupabaseAdminClient();
  const { data: candidate, error: candidateError } = await database
    .from("business_research_assets")
    .select(
      "id,workspace_id,brand_id,candidate_url,source_url,candidate_type,approval_status,inferred_asset_type,inferred_subjects,classification,is_preferred,do_not_use,decorative_only,source_fingerprint,width,height,mime_type,file_size_bytes,metadata,imported_asset_id,page_url,page_title,alt_text,nearby_heading,nearby_text,related_product_or_service",
    )
    .eq("id", input.candidateId)
    .eq("brand_id", input.brandId)
    .single();
  if (candidateError) throw candidateError;
  await requireWorkspaceAccess(user.id, candidate.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);

  const reviewedAt = new Date().toISOString();
  if (input.intent === "approve") {
    const candidateMetadata =
      candidate.metadata && typeof candidate.metadata === "object"
        ? (candidate.metadata as Record<string, unknown>)
        : {};
    const mimeType =
      candidate.mime_type ??
      (typeof candidateMetadata.mimeType === "string"
        ? candidateMetadata.mimeType
        : null);
    if (
      !mimeType ||
      !["image/png", "image/jpeg", "image/webp"].includes(mimeType)
    )
      throw new Error(
        "This website image cannot be approved because its file type is unavailable.",
      );
    let importedAssetId = candidate.imported_asset_id as string | null;
    if (!importedAssetId) {
      const existing = candidate.source_fingerprint
        ? await database
            .from("assets")
            .select("id")
            .eq("brand_id", input.brandId)
            .eq("source_fingerprint", candidate.source_fingerprint)
            .maybeSingle()
        : { data: null, error: null };
      if (existing.error) throw existing.error;
      importedAssetId = existing.data?.id ?? randomUUID();
      if (!existing.data) {
        const classification = input.classification;
        const { error: importError } = await database.from("assets").insert({
          id: importedAssetId,
          workspace_id: candidate.workspace_id,
          brand_id: candidate.brand_id,
          type: assetTypeForClassification(classification),
          source: "WEBSITE_IMPORT",
          storage_bucket:
            process.env.SUPABASE_ASSET_BUCKET || "brandforge-assets",
          storage_path: candidate.candidate_url,
          mime_type: mimeType,
          width: candidate.width,
          height: candidate.height,
          file_size_bytes: candidate.file_size_bytes ?? 0,
          approval_status: "APPROVED",
          eligibility_status:
            (candidate.width ?? 0) >= 640 && (candidate.height ?? 0) >= 640
              ? "READY_TO_USE"
              : "NEEDS_REVIEW",
          is_preferred: candidate.is_preferred,
          do_not_use: false,
          source_fingerprint: candidate.source_fingerprint,
          subject_tags: websiteAssetSubjectTags({
            inferredAssetType: classification,
            inferredSubjects:
              (candidate.inferred_subjects as string[] | null) ?? [],
            pageUrl: candidate.page_url ?? candidate.source_url,
            pageTitle: candidate.page_title,
            nearbyHeading: candidate.nearby_heading,
            relatedProductOrService: candidate.related_product_or_service,
          }),
          metadata: {
            ...candidateMetadata,
            classification,
            sourcePageUrl: candidate.page_url ?? candidate.source_url,
            sourcePageTitle: candidate.page_title ?? null,
            sourcePageHeading: candidate.nearby_heading ?? null,
            sourcePageText: candidate.nearby_text ?? null,
            relatedProductOrService:
              candidate.related_product_or_service ?? null,
            sourceProvenance: "FIRECRAWL_CONFIRMED_DOMAIN",
            researchAssetId: candidate.id,
          },
        });
        if (importError) throw importError;
      }
    }
    const { error } = await database
      .from("business_research_assets")
      .update({
        approval_status: "APPROVED",
        classification: input.classification,
        do_not_use: false,
        imported_asset_id: importedAssetId,
        reviewed_by_user_id: user.id,
        reviewed_at: reviewedAt,
      })
      .eq("id", candidate.id)
      .eq("workspace_id", candidate.workspace_id);
    if (error) throw error;
  } else {
    const update =
      input.intent === "reject" || input.intent === "exclude"
        ? {
            approval_status: "REJECTED",
            do_not_use: true,
            is_preferred: false,
          }
        : input.intent === "prefer"
          ? { is_preferred: true, do_not_use: false }
          : input.intent === "decorative"
            ? {
                classification: "decorative",
                decorative_only: true,
                is_preferred: false,
              }
            : {
                classification: input.classification,
                decorative_only: input.classification === "decorative",
              };
    const { error } = await database
      .from("business_research_assets")
      .update({
        ...update,
        reviewed_by_user_id: user.id,
        reviewed_at: reviewedAt,
      })
      .eq("id", candidate.id)
      .eq("workspace_id", candidate.workspace_id);
    if (error) throw error;
  }
  revalidatePath("/app/brand/assets");
}
