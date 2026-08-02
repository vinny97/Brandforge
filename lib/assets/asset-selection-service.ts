import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  selectAssetsForRequest,
  type AssetPolicyRecord,
  type AssetSelectionDecisionCode,
  type AssetSelectionReasonCode,
  type AssetSourceType,
} from "./asset-policy";

export type AssetSelectionRequest = {
  workspaceId: string;
  brandId: string;
  requestedFormat: string;
  requiredImageCount: number;
  preferredAspectRatios?: string[];
  allowedSourceTypes?: AssetSourceType[];
  requiredTags?: string[];
  relevanceTags?: string[];
  requestedPostType?: string;
  requireRelevantAsset?: boolean;
  recentAssetIds?: string[];
  allowFlexibleAspectRatio?: boolean;
};

export type AssetSelectionResult = {
  assets: AssetPolicyRecord[];
  fallback: "NONE" | "USER_INPUT_REQUIRED";
  reasonCodes: AssetSelectionReasonCode[];
  selectionReasonCodes: AssetSelectionDecisionCode[];
  excluded: Array<{ assetId: string; reasonCode: AssetSelectionReasonCode }>;
};

const defaultSourceTypes: AssetSourceType[] = [
  "CUSTOMER_UPLOAD",
  "WEBSITE",
  "BRAND_LIBRARY",
  "PRODUCT",
  "SCREENSHOT",
];

export class AssetSelectionService {
  async select(input: AssetSelectionRequest): Promise<AssetSelectionResult> {
    const database = createSupabaseAdminClient();
    const { data: brand, error: brandError } = await database
      .from("brands")
      .select("id")
      .eq("id", input.brandId)
      .eq("workspace_id", input.workspaceId)
      .maybeSingle();
    if (brandError) throw brandError;
    if (!brand)
      return {
        assets: [],
        fallback: "USER_INPUT_REQUIRED",
        reasonCodes: ["ASSET_CROSS_TENANT"],
        selectionReasonCodes: ["USER_INPUT_REQUIRED"],
        excluded: [],
      };

    const { data, error } = await database
      .from("assets")
      .select(
        "id,workspace_id,brand_id,source,type,mime_type,width,height,approval_status,eligibility_status,is_preferred,do_not_use,subject_tags,source_fingerprint,created_at,metadata",
      )
      .eq("workspace_id", input.workspaceId)
      .eq("brand_id", input.brandId);
    if (error) throw error;
    const result = selectAssetsForRequest((data ?? []) as AssetPolicyRecord[], {
      minimumWidth: 600,
      minimumHeight: 600,
      preferredAspectRatios: input.preferredAspectRatios ?? [],
      allowedSourceTypes: input.allowedSourceTypes ?? defaultSourceTypes,
      requiredTags: input.requiredTags,
      relevanceTags: input.relevanceTags,
      requestedPostType: input.requestedPostType,
      requireRelevantAsset: input.requireRelevantAsset,
      recentAssetIds: input.recentAssetIds,
      allowFlexibleAspectRatio: input.allowFlexibleAspectRatio,
      requiredImageCount: input.requiredImageCount,
    });
    return result;
  }
}
