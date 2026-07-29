import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  PolicyEnforcedReferencePreparer,
  type ReferenceAssetRecord,
} from "../references/reference-preparer";

type SupabaseReferenceRow = {
  id: string;
  workspace_id: string;
  brand_id: string | null;
  approval_status: ReferenceAssetRecord["approvalStatus"];
  eligibility_status: ReferenceAssetRecord["eligibilityStatus"];
  do_not_use: boolean;
  mime_type: string;
  storage_bucket: string | null;
  storage_path: string | null;
};

export function createSupabaseRiverflowReferencePreparer(context: {
  workspaceId: string;
  brandId: string;
}) {
  const database = createSupabaseAdminClient();
  return new PolicyEnforcedReferencePreparer(context, {
    async resolveAsset(assetId) {
      const { data, error } = await database
        .from("assets")
        .select(
          "id,workspace_id,brand_id,approval_status,eligibility_status,do_not_use,mime_type,storage_bucket,storage_path",
        )
        .eq("id", assetId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const asset = data as SupabaseReferenceRow;
      return {
        id: asset.id,
        workspaceId: asset.workspace_id,
        brandId: asset.brand_id,
        approvalStatus: asset.approval_status,
        eligibilityStatus: asset.eligibility_status,
        doNotUse: asset.do_not_use,
        mimeType: asset.mime_type,
        storageBucket: asset.storage_bucket,
        storagePath: asset.storage_path,
      };
    },
    async createSignedUrl({ bucket, path, expiresInSeconds }) {
      const { data, error } = await database.storage
        .from(bucket)
        .createSignedUrl(path, expiresInSeconds);
      if (error || !data?.signedUrl)
        throw error ?? new Error("SIGNED_URL_FAILED");
      return data.signedUrl;
    },
  });
}
