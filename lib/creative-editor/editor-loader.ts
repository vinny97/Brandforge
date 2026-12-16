import "server-only";

import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import {
  isCreativeEditorAutosaveEnabled,
  isCreativeEditorAiChatEnabled,
  isCreativeEditorDirectManipulationEnabled,
  isCreativeEditorLocalizedImageEditEnabled,
  isCreativeEditorSaveEnabled,
  isCreativeEditorVersionHistoryEnabled,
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
  createOnboardingEditorDocument,
  onboardingEditorDocumentRow,
} from "./onboarding-handoff";
import {
  loadCreativeEditHistory,
  loadOrCreateWorkingDocument,
} from "./persistence";
import {
  validateEditableCreativeDocument,
  validateEditableDocumentAssets,
} from "./validation";
import type { OutputFormat } from "@/lib/domain/types";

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
    .select(
      "id,workspace_id,brand_id,title,current_version_id,creative_type,output_format",
    )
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
  if (!isCreativeEditorRouteAvailable())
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
    .select(
      "id,project_id,version_number,headline,supporting_copy,call_to_action,source_image_asset_id,final_asset_id",
    )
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

  let { data: documentRow, error: documentError } = await database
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

  // Lazily bootstrap a layered editable document for existing Instagram image
  // posts that were generated before editor rollout so users never hit a dead end.
  if (
    !documentRow &&
    project.creative_type === "IMAGE_POST" &&
    (project.output_format === "INSTAGRAM_PORTRAIT" ||
      project.output_format === "INSTAGRAM_SQUARE")
  ) {
    const candidateAssetIds = [
      version.source_image_asset_id,
      version.final_asset_id,
    ].filter((id): id is string => typeof id === "string" && id.length > 0);
    if (candidateAssetIds.length > 0) {
      const [brandRes, assetRes] = await Promise.all([
        database
          .from("brands")
          .select(
            "id,name,primary_colour,accent_colour,dark_background_colour,light_background_colour,default_call_to_action",
          )
          .eq("id", project.brand_id)
          .eq("workspace_id", project.workspace_id)
          .maybeSingle(),
        database
          .from("assets")
          .select(
            "id,width,height,mime_type,file_size_bytes,approval_status,eligibility_status,do_not_use",
          )
          .in("id", candidateAssetIds)
          .eq("workspace_id", project.workspace_id)
          .eq("brand_id", project.brand_id),
      ]);
      const eligibleAssets = (assetRes.data ?? []).filter(
        (asset) =>
          SAFE_IMAGE_MIME_TYPES.has(asset.mime_type) &&
          typeof asset.width === "number" &&
          asset.width > 0 &&
          typeof asset.height === "number" &&
          asset.height > 0 &&
          asset.approval_status === "APPROVED" &&
          asset.eligibility_status === "READY_TO_USE" &&
          !asset.do_not_use,
      );
      const preferredAsset =
        eligibleAssets.find(
          (asset) => asset.id === version.source_image_asset_id,
        ) ?? eligibleAssets[0];
      if (brandRes.data && preferredAsset) {
        try {
          const bootstrapped = await createOnboardingEditorDocument({
            workspaceId: project.workspace_id,
            brandId: project.brand_id,
            projectId: project.id,
            creativeVersionId: version.id,
            createdBy: input.userId,
            outputFormat: project.output_format as OutputFormat,
            brief: {
              headline:
                version.headline?.trim() || project.title || brandRes.data.name,
              supportingCopy: version.supporting_copy?.trim() || "",
              callToAction:
                version.call_to_action?.trim() ||
                brandRes.data.default_call_to_action?.trim() ||
                "Learn more",
              caption: "",
              hashtags: [],
              objective: "",
              visualConcept: "",
              imageSubject: "",
              imagePrompt: "",
              templateFamily: "product-spotlight",
              intendedAudience: "",
              compositionDirection: "",
              exclusions: [],
            },
            sourceAsset: {
              id: preferredAsset.id,
              width: preferredAsset.width!,
              height: preferredAsset.height!,
            },
            brand: {
              name: brandRes.data.name,
              primaryColour: brandRes.data.primary_colour,
              accentColour: brandRes.data.accent_colour,
              backgroundColour: brandRes.data.dark_background_colour,
              foregroundColour: brandRes.data.light_background_colour,
            },
          });
          const row = onboardingEditorDocumentRow({ document: bootstrapped });
          if (row) {
            const { error: insertError } = await database
              .from("editable_creative_documents")
              .insert(row);
            if (!insertError || insertError.code === "23505") {
              const refetched = await database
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
              if (!refetched.error && refetched.data) {
                documentRow = refetched.data;
              }
            }
          }
        } catch (error) {
          console.error("creative_editor_lazy_bootstrap_failed", {
            projectId: project.id,
            creativeVersionId: version.id,
            error,
          });
        }
      }
    }
  }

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
  const saveEnabled = autosave && isCreativeEditorSaveEnabled();
  const versionHistoryEnabled = isCreativeEditorVersionHistoryEnabled();
  const aiChatEnabled = directManipulation && isCreativeEditorAiChatEnabled();
  const localizedImageEditEnabled =
    directManipulation && isCreativeEditorLocalizedImageEditEnabled();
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
    aiChat: aiChatEnabled,
    localizedImageEdit: localizedImageEditEnabled,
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
  let versionHistory: ReadonlyCreativeEditorPayload["versionHistory"] = [];
  if (versionHistoryEnabled) {
    const { data: historyVersions, error: historyError } = await database
      .from("creative_versions")
      .select(
        "id,version_number,change_type,created_at,created_by_user_id,final_asset_id,generation_metadata",
      )
      .eq("project_id", project.id)
      .order("version_number", { ascending: false })
      .limit(30);
    if (historyError) throw historyError;
    const versionIds = (historyVersions ?? []).map((item) => item.id);
    const finalAssetIds = (historyVersions ?? []).flatMap((item) =>
      item.final_asset_id ? [item.final_asset_id] : [],
    );
    const [qaResult, templateQaResult, finalAssetsResult] = await Promise.all([
      versionIds.length
        ? database
            .from("creative_qa_results")
            .select("creative_version_id,passed")
            .in("creative_version_id", versionIds)
            .eq("category", "TECHNICAL_RENDER")
        : Promise.resolve({ data: [], error: null }),
      versionIds.length
        ? database
            .from("template_render_qa_results")
            .select("creative_version_id,passed")
            .in("creative_version_id", versionIds)
        : Promise.resolve({ data: [], error: null }),
      finalAssetIds.length
        ? database
            .from("assets")
            .select("id,storage_path")
            .in("id", finalAssetIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (qaResult.error) throw qaResult.error;
    if (templateQaResult.error) throw templateQaResult.error;
    if (finalAssetsResult.error) throw finalAssetsResult.error;
    const qaByVersion = new Map<string, boolean>();
    for (const qa of templateQaResult.data ?? [])
      if (qa.creative_version_id)
        qaByVersion.set(
          qa.creative_version_id,
          (qaByVersion.get(qa.creative_version_id) ?? false) || qa.passed,
        );
    for (const qa of qaResult.data ?? [])
      qaByVersion.set(
        qa.creative_version_id,
        (qaByVersion.get(qa.creative_version_id) ?? false) || qa.passed,
      );
    const pathByAsset = new Map(
      (finalAssetsResult.data ?? []).map((asset) => [
        asset.id,
        asset.storage_path,
      ]),
    );
    versionHistory = await Promise.all(
      (historyVersions ?? []).map(async (item) => {
        const metadata =
          item.generation_metadata &&
          typeof item.generation_metadata === "object"
            ? (item.generation_metadata as Record<string, unknown>)
            : {};
        const editorSave =
          metadata.editorSave && typeof metadata.editorSave === "object"
            ? (metadata.editorSave as Record<string, unknown>)
            : {};
        const qa = qaByVersion.get(item.id);
        const storagePath = item.final_asset_id
          ? pathByAsset.get(item.final_asset_id)
          : null;
        return {
          id: item.id,
          versionNumber: item.version_number,
          createdAt: item.created_at,
          actorLabel:
            item.created_by_user_id === input.userId ? "You" : "Team member",
          summary:
            typeof editorSave.operationSummary === "string"
              ? editorSave.operationSummary
              : item.change_type.replaceAll("_", " ").toLowerCase(),
          source:
            item.change_type === "EDITOR_EDIT"
              ? "Editor"
              : item.change_type.replaceAll("_", " "),
          qaStatus:
            qa === undefined ? "NOT_RECORDED" : qa ? "PASSED" : "FAILED",
          thumbnailUrl: storagePath
            ? await storage.createSignedUrl({
                path: storagePath,
                expiresIn: 900,
              })
            : null,
          current: project.current_version_id === item.id,
        } satisfies ReadonlyCreativeEditorPayload["versionHistory"][number];
      }),
    );
  }
  return {
    available: true,
    eligibility: { ...eligibility, eligible: true },
    payload: {
      workspaceId: project.workspace_id,
      autosave,
      saveEnabled,
      versionHistoryEnabled,
      aiChatEnabled,
      localizedImageEditEnabled,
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
      versionHistory,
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
