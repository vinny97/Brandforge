import "server-only";

import { randomUUID } from "node:crypto";

import { getServerEnvironment } from "@/lib/config/env";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import { documentIdentityChecksum, visualContentChecksum } from "./checksum";
import type { EditableCreativeDocumentV1 } from "./contracts";
import { recordCreativeEditLearning } from "./edit-learning";
import { creativeEditorSaveIdempotencyKey } from "./save-idempotency";
import {
  editorSaveQaUserMessage,
  runEditorSaveQa,
  type EditorSaveQaResult,
} from "./save-qa";
import {
  editableDocumentToSharpRenderSpec,
  renderSharpCreativeSpec,
} from "./sharp-render-spec";
import {
  validateEditableCreativeDocument,
  validateEditableDocumentAssets,
  validateDocumentBrandSnapshot,
} from "./validation";

export class CreativeEditorSaveError extends Error {
  constructor(
    readonly code:
      | "EDITOR_SAVE_CONFLICT"
      | "EDITOR_SAVE_IN_PROGRESS"
      | "EDITOR_SAVE_QA_FAILED"
      | "EDITOR_SAVE_FAILED",
    message: string,
    readonly qa?: EditorSaveQaResult,
  ) {
    super(message);
  }
}

type SaveJob = {
  id: string;
  status: "RESERVED" | "PROCESSING" | "COMPLETED" | "FAILED";
  creative_version_id: string;
  saved_document_id: string;
  final_asset_id: string;
  working_document_id: string;
  updated_at: string;
};

function textValue(
  document: EditableCreativeDocumentV1,
  role: "HEADLINE" | "BODY_TEXT" | "CTA",
) {
  const layer = document.layers.find(
    (candidate) => candidate.type === "TEXT" && candidate.semanticRole === role,
  );
  return layer?.type === "TEXT" ? layer.text.value : "";
}

async function completedSaveResult(job: SaveJob) {
  const database = createSupabaseAdminClient();
  const [versionResult, workingResult] = await Promise.all([
    database
      .from("creative_versions")
      .select("id,version_number,final_asset_id")
      .eq("id", job.creative_version_id)
      .single(),
    database
      .from("editable_creative_documents")
      .select("document_json")
      .eq("id", job.working_document_id)
      .maybeSingle(),
  ]);
  if (versionResult.error) throw versionResult.error;
  const version = versionResult.data;
  const { data: asset, error: assetError } = await database
    .from("assets")
    .select("storage_path")
    .eq("id", version.final_asset_id)
    .single();
  if (assetError) throw assetError;
  return {
    creativeVersionId: version.id as string,
    savedDocumentId: job.saved_document_id,
    finalAssetId: version.final_asset_id as string,
    versionNumber: Number(version.version_number),
    ...(workingResult.data?.document_json
      ? {
          workingDocument: validateEditableCreativeDocument(
            workingResult.data.document_json,
          ),
        }
      : {}),
    previewUrl: await new SupabaseAssetStorage()
      .createSignedUrl({
        path: asset.storage_path,
        expiresIn: 900,
      })
      .catch(() => null),
    duplicate: true,
  };
}

