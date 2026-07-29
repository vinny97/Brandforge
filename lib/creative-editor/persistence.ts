import "server-only";

import { randomUUID } from "node:crypto";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import {
  documentIdentityChecksum,
  visualContentChecksum,
} from "./checksum";
import type { EditableCreativeDocumentV1 } from "./contracts";
import {
  creativeEditBatchSchema,
  type CreativeEditBatch,
} from "./history";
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
  batches: CreativeEditBatch[];
  actorId: string;
}) {
  const document = validateEditableCreativeDocument(input.document);
  if (document.status !== "WORKING")
    throw new Error("Only a working document can be autosaved.");
  if (document.revision !== input.expectedRevision)
    throw new Error("Autosave revision does not match the working document.");
  const batches = input.batches.map((batch) =>
    creativeEditBatchSchema.parse(batch),
  );
  if (!batches.length || batches.length > 25)
    throw new Error("Autosave requires between one and 25 operation batches.");
  const nextRevision = input.expectedRevision + 1;
  const nextDocument = validateEditableCreativeDocument({
    ...document,
    revision: nextRevision,
    updatedBy: input.actorId,
    updatedAt: new Date().toISOString(),
  });
  const { data, error } = await createSupabaseAdminClient().rpc(
    "autosave_editable_creative_document",
    {
      p_document_id: document.id,
      p_expected_revision: input.expectedRevision,
      p_document: nextDocument,
      p_batches: batches,
      p_actor_id: input.actorId,
      p_document_checksum: documentIdentityChecksum(nextDocument),
      p_visual_checksum: visualContentChecksum(nextDocument),
    },
  );
  if (error) {
    if (error.message?.includes("EDITABLE_DOCUMENT_CONFLICT"))
      throw new Error(
        "EDITABLE_DOCUMENT_CONFLICT: reload latest without discarding local operations.",
      );
    throw error;
  }
  const saved = Array.isArray(data) ? data[0] : data;
  if (!saved) throw new Error("Autosave returned no document.");
  return {
    document: validateEditableCreativeDocument(saved.document_json),
    revision: Number(saved.revision),
    duplicate: Boolean(saved.duplicate),
  };
}

async function selectWorkingDocument(projectId: string) {
  const { data, error } = await createSupabaseAdminClient()
    .from("editable_creative_documents")
    .select("document_json")
    .eq("project_id", projectId)
    .eq("status", "WORKING")
    .maybeSingle();
  if (error) throw error;
  return data?.document_json
    ? validateEditableCreativeDocument(data.document_json)
    : null;
}

export async function loadOrCreateWorkingDocument(input: {
  savedDocument: EditableCreativeDocumentV1;
  actorId: string;
}) {
  const saved = validateEditableCreativeDocument(input.savedDocument);
  const existing = await selectWorkingDocument(saved.projectId);
  if (existing) return existing;
  if (saved.status !== "SAVED")
    throw new Error("A working draft must originate from a saved document.");
  const now = new Date().toISOString();
  const working = validateEditableCreativeDocument({
    ...saved,
    id: randomUUID(),
    revision: 0,
    status: "WORKING",
    savedCreativeVersionId: undefined,
    generatedDocumentId: saved.generatedDocumentId,
    parentDocumentId: saved.id,
    createdBy: input.actorId,
    updatedBy: input.actorId,
    createdAt: now,
    updatedAt: now,
  });
  const { error } = await createSupabaseAdminClient()
    .from("editable_creative_documents")
    .insert({
      id: working.id,
      workspace_id: working.workspaceId,
      brand_id: working.brandId,
      project_id: working.projectId,
      base_creative_version_id: working.baseCreativeVersionId,
      saved_creative_version_id: null,
      generated_document_id: working.generatedDocumentId,
      parent_document_id: working.parentDocumentId,
      status: "WORKING",
      schema_version: working.schemaVersion,
      template_id: working.template.id,
      template_version: working.template.version,
      renderer_version: working.rendererVersion,
      width: working.format.width,
      height: working.format.height,
      revision: working.revision,
      document_json: working,
      document_checksum: documentIdentityChecksum(working),
      visual_checksum: visualContentChecksum(working),
      created_by: input.actorId,
      updated_by: input.actorId,
      created_at: now,
      updated_at: now,
    });
  if (!error) return working;
  if (error.code === "23505") {
    const raced = await selectWorkingDocument(saved.projectId);
    if (raced) return raced;
  }
  throw error;
}

export async function loadCreativeEditHistory(documentId: string) {
  const { data, error } = await createSupabaseAdminClient()
    .from("creative_edit_operation_batches")
    .select(
      "id,source,related_batch_id,summary,operations,inverse_operations,resulting_revision,created_at",
    )
    .eq("document_id", documentId)
    .order("resulting_revision", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(100);
  if (error) throw error;
  return (data ?? []).map((batch) =>
    creativeEditBatchSchema.parse({
      id: batch.id,
      source: batch.source,
      ...(batch.related_batch_id
        ? { relatedBatchId: batch.related_batch_id }
        : {}),
      summary: batch.summary,
      operations: batch.operations,
      inverseOperations: batch.inverse_operations,
      resultingRevision: Number(batch.resulting_revision),
      createdAt: batch.created_at,
    }),
  );
}
