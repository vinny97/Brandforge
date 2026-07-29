import "server-only";

import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import {
  isCreativeEditorAutosaveEnabled,
  isCreativeEditorDirectManipulationEnabled,
} from "@/lib/config/features";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";

import type { EditableCreativeDocumentV1 } from "./contracts";
import {
  evaluateCreativeEditorEligibility,
  unsupportedEditorEligibility,
  type CreativeEditorEligibility,
} from "./eligibility";
import type { ReadonlyCreativeEditorPayload } from "./fabric/types";
import { isCreativeEditorRouteAvailable } from "./feature-access";
import {
  loadCreativeEditHistory,
  loadOrCreateWorkingDocument,
} from "./persistence";
import {
  validateEditableCreativeDocument,
  validateEditableDocumentAssets,
} from "./validation";

export type CreativeEditorLoadResult =
  | {
      available: true;
      eligibility: CreativeEditorEligibility & { eligible: true };
      payload: ReadonlyCreativeEditorPayload;
    }
  | {
      available: false;
      eligibility: CreativeEditorEligibility;
      fallbackPath: string;
    };

const SAFE_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);
const MAX_PREVIEW_SOURCE_DIMENSION = 12_000;
const MAX_PREVIEW_SOURCE_BYTES = 40 * 1024 * 1024;

