import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import {
  documentIdentityChecksum,
  visualContentChecksum,
} from "./checksum";
import type { EditableCreativeDocumentV1 } from "./contracts";
import {
  validateEditableCreativeDocument,
  validateEditableDocumentAssets,
  validateDocumentBrandSnapshot,
} from "./validation";

export type GeneratedCreativeVersionInsert = {
  id: string;
  projectId: string;
  versionNumber: number;
  changeType: string;
  parentVersionId?: string | null;
  headline: string;
  supportingCopy?: string | null;
  callToAction: string;
  caption: string;
  hashtags: string[];
  creativeBrief: Record<string, unknown>;
  templateKey: string;
  renderOptions?: Record<string, unknown>;
  sourceImageAssetId?: string | null;
  sourceAssetIds: string[];
  finalAssetId: string;
  outputAssetIds: string[];
  recipeKey?: string | null;
  generationProvider?: string | null;
  textModel?: string | null;
  imageModel?: string | null;
  copyPrompt?: string | null;
  imagePrompt?: string | null;
  generationMetadata?: Record<string, unknown>;
  negativeConstraints?: string[];
  promptTemplateVersion?: string | null;
  promptHash?: string | null;
  outputSchemaVersion?: string | null;
  createdBy: string;
};

export async function persistGeneratedCreativeVersionWithDocument(input: {
  version: GeneratedCreativeVersionInsert;
  document: EditableCreativeDocumentV1;
}) {
  const document = validateEditableCreativeDocument(input.document);
  if (
    document.status !== "SAVED" ||
    document.baseCreativeVersionId !== input.version.id ||
    document.savedCreativeVersionId !== input.version.id ||
    document.generatedDocumentId !== document.id ||
    document.projectId !== input.version.projectId
  )
    throw new Error(
      "Generated document identity must match its immutable creative version.",
    );
  const database = createSupabaseAdminClient();
  const [
    { data: assets, error: assetError },
    { data: brand, error: brandError },
  ] = await Promise.all([
    database
      .from("assets")
      .select(
        "id,workspace_id,brand_id,approval_status,eligibility_status,do_not_use",
      )
      .in("id", document.sourceAssetIds),
    database
      .from("brands")
      .select(
        "id,workspace_id,name,primary_colour,accent_colour,dark_background_colour,light_background_colour",
      )
      .eq("id", document.brandId)
      .eq("workspace_id", document.workspaceId)
      .single(),
  ]);
  if (assetError) throw assetError;
  if (brandError) throw brandError;
  validateDocumentBrandSnapshot({
    document,
    brand: {
      id: brand.id,
      workspaceId: brand.workspace_id,
      name: brand.name,
      primaryColour: brand.primary_colour,
      accentColour: brand.accent_colour,
      backgroundColour: brand.dark_background_colour,
      foregroundColour: brand.light_background_colour,
    },
  });
  validateEditableDocumentAssets({
    document,
    workspaceId: document.workspaceId,
    brandId: document.brandId,
    assets: (assets ?? []).map((asset) => ({
      id: asset.id,
      workspaceId: asset.workspace_id,
      brandId: asset.brand_id,
      approvalStatus: asset.approval_status,
      eligibilityStatus: asset.eligibility_status,
      doNotUse: asset.do_not_use,
    })),
  });
  const { data, error } = await database.rpc(
    "create_creative_version_with_generated_document",
    {
      p_version: input.version,
      p_document: document,
      p_document_checksum: documentIdentityChecksum(document),
      p_visual_checksum: visualContentChecksum(document),
    },
  );
  if (error) throw error;
  const created = Array.isArray(data) ? data[0] : data;
  if (
    !created ||
    created.creative_version_id !== input.version.id ||
    created.editable_document_id !== document.id
  )
    throw new Error(
      "Creative version and generated document transaction returned an invalid result.",
    );
  return {
    creativeVersionId: created.creative_version_id as string,
    editableDocumentId: created.editable_document_id as string,
  };
}

export async function autosaveWorkingDocument(input: {
  document: EditableCreativeDocumentV1;
  expectedRevision: number;
}) {
  const document = validateEditableCreativeDocument(input.document);
  if (document.status !== "WORKING")
    throw new Error("Only a working document can be autosaved.");
  const nextRevision = input.expectedRevision + 1;
  const nextDocument = {
    ...document,
    revision: nextRevision,
    updatedAt: new Date().toISOString(),
  };
  const { data, error } = await createSupabaseAdminClient()
    .from("editable_creative_documents")
    .update({
      revision: nextRevision,
      document_json: nextDocument,
      document_checksum: documentIdentityChecksum(nextDocument),
      visual_checksum: visualContentChecksum(nextDocument),
    })
    .eq("id", document.id)
    .eq("status", "WORKING")
    .eq("revision", input.expectedRevision)
    .select("revision")
    .maybeSingle();
  if (error) throw error;
  if (!data)
    throw new Error(
      "EDITABLE_DOCUMENT_CONFLICT: reload or save as another version.",
    );
  return { document: nextDocument, revision: data.revision as number };
}
