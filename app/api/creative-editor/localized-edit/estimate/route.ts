import { NextResponse } from "next/server";

import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import {
  isCreativeEditorDirectManipulationEnabled,
  isCreativeEditorEnabled,
  isCreativeEditorLocalizedImageEditEnabled,
} from "@/lib/config/features";
import { localizedImageEditRequestSchema } from "@/lib/localized-image-edit/contracts";
import { validateLocalizedEditMask } from "@/lib/localized-image-edit/mask";
import { createMaskedImageEditProvider } from "@/lib/localized-image-edit/providers";
import { classifyLocalizedImageEditSafety } from "@/lib/localized-image-edit/safety";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateEditableCreativeDocument } from "@/lib/creative-editor/validation";

export async function POST(request: Request) {
  if (
    !isCreativeEditorEnabled() ||
    !isCreativeEditorDirectManipulationEnabled() ||
    !isCreativeEditorLocalizedImageEditEnabled()
  )
    return NextResponse.json(
      { error: "LOCALIZED_EDIT_DISABLED" },
      { status: 404 },
    );

  const form = await request.formData().catch(() => null);
  const mask = form?.get("mask");
  const parsed = localizedImageEditRequestSchema.safeParse({
    projectId: form?.get("projectId"),
    documentId: form?.get("documentId"),
    expectedRevision: Number(form?.get("expectedRevision")),
    layerId: form?.get("layerId"),
    instruction: form?.get("instruction"),
    sourceAssetId: form?.get("sourceAssetId"),
    modelAlias: form?.get("modelAlias"),
    highFidelity: form?.get("highFidelity") !== "false",
  });
  if (!parsed.success || !(mask instanceof File))
    return NextResponse.json(
      {
        error: "LOCALIZED_EDIT_INVALID",
        message: "Paint a valid PNG mask first.",
      },
      { status: 400 },
    );
  if (mask.type !== "image/png")
    return NextResponse.json(
      { error: "LOCALIZED_EDIT_MASK_INVALID", message: "Use a PNG mask." },
      { status: 400 },
    );

  const user = await requireUser();
  const database = createSupabaseAdminClient();
  const { data: project, error: projectError } = await database
    .from("creative_projects")
    .select("id,workspace_id,brand_id")
    .eq("id", parsed.data.projectId)
    .maybeSingle();
  if (projectError) throw projectError;
  if (!project)
    return NextResponse.json(
      { error: "EDITOR_NOT_AUTHORIZED" },
      { status: 404 },
    );
  await requireWorkspaceAccess(user.id, project.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);

  const [
    { data: documentRow, error: documentError },
    { data: asset, error: assetError },
  ] = await Promise.all([
    database
      .from("editable_creative_documents")
      .select("document_json,revision")
      .eq("id", parsed.data.documentId)
      .eq("project_id", project.id)
      .eq("workspace_id", project.workspace_id)
      .eq("brand_id", project.brand_id)
      .eq("status", "WORKING")
      .maybeSingle(),
    database
      .from("assets")
      .select(
        "id,width,height,mime_type,approval_status,eligibility_status,do_not_use",
      )
      .eq("id", parsed.data.sourceAssetId)
      .eq("workspace_id", project.workspace_id)
      .eq("brand_id", project.brand_id)
      .maybeSingle(),
  ]);
  if (documentError) throw documentError;
  if (assetError) throw assetError;
  if (
    !documentRow ||
    Number(documentRow.revision) !== parsed.data.expectedRevision
  )
    return NextResponse.json(
      {
        error: "EDIT_OPERATION_NOT_ALLOWED",
        message: "The draft changed. Let it finish saving first.",
      },
      { status: 409 },
    );
  const document = validateEditableCreativeDocument(documentRow.document_json);
  const layer = document.layers.find((item) => item.id === parsed.data.layerId);
  if (
    !layer ||
    layer.type !== "IMAGE" ||
    layer.image.assetId !== parsed.data.sourceAssetId ||
    !asset ||
    !asset.width ||
    !asset.height ||
    !["image/png", "image/jpeg", "image/webp"].includes(asset.mime_type) ||
    asset.approval_status !== "APPROVED" ||
    asset.eligibility_status !== "READY_TO_USE" ||
    asset.do_not_use
  )
    return NextResponse.json(
      {
        error: "LOCALIZED_EDIT_SOURCE_INVALID",
        message: "Choose an approved image layer.",
      },
      { status: 422 },
    );

  const [validatedMask, capabilities, safety] = await Promise.all([
    validateLocalizedEditMask({
      mask: new Uint8Array(await mask.arrayBuffer()),
      sourceWidth: asset.width,
      sourceHeight: asset.height,
    }),
    createMaskedImageEditProvider().getCapabilities(),
    Promise.resolve(classifyLocalizedImageEditSafety(parsed.data.instruction)),
  ]);
  if (safety.outcome === "BLOCKED_BUSINESS_EVIDENCE")
    return NextResponse.json(
      { error: safety.code, message: safety.message },
      { status: 422 },
    );
  const estimate = await createMaskedImageEditProvider().estimate({
    workspaceId: project.workspace_id,
    width: asset.width,
    height: asset.height,
    modelAlias: parsed.data.modelAlias,
  });
  return NextResponse.json({
    estimate,
    safety,
    mask: {
      coverage: validatedMask.coverage,
      checksum: validatedMask.checksum,
    },
    capabilities: {
      supportsMask: capabilities.supportsMask,
      approvedForCustomerUse: capabilities.approvedForCustomerUse,
      preservesDimensions: capabilities.preservesDimensions,
    },
    available:
      capabilities.approvedForCustomerUse && capabilities.preservesDimensions,
    message: capabilities.approvedForCustomerUse
      ? "Review the confirmed edit estimate before applying it."
      : "Localized image editing is in protected benchmark validation and is not available to customers yet.",
  });
}