async function reserveSaveJob(input: {
  idempotencyKey: string;
  document: EditableCreativeDocumentV1;
  actorId: string;
  operationSummary: string;
}) {
  const database = createSupabaseAdminClient();
  const existingResult = await database
    .from("creative_editor_save_jobs")
    .select(
      "id,status,creative_version_id,saved_document_id,final_asset_id,working_document_id,updated_at",
    )
    .eq("idempotency_key", input.idempotencyKey)
    .maybeSingle();
  if (existingResult.error) throw existingResult.error;
  let existing = existingResult.data as SaveJob | null;
  if (!existing) {
    const ids = {
      id: randomUUID(),
      creativeVersionId: randomUUID(),
      savedDocumentId: randomUUID(),
      finalAssetId: randomUUID(),
    };
    const inserted = await database
      .from("creative_editor_save_jobs")
      .insert({
        id: ids.id,
        idempotency_key: input.idempotencyKey,
        workspace_id: input.document.workspaceId,
        brand_id: input.document.brandId,
        project_id: input.document.projectId,
        working_document_id: input.document.id,
        expected_revision: input.document.revision,
        visual_checksum: visualContentChecksum(input.document),
        status: "PROCESSING",
        creative_version_id: ids.creativeVersionId,
        saved_document_id: ids.savedDocumentId,
        final_asset_id: ids.finalAssetId,
        operation_summary: input.operationSummary,
        created_by: input.actorId,
      })
      .select(
        "id,status,creative_version_id,saved_document_id,final_asset_id,working_document_id,updated_at",
      )
      .maybeSingle();
    if (!inserted.error && inserted.data) return inserted.data as SaveJob;
    if (inserted.error?.code !== "23505") throw inserted.error;
    const raced = await database
      .from("creative_editor_save_jobs")
      .select(
        "id,status,creative_version_id,saved_document_id,final_asset_id,working_document_id,updated_at",
      )
      .eq("idempotency_key", input.idempotencyKey)
      .single();
    if (raced.error) throw raced.error;
    existing = raced.data as SaveJob;
  }
  if (existing.status === "COMPLETED") return existing;
  const stale =
    Date.now() - new Date(existing.updated_at).getTime() > 5 * 60 * 1000;
  if (existing.status === "PROCESSING" && !stale)
    throw new CreativeEditorSaveError(
      "EDITOR_SAVE_IN_PROGRESS",
      "This design is already being saved.",
    );
  const { data, error } = await database
    .from("creative_editor_save_jobs")
    .update({
      status: "PROCESSING",
      failure_code: null,
      user_message: null,
    })
    .eq("id", existing.id)
    .in(
      "status",
      stale ? ["PROCESSING", "FAILED", "RESERVED"] : ["FAILED", "RESERVED"],
    )
    .select(
      "id,status,creative_version_id,saved_document_id,final_asset_id,working_document_id,updated_at",
    )
    .single();
  if (error) throw error;
  return data as SaveJob;
}

async function markSaveFailure(
  jobId: string,
  code: string,
  userMessage: string,
) {
  await createSupabaseAdminClient()
    .from("creative_editor_save_jobs")
    .update({
      status: "FAILED",
      failure_code: code,
      user_message: userMessage,
    })
    .eq("id", jobId)
    .eq("status", "PROCESSING");
}

async function operationSummary(document: EditableCreativeDocumentV1) {
  const database = createSupabaseAdminClient();
  let since = document.createdAt;
  if (document.parentDocumentId) {
    const parent = await database
      .from("editable_creative_documents")
      .select("created_at")
      .eq("id", document.parentDocumentId)
      .maybeSingle();
    if (parent.error) throw parent.error;
    if (parent.data?.created_at) since = parent.data.created_at;
  }
  const { data, error } = await database
    .from("creative_edit_operation_batches")
    .select("summary")
    .eq("document_id", document.id)
    .gt("created_at", since)
    .not("source", "in", "(UNDO,REDO)")
    .order("created_at", { ascending: true })
    .limit(20);
  if (error) throw error;
  const summaries = (data ?? []).map((batch) => batch.summary);
  return summaries.length
    ? `Edited ${summaries.length} change${summaries.length === 1 ? "" : "s"}: ${summaries.slice(0, 5).join(", ")}`
    : "Saved editor changes";
}

