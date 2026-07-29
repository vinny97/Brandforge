import { NextResponse } from "next/server";

import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import {
  isCreativeEditorEnabled,
  isCreativeEditorVersionHistoryEnabled,
} from "@/lib/config/features";
import { validateEditableCreativeDocument } from "@/lib/creative-editor/validation";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(
  _request: Request,
  context: { params: Promise<{ versionId: string }> },
) {
  if (!isCreativeEditorEnabled() || !isCreativeEditorVersionHistoryEnabled())
    return NextResponse.json(
      { error: "EDITOR_VERSION_HISTORY_DISABLED" },
      { status: 404 },
    );
  const user = await requireUser();
  const { versionId } = await context.params;
  const database = createSupabaseAdminClient();
  const { data: row, error } = await database
    .from("editable_creative_documents")
    .select("workspace_id,brand_id,project_id,document_json")
    .eq("saved_creative_version_id", versionId)
    .eq("status", "SAVED")
    .maybeSingle();
  if (error) throw error;
  if (!row)
    return NextResponse.json(
      { error: "EDITOR_SAVED_DOCUMENT_NOT_FOUND" },
      { status: 404 },
    );
  await requireWorkspaceAccess(user.id, row.workspace_id);
  const document = validateEditableCreativeDocument(row.document_json);
  if (
    document.workspaceId !== row.workspace_id ||
    document.brandId !== row.brand_id ||
    document.projectId !== row.project_id ||
    document.savedCreativeVersionId !== versionId
  )
    return NextResponse.json(
      { error: "EDITOR_SAVED_DOCUMENT_INVALID" },
      { status: 422 },
    );
  const { data: assets, error: assetError } = document.sourceAssetIds.length
    ? await database
        .from("assets")
        .select(
          "id,workspace_id,brand_id,storage_path,width,height,approval_status,eligibility_status,do_not_use",
        )
        .in("id", document.sourceAssetIds)
        .eq("workspace_id", row.workspace_id)
        .eq("brand_id", row.brand_id)
    : { data: [], error: null };
  if (assetError) throw assetError;
  if (
    (assets ?? []).length !== document.sourceAssetIds.length ||
    (assets ?? []).some(
      (asset) =>
        asset.approval_status !== "APPROVED" ||
        asset.eligibility_status !== "READY_TO_USE" ||
        asset.do_not_use,
    )
  )
    return NextResponse.json(
      { error: "EDITOR_ASSET_UNAVAILABLE" },
      { status: 422 },
    );
  const storage = new SupabaseAssetStorage();
  const previews = await Promise.all(
    (assets ?? []).map(async (asset) => [
      asset.id,
      {
        url: await storage.createSignedUrl({
          path: asset.storage_path,
          expiresIn: 900,
        }),
        width: asset.width,
        height: asset.height,
      },
    ]),
  );
  return NextResponse.json({
    document,
    assetPreviews: Object.fromEntries(previews),
  });
}
