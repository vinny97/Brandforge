import { NextResponse } from "next/server";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import {
  isCreativeEditorAutosaveEnabled,
  isCreativeEditorEnabled,
} from "@/lib/config/features";
import { visualContentChecksum } from "@/lib/creative-editor/checksum";
import { editableCreativeDocumentSchema } from "@/lib/creative-editor/contracts";
import {
  creativeEditBatchSchema,
  applyHistoryOperations,
} from "@/lib/creative-editor/history";
import { autosaveWorkingDocument } from "@/lib/creative-editor/persistence";
import {
  validateEditableCreativeDocument,
  validateEditableDocumentAssets,
  validateDocumentBrandSnapshot,
} from "@/lib/creative-editor/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const requestSchema = z
  .object({
    projectId: z.string().uuid(),
    documentId: z.string().uuid(),
    expectedRevision: z.number().int().nonnegative(),
    document: editableCreativeDocumentSchema,
    batches: z.array(creativeEditBatchSchema).min(1).max(25),
  })
  .strict();

function conflict(message = "Conflict detected. Reload the latest draft.") {
  return NextResponse.json(
    { error: "EDITABLE_DOCUMENT_CONFLICT", message },
    { status: 409 },
  );
}

export async function POST(request: Request) {
  if (!isCreativeEditorEnabled() || !isCreativeEditorAutosaveEnabled())
    return NextResponse.json(
      { error: "EDITOR_AUTOSAVE_DISABLED" },
      { status: 404 },
    );
  const parsed = requestSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success)
    return NextResponse.json(
      { error: "EDITOR_AUTOSAVE_PAYLOAD_INVALID" },
      { status: 400 },
    );

  const user = await requireUser();
  const input = parsed.data;
  const database = createSupabaseAdminClient();
  const { data: project, error: projectError } = await database
    .from("creative_projects")
    .select("id,workspace_id,brand_id")
    .eq("id", input.projectId)
    .maybeSingle();
  if (projectError) throw projectError;
  if (!project)
    return NextResponse.json(
      { error: "EDITOR_NOT_AUTHORIZED" },
      { status: 404 },
    );
  await requireWorkspaceAccess(user.id, project.workspace_id);

  const { data: documentRow, error: documentError } = await database
    .from("editable_creative_documents")
    .select("document_json,revision")
    .eq("id", input.documentId)
    .eq("project_id", project.id)
    .eq("workspace_id", project.workspace_id)
    .eq("brand_id", project.brand_id)
    .eq("status", "WORKING")
    .maybeSingle();
  if (documentError) throw documentError;
  if (!documentRow) return conflict("The working draft is no longer available.");

  const current = validateEditableCreativeDocument(documentRow.document_json);
  const submitted = validateEditableCreativeDocument(input.document);
  if (
    submitted.id !== current.id ||
    submitted.projectId !== current.projectId ||
    submitted.workspaceId !== current.workspaceId ||
    submitted.brandId !== current.brandId ||
    submitted.baseCreativeVersionId !== current.baseCreativeVersionId ||
    submitted.generatedDocumentId !== current.generatedDocumentId ||
    submitted.parentDocumentId !== current.parentDocumentId ||
    submitted.savedCreativeVersionId !== current.savedCreativeVersionId ||
    submitted.createdBy !== current.createdBy ||
    submitted.createdAt !== current.createdAt ||
    submitted.schemaVersion !== current.schemaVersion ||
    submitted.rendererVersion !== current.rendererVersion ||
    submitted.revision !== input.expectedRevision ||
    submitted.status !== "WORKING"
  )
    return conflict("The submitted draft does not match the canonical draft.");
  if (Number(documentRow.revision) !== input.expectedRevision) {
    const { data: duplicateRows, error: duplicateError } = await database
      .from("creative_edit_operation_batches")
      .select("id")
      .eq("document_id", input.documentId)
      .in(
        "id",
        input.batches.map((batch) => batch.id),
      );
    if (duplicateError) throw duplicateError;
    if ((duplicateRows ?? []).length !== input.batches.length) return conflict();
    const duplicate = await autosaveWorkingDocument({
      document: submitted,
      expectedRevision: input.expectedRevision,
      batches: input.batches,
      actorId: user.id,
    });
    return NextResponse.json(duplicate);
  }

  try {
    const restored = input.batches
      .slice()
      .reverse()
      .reduce(
        (document, batch) =>
          applyHistoryOperations(document, batch.inverseOperations),
        submitted,
      );
    if (visualContentChecksum(restored) !== visualContentChecksum(current))
      return NextResponse.json(
        { error: "EDITOR_AUTOSAVE_BATCH_MISMATCH" },
        { status: 422 },
      );

    const [
      { data: assets, error: assetsError },
      { data: brand, error: brandError },
    ] = await Promise.all([
      submitted.sourceAssetIds.length
        ? database
            .from("assets")
            .select(
              "id,workspace_id,brand_id,approval_status,eligibility_status,do_not_use",
            )
            .in("id", submitted.sourceAssetIds)
        : Promise.resolve({ data: [], error: null }),
      database
        .from("brands")
        .select(
          "id,workspace_id,name,primary_colour,accent_colour,dark_background_colour,light_background_colour",
        )
        .eq("id", submitted.brandId)
        .eq("workspace_id", submitted.workspaceId)
        .single(),
    ]);
    if (assetsError) throw assetsError;
    if (brandError) throw brandError;
    validateDocumentBrandSnapshot({
      document: submitted,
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
      document: submitted,
      workspaceId: submitted.workspaceId,
      brandId: submitted.brandId,
      assets: (assets ?? []).map((asset) => ({
        id: asset.id,
        workspaceId: asset.workspace_id,
        brandId: asset.brand_id,
        approvalStatus: asset.approval_status,
        eligibilityStatus: asset.eligibility_status,
        doNotUse: asset.do_not_use,
      })),
    });
    const saved = await autosaveWorkingDocument({
      document: submitted,
      expectedRevision: input.expectedRevision,
      batches: input.batches,
      actorId: user.id,
    });
    return NextResponse.json(saved);
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("EDITABLE_DOCUMENT_CONFLICT")
    )
      return conflict();
    console.error("Creative editor autosave failed", {
      projectId: input.projectId,
      documentId: input.documentId,
      error,
    });
    return NextResponse.json(
      {
        error: "EDITOR_AUTOSAVE_FAILED",
        message: "Save failed. Your changes are still available locally.",
      },
      { status: 500 },
    );
  }
}