export async function saveCreativeEditorWorkingDocument(input: {
  projectId: string;
  documentId: string;
  expectedRevision: number;
  actorId: string;
}) {
  const database = createSupabaseAdminClient();
  const { data: row, error: rowError } = await database
    .from("editable_creative_documents")
    .select("document_json,revision")
    .eq("id", input.documentId)
    .eq("project_id", input.projectId)
    .eq("status", "WORKING")
    .maybeSingle();
  if (rowError) throw rowError;
  if (!row || Number(row.revision) !== input.expectedRevision) {
    const completed = await database
      .from("creative_editor_save_jobs")
      .select(
        "id,status,creative_version_id,saved_document_id,final_asset_id,working_document_id,updated_at",
      )
      .eq("project_id", input.projectId)
      .eq("working_document_id", input.documentId)
      .eq("expected_revision", input.expectedRevision)
      .eq("status", "COMPLETED")
      .order("completed_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (completed.error) throw completed.error;
    if (completed.data) return completedSaveResult(completed.data as SaveJob);
    throw new CreativeEditorSaveError(
      "EDITOR_SAVE_CONFLICT",
      "The draft changed before it could be saved. Reload the latest draft.",
    );
  }
  const document = validateEditableCreativeDocument(row.document_json);
  if (
    document.id !== input.documentId ||
    document.projectId !== input.projectId ||
    document.revision !== input.expectedRevision
  )
    throw new CreativeEditorSaveError(
      "EDITOR_SAVE_CONFLICT",
      "The draft no longer matches this editor session.",
    );

  const [projectResult, baseVersionResult, assetResult, brandResult, summary] =
    await Promise.all([
      database
        .from("creative_projects")
        .select("id,workspace_id,brand_id,current_version_id")
        .eq("id", document.projectId)
        .eq("workspace_id", document.workspaceId)
        .eq("brand_id", document.brandId)
        .maybeSingle(),
      database
        .from("creative_versions")
        .select(
          "id,caption,hashtags,creative_brief,template_key,render_options,recipe_key,generation_metadata,negative_constraints,prompt_template_version,prompt_hash",
        )
        .eq("id", document.baseCreativeVersionId)
        .eq("project_id", document.projectId)
        .maybeSingle(),
      database
        .from("assets")
        .select(
          "id,workspace_id,brand_id,source,type,storage_bucket,storage_path,mime_type,width,height,approval_status,eligibility_status,is_preferred,do_not_use,subject_tags,source_fingerprint,created_at,metadata",
        )
        .in("id", document.sourceAssetIds),
      database
        .from("brands")
        .select(
          "id,workspace_id,name,primary_colour,accent_colour,dark_background_colour,light_background_colour",
        )
        .eq("id", document.brandId)
        .eq("workspace_id", document.workspaceId)
        .maybeSingle(),
      operationSummary(document),
    ]);
  if (projectResult.error) throw projectResult.error;
  if (baseVersionResult.error) throw baseVersionResult.error;
  if (assetResult.error) throw assetResult.error;
  if (brandResult.error) throw brandResult.error;
  if (!projectResult.data || !baseVersionResult.data || !brandResult.data)
    throw new CreativeEditorSaveError(
      "EDITOR_SAVE_FAILED",
      "The final design could not be rendered.",
    );

  validateDocumentBrandSnapshot({
    document,
    brand: {
      id: brandResult.data.id,
      workspaceId: brandResult.data.workspace_id,
      name: brandResult.data.name,
      primaryColour: brandResult.data.primary_colour,
      accentColour: brandResult.data.accent_colour,
      backgroundColour: brandResult.data.dark_background_colour,
      foregroundColour: brandResult.data.light_background_colour,
    },
  });
  validateEditableDocumentAssets({
    document,
    workspaceId: document.workspaceId,
    brandId: document.brandId,
    assets: (assetResult.data ?? []).map((asset) => ({
      id: asset.id,
      workspaceId: asset.workspace_id,
      brandId: asset.brand_id,
      approvalStatus: asset.approval_status,
      eligibilityStatus: asset.eligibility_status,
      doNotUse: asset.do_not_use,
    })),
  });

  const checksum = visualContentChecksum(document);
  const key = creativeEditorSaveIdempotencyKey({
    projectId: document.projectId,
    workingDocumentId: document.id,
    revision: document.revision,
    visualChecksum: checksum,
  });
  const job = await reserveSaveJob({
    idempotencyKey: key,
    document,
    actorId: input.actorId,
    operationSummary: summary,
  });
  if (job.status === "COMPLETED") return completedSaveResult(job);

  const storage = new SupabaseAssetStorage();
  let storedPath: string | null = null;
  let assetRecordCreated = false;
  let transactionCompleted = false;
  try {
    const priorAsset = await database
      .from("assets")
      .select("storage_path")
      .eq("id", job.final_asset_id)
      .maybeSingle();
    if (priorAsset.error) throw priorAsset.error;
    if (priorAsset.data?.storage_path) {
      await storage.delete({ path: priorAsset.data.storage_path });
      const deleted = await database
        .from("assets")
        .delete()
        .eq("id", job.final_asset_id);
      if (deleted.error) throw deleted.error;
    }
    const assetBytes = new Map<string, Uint8Array>();
    for (const asset of assetResult.data ?? []) {
      const downloaded = await database.storage
        .from(
          asset.storage_bucket ?? getServerEnvironment().SUPABASE_ASSET_BUCKET,
        )
        .download(asset.storage_path);
      if (downloaded.error) throw downloaded.error;
      assetBytes.set(
        asset.id,
        new Uint8Array(await downloaded.data.arrayBuffer()),
      );
    }
    const spec = editableDocumentToSharpRenderSpec(document, "png");
    const rendered = await renderSharpCreativeSpec({
      spec,
      assets: assetBytes,
    });
    const qa = await runEditorSaveQa({
      document,
      spec,
      rendered,
      assets: assetBytes,
      sourceAssets: (assetResult.data ?? []).map((asset) => ({
        id: asset.id,
        workspace_id: asset.workspace_id,
        brand_id: asset.brand_id,
        source: asset.source,
        type: asset.type,
        mime_type: asset.mime_type,
        width: asset.width,
        height: asset.height,
        approval_status: asset.approval_status,
        eligibility_status: asset.eligibility_status,
        is_preferred: asset.is_preferred,
        do_not_use: asset.do_not_use,
        subject_tags: asset.subject_tags,
        source_fingerprint: asset.source_fingerprint,
        created_at: asset.created_at,
        metadata: asset.metadata,
      })),
    });
    if (!qa.passed) {
      const message = editorSaveQaUserMessage(qa);
      await markSaveFailure(job.id, "EDITOR_SAVE_QA_FAILED", message);
      throw new CreativeEditorSaveError("EDITOR_SAVE_QA_FAILED", message, qa);
    }

    const stored = await storage.upload({
      workspaceId: document.workspaceId,
      projectId: document.projectId,
      assetId: job.final_asset_id,
      kind: "final",
      bytes: Buffer.from(rendered.bytes),
      mimeType: rendered.mimeType,
      fileName: ".png",
    });
    storedPath = stored.path;
    const { error: finalAssetError } = await database.from("assets").insert({
      id: job.final_asset_id,
      workspace_id: document.workspaceId,
      brand_id: document.brandId,
      type: "FINAL_CREATIVE",
      source: "RENDERED",
      storage_bucket: stored.bucket,
      storage_path: stored.path,
      mime_type: rendered.mimeType,
      width: rendered.width,
      height: rendered.height,
      file_size_bytes: rendered.bytes.byteLength,
      approval_status: "APPROVED",
      eligibility_status: "READY_TO_USE",
      metadata: {
        rendererVersion: document.rendererVersion,
        workingDocumentId: document.id,
        workingRevision: document.revision,
        visualChecksum: checksum,
        qa,
      },
    });
    if (finalAssetError) throw finalAssetError;
    assetRecordCreated = true;

    const now = new Date().toISOString();
    const savedDocument = validateEditableCreativeDocument({
      ...document,
      id: job.saved_document_id,
      revision: 0,
      status: "SAVED",
      baseCreativeVersionId: job.creative_version_id,
      savedCreativeVersionId: job.creative_version_id,
      parentDocumentId: document.id,
      createdBy: input.actorId,
      updatedBy: input.actorId,
      createdAt: now,
      updatedAt: now,
    });
    const workingDocument = validateEditableCreativeDocument({
      ...document,
      revision: document.revision + 1,
      baseCreativeVersionId: job.creative_version_id,
      parentDocumentId: savedDocument.id,
      updatedBy: input.actorId,
      updatedAt: now,
    });
    const base = baseVersionResult.data;
    const product = document.layers.find(
      (layer) =>
        layer.type === "IMAGE" && layer.semanticRole === "PRODUCT_IMAGE",
    );
    const version = {
      id: job.creative_version_id,
      projectId: document.projectId,
      parentVersionId: document.baseCreativeVersionId,
      headline: textValue(document, "HEADLINE"),
      supportingCopy: textValue(document, "BODY_TEXT"),
      callToAction: textValue(document, "CTA"),
      caption: base.caption,
      hashtags: base.hashtags ?? [],
      creativeBrief: base.creative_brief,
      templateKey: base.template_key,
      renderOptions: {
        ...(base.render_options ?? {}),
        editorDocumentId: savedDocument.id,
        rendererVersion: document.rendererVersion,
      },
      sourceImageAssetId:
        product?.type === "IMAGE" ? product.image.assetId : null,
      sourceAssetIds: document.sourceAssetIds,
      recipeKey: base.recipe_key,
      generationMetadata: {
        ...(base.generation_metadata ?? {}),
        editorSave: {
          workingDocumentId: document.id,
          workingRevision: document.revision,
          savedDocumentId: savedDocument.id,
          documentChecksum: documentIdentityChecksum(savedDocument),
          visualChecksum: checksum,
          rendererVersion: document.rendererVersion,
          qa,
          operationSummary: summary,
        },
      },
      negativeConstraints: base.negative_constraints ?? [],
      promptTemplateVersion: base.prompt_template_version,
      promptHash: base.prompt_hash,
    };
    const { data: completed, error: completeError } = await database.rpc(
      "complete_creative_editor_save",
      {
        p_job_id: job.id,
        p_version: version,
        p_saved_document: savedDocument,
        p_working_document: workingDocument,
        p_saved_document_checksum: documentIdentityChecksum(savedDocument),
        p_visual_checksum: checksum,
        p_working_document_checksum: documentIdentityChecksum(workingDocument),
        p_qa: qa,
      },
    );
    if (completeError) {
      if (completeError.message?.includes("EDITABLE_DOCUMENT_CONFLICT"))
        throw new CreativeEditorSaveError(
          "EDITOR_SAVE_CONFLICT",
          "The draft changed before the final save completed.",
        );
      throw completeError;
    }
    const result = Array.isArray(completed) ? completed[0] : completed;
    if (!result) throw new Error("The save transaction returned no version.");
    transactionCompleted = true;

    // Best-effort edit-diff learning: record reusable style/copy preferences
    // without ever blocking or failing the user's save.
    void (async () => {
      try {
        const { data: previousRow } = await database
          .from("editable_creative_documents")
          .select("document_json")
          .eq("project_id", document.projectId)
          .eq("saved_creative_version_id", document.baseCreativeVersionId)
          .eq("status", "SAVED")
          .maybeSingle();
        if (!previousRow?.document_json) return;
        const previousDocument = validateEditableCreativeDocument(
          previousRow.document_json,
        );
        await recordCreativeEditLearning({
          brandId: document.brandId,
          projectId: document.projectId,
          creativeVersionId: result.creative_version_id as string,
          actorId: input.actorId,
          previousDocument,
          nextDocument: savedDocument,
        });
      } catch (learningError) {
        console.error("creative_editor_edit_learning_failed", {
          projectId: document.projectId,
          creativeVersionId: result.creative_version_id,
          error: learningError,
        });
      }
    })();

    const previewUrl = await storage
      .createSignedUrl({
        path: stored.path,
        expiresIn: 900,
      })
      .catch(() => null);
    return {
      creativeVersionId: result.creative_version_id as string,
      savedDocumentId: result.editable_document_id as string,
      finalAssetId: job.final_asset_id,
      versionNumber: Number(result.version_number),
      workingDocument: validateEditableCreativeDocument(
        result.working_document_json,
      ),
      previewUrl,
      duplicate: false,
    };
  } catch (error) {
    if (!transactionCompleted && assetRecordCreated) {
      try {
        await database.from("assets").delete().eq("id", job.final_asset_id);
      } catch {
        // Durable job metadata retains the asset ID for later cleanup.
      }
    }
    if (!transactionCompleted && storedPath)
      await storage.delete({ path: storedPath }).catch(() => undefined);
    if (!(error instanceof CreativeEditorSaveError))
      await markSaveFailure(
        job.id,
        "EDITOR_SAVE_FAILED",
        "The final design could not be rendered.",
      );
    throw error;
  }
}
