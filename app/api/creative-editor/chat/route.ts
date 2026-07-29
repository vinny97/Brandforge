import { NextResponse } from "next/server";

import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import {
  isCreativeEditorAiChatEnabled,
  isCreativeEditorDirectManipulationEnabled,
  isCreativeEditorEnabled,
} from "@/lib/config/features";
import { editorChatRequestSchema } from "@/lib/creative-editor/chat-contracts";
import {
  CreativeEditorChatError,
  interpretCreativeEditorInstruction,
} from "@/lib/creative-editor/chat-service";
import { validateEditableCreativeDocument } from "@/lib/creative-editor/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  if (
    !isCreativeEditorEnabled() ||
    !isCreativeEditorDirectManipulationEnabled() ||
    !isCreativeEditorAiChatEnabled()
  )
    return NextResponse.json(
      { error: "EDITOR_AI_CHAT_DISABLED" },
      { status: 404 },
    );
  const parsed = editorChatRequestSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success)
    return NextResponse.json(
      {
        error: "EDIT_UNSUPPORTED_REQUEST",
        message: "Describe one editor change.",
      },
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

  const { data: workingRow, error: workingError } = await database
    .from("editable_creative_documents")
    .select("document_json,revision")
    .eq("id", parsed.data.documentId)
    .eq("project_id", project.id)
    .eq("workspace_id", project.workspace_id)
    .eq("brand_id", project.brand_id)
    .eq("status", "WORKING")
    .maybeSingle();
  if (workingError) throw workingError;
  if (
    !workingRow ||
    Number(workingRow.revision) !== parsed.data.expectedRevision
  )
    return NextResponse.json(
      {
        error: "EDIT_OPERATION_NOT_ALLOWED",
        message: "The draft changed. Wait for saving to finish and try again.",
      },
      { status: 409 },
    );
  const document = validateEditableCreativeDocument(workingRow.document_json);
  if (
    document.id !== parsed.data.documentId ||
    document.projectId !== project.id ||
    document.workspaceId !== project.workspace_id ||
    document.brandId !== project.brand_id ||
    document.revision !== parsed.data.expectedRevision
  )
    return NextResponse.json(
      { error: "EDITOR_DOCUMENT_INVALID" },
      { status: 422 },
    );

  const [savedResult, generatedResult, assetResult] = await Promise.all([
    database
      .from("editable_creative_documents")
      .select("document_json")
      .eq("saved_creative_version_id", document.baseCreativeVersionId)
      .eq("workspace_id", document.workspaceId)
      .eq("brand_id", document.brandId)
      .eq("project_id", document.projectId)
      .eq("status", "SAVED")
      .maybeSingle(),
    database
      .from("editable_creative_documents")
      .select("document_json")
      .eq("id", document.generatedDocumentId)
      .eq("workspace_id", document.workspaceId)
      .eq("brand_id", document.brandId)
      .eq("project_id", document.projectId)
      .eq("status", "SAVED")
      .maybeSingle(),
    database
      .from("assets")
      .select(
        "id,workspace_id,brand_id,approval_status,eligibility_status,do_not_use,label,source,mime_type,width,height,file_size_bytes",
      )
      .eq("workspace_id", document.workspaceId)
      .eq("brand_id", document.brandId)
      .eq("approval_status", "APPROVED")
      .eq("eligibility_status", "READY_TO_USE")
      .eq("do_not_use", false)
      .in("mime_type", ["image/jpeg", "image/png", "image/webp"])
      .in("source", ["UPLOAD", "WEBSITE_IMPORT", "AI_GENERATED"])
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  if (savedResult.error) throw savedResult.error;
  if (generatedResult.error) throw generatedResult.error;
  if (assetResult.error) throw assetResult.error;
  const savedDocument = validateEditableCreativeDocument(
    savedResult.data?.document_json,
  );
  const generatedDocument = validateEditableCreativeDocument(
    generatedResult.data?.document_json,
  );

  try {
    return NextResponse.json(
      await interpretCreativeEditorInstruction({
        instruction: parsed.data.instruction,
        document,
        generatedDocument,
        savedDocument,
        selectedLayerId: parsed.data.selectedLayerId,
        conversation: parsed.data.conversation,
        confirmed: parsed.data.confirmed,
        assets: (assetResult.data ?? [])
          .filter(
            (asset) =>
              typeof asset.width === "number" &&
              asset.width > 0 &&
              asset.width <= 8_192 &&
              typeof asset.height === "number" &&
              asset.height > 0 &&
              asset.height <= 8_192 &&
              typeof asset.file_size_bytes === "number" &&
              asset.file_size_bytes <= 20_971_520,
          )
          .map((asset) => ({
            id: asset.id,
            workspaceId: asset.workspace_id,
            brandId: asset.brand_id,
            approvalStatus: asset.approval_status,
            eligibilityStatus: asset.eligibility_status,
            doNotUse: asset.do_not_use,
            label: asset.label || "Approved brand image",
            source: asset.source,
          })),
      }),
    );
  } catch (error) {
    if (error instanceof CreativeEditorChatError)
      return NextResponse.json(
        { error: error.code, message: error.message },
        { status: error.code === "EDIT_REQUIRES_CONFIRMATION" ? 409 : 422 },
      );
    console.error("Creative editor chat interpretation failed", {
      projectId: project.id,
      documentId: document.id,
      error,
    });
    return NextResponse.json(
      {
        error: "EDIT_UNSUPPORTED_REQUEST",
        message:
          "BrandForge could not safely interpret that change. Try again.",
      },
      { status: 500 },
    );
  }
}