export async function loadCreativeEditor(input: {
  userId: string;
  projectId: string;
  creativeVersionId?: string;
}): Promise<CreativeEditorLoadResult> {
  const fallbackPath = `/app/projects/${input.projectId}`;
  const database = createSupabaseAdminClient();
  const { data: project, error: projectError } = await database
    .from("creative_projects")
    .select("id,workspace_id,brand_id,title,current_version_id,creative_type")
    .eq("id", input.projectId)
    .maybeSingle();
  if (projectError) throw projectError;
  if (!project)
    return {
      available: false,
      eligibility: unsupportedEditorEligibility("EDITOR_NOT_AUTHORIZED"),
      fallbackPath,
    };
  await requireWorkspaceAccess(input.userId, project.workspace_id);
  if (!(await isCreativeEditorRouteAvailable(project.workspace_id)))
    return {
      available: false,
      eligibility: unsupportedEditorEligibility("EDITOR_LEGACY_CREATIVE"),
      fallbackPath,
    };
  if (
    project.creative_type !== "IMAGE_POST" &&
    project.creative_type !== "STORY"
  )
    return {
      available: false,
      eligibility: unsupportedEditorEligibility("EDITOR_LEGACY_CREATIVE"),
      fallbackPath,
    };

  let versionRequest = database
    .from("creative_versions")
    .select("id,project_id,version_number")
    .eq("project_id", project.id);
  const versionId = input.creativeVersionId ?? project.current_version_id;
  if (versionId) versionRequest = versionRequest.eq("id", versionId);
  const versionResult = versionId
    ? await versionRequest.maybeSingle()
    : await versionRequest
        .order("version_number", { ascending: false })
        .limit(1)
        .maybeSingle();
  if (versionResult.error) throw versionResult.error;
  const version = versionResult.data;
  if (!version)
    return {
      available: false,
      eligibility: unsupportedEditorEligibility("EDITOR_DOCUMENT_MISSING"),
      fallbackPath,
    };

  const { data: documentRow, error: documentError } = await database
    .from("editable_creative_documents")
    .select(
      "id,workspace_id,brand_id,project_id,saved_creative_version_id,schema_version,renderer_version,document_json",
    )
    .eq("project_id", project.id)
    .eq("workspace_id", project.workspace_id)
    .eq("brand_id", project.brand_id)
    .eq("saved_creative_version_id", version.id)
    .eq("status", "SAVED")
    .maybeSingle();
  if (documentError) throw documentError;
  if (!documentRow)
    return {
      available: false,
      eligibility: unsupportedEditorEligibility("EDITOR_DOCUMENT_MISSING"),
      fallbackPath,
    };

  let savedDocument: EditableCreativeDocumentV1;
  try {
    savedDocument = validateEditableCreativeDocument(documentRow.document_json);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const reasonCode = message.includes("renderer")
      ? "EDITOR_RENDERER_UNSUPPORTED"
      : message.includes("template")
        ? "EDITOR_TEMPLATE_NOT_QUALIFIED"
        : message.includes("Font token")
          ? "EDITOR_FONT_UNAVAILABLE"
          : "EDITOR_SCHEMA_UNSUPPORTED";
    return {
      available: false,
      eligibility: unsupportedEditorEligibility(reasonCode),
      fallbackPath,
    };
  }
  if (
    savedDocument.id !== documentRow.id ||
    savedDocument.workspaceId !== project.workspace_id ||
    savedDocument.brandId !== project.brand_id ||
    savedDocument.projectId !== project.id ||
    savedDocument.savedCreativeVersionId !== version.id
  )
    return {
      available: false,
      eligibility: unsupportedEditorEligibility("EDITOR_NOT_AUTHORIZED"),
      fallbackPath,
    };

  const directManipulation = isCreativeEditorDirectManipulationEnabled();
  const autosave = directManipulation && isCreativeEditorAutosaveEnabled();
  const document = autosave
    ? await loadOrCreateWorkingDocument({
        savedDocument,
        actorId: input.userId,
      })
    : savedDocument;
  let generatedDocument = savedDocument;
  if (savedDocument.generatedDocumentId !== savedDocument.id) {
    const { data: generatedRow, error: generatedError } = await database
      .from("editable_creative_documents")
      .select("document_json")
      .eq("id", savedDocument.generatedDocumentId)
      .eq("project_id", project.id)
      .eq("workspace_id", project.workspace_id)
      .eq("brand_id", project.brand_id)
      .eq("status", "SAVED")
      .maybeSingle();
    if (generatedError) throw generatedError;
    if (generatedRow?.document_json)
      generatedDocument = validateEditableCreativeDocument(
        generatedRow.document_json,
      );
  }
  const [sourceAssetResult, selectableAssetResult] = await Promise.all([
    document.sourceAssetIds.length
      ? database
          .from("assets")
          .select(
            "id,workspace_id,brand_id,storage_path,mime_type,width,height,file_size_bytes,approval_status,eligibility_status,do_not_use,source,label,subject_tags",
          )
          .in("id", document.sourceAssetIds)
          .eq("workspace_id", project.workspace_id)
          .eq("brand_id", project.brand_id)
      : Promise.resolve({ data: [], error: null }),
    directManipulation
      ? database
          .from("assets")
          .select(
            "id,workspace_id,brand_id,storage_path,mime_type,width,height,file_size_bytes,approval_status,eligibility_status,do_not_use,source,label,subject_tags",
          )
          .eq("workspace_id", project.workspace_id)
          .eq("brand_id", project.brand_id)
          .eq("approval_status", "APPROVED")
          .eq("eligibility_status", "READY_TO_USE")
          .eq("do_not_use", false)
          .in("mime_type", [...SAFE_IMAGE_MIME_TYPES])
          .in("source", ["UPLOAD", "WEBSITE_IMPORT", "AI_GENERATED"])
          .order("created_at", { ascending: false })
          .limit(50)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (sourceAssetResult.error) throw sourceAssetResult.error;
  if (selectableAssetResult.error) throw selectableAssetResult.error;
  const uniqueAssets = new Map(
    [
      ...(sourceAssetResult.data ?? []),
      ...(selectableAssetResult.data ?? []),
    ].map((asset) => [asset.id, asset]),
  );
  const safeAssets = [...uniqueAssets.values()].filter(
    (asset) =>
      SAFE_IMAGE_MIME_TYPES.has(asset.mime_type) &&
      typeof asset.width === "number" &&
      asset.width > 0 &&
      asset.width <= MAX_PREVIEW_SOURCE_DIMENSION &&
      typeof asset.height === "number" &&
      asset.height > 0 &&
      asset.height <= MAX_PREVIEW_SOURCE_DIMENSION &&
      asset.file_size_bytes <= MAX_PREVIEW_SOURCE_BYTES,
  );
  try {
    validateEditableDocumentAssets({
      document,
      workspaceId: project.workspace_id,
      brandId: project.brand_id,
      assets: safeAssets.map((asset) => ({
        id: asset.id,
        workspaceId: asset.workspace_id,
        brandId: asset.brand_id,
        approvalStatus: asset.approval_status,
        eligibilityStatus: asset.eligibility_status,
        doNotUse: asset.do_not_use,
      })),
    });
  } catch {
    return {
      available: false,
      eligibility: unsupportedEditorEligibility("EDITOR_ASSET_UNAVAILABLE"),
      fallbackPath,
    };
  }
  const eligibility = evaluateCreativeEditorEligibility({
    document,
    referencedAssetIds: safeAssets.map((asset) => asset.id),
    directManipulation,
  });
  if (!eligibility.eligible)
    return { available: false, eligibility, fallbackPath };

  const storage = new SupabaseAssetStorage();
  const previews = await Promise.all(
    safeAssets.map(async (asset) => [
      asset.id,
      {
        url: await storage.createSignedUrl({
          path: asset.storage_path,
          expiresIn: 900,
        }),
        width: asset.width!,
        height: asset.height!,
      },
    ]),
  );
  const operationHistory = autosave
    ? await loadCreativeEditHistory(document.id)
    : [];
  return {
    available: true,
    eligibility: { ...eligibility, eligible: true },
    payload: {
      workspaceId: project.workspace_id,
      autosave,
      project: {
        id: project.id,
        title: project.title,
        versionId: version.id,
        versionNumber: version.version_number,
      },
      document,
      resetDocuments: {
        generated: generatedDocument,
        saved: savedDocument,
      },
      operationHistory,
      assetPreviews: Object.fromEntries(previews),
      assetOptions: directManipulation
        ? safeAssets.map((asset) => ({
            id: asset.id,
            url: Object.fromEntries(previews)[asset.id]!.url,
            width: asset.width!,
            height: asset.height!,
            label:
              asset.label ||
              (asset.subject_tags?.length
                ? asset.subject_tags.join(", ")
                : asset.source === "UPLOAD"
                  ? "Approved upload"
                  : asset.source === "WEBSITE_IMPORT"
                    ? "Website image"
                    : "Generated image"),
            source: asset.source as
              | "UPLOAD"
              | "WEBSITE_IMPORT"
              | "AI_GENERATED",
          }))
        : [],
    },
  };
}
