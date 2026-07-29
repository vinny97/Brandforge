import {
  editableCreativeDocumentSchema,
  resolvedCreativeLayoutSchema,
  type EditableCreativeDocumentV1,
  type ResolvedCreativeLayoutV1,
} from "./contracts";

export function layoutToEditableDocument(input: {
  layout: ResolvedCreativeLayoutV1;
  id: string;
  workspaceId: string;
  brandId: string;
  projectId: string;
  baseCreativeVersionId: string;
  savedCreativeVersionId?: string;
  generatedDocumentId?: string;
  parentDocumentId?: string;
  createdBy: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt?: string;
  status?: "WORKING" | "SAVED" | "SUPERSEDED";
  revision?: number;
}) {
  const layout = resolvedCreativeLayoutSchema.parse(input.layout);
  return editableCreativeDocumentSchema.parse({
    schemaVersion: 1,
    id: input.id,
    revision: input.revision ?? 0,
    status: input.status ?? "SAVED",
    workspaceId: input.workspaceId,
    brandId: input.brandId,
    projectId: input.projectId,
    baseCreativeVersionId: input.baseCreativeVersionId,
    ...(input.savedCreativeVersionId
      ? { savedCreativeVersionId: input.savedCreativeVersionId }
      : {}),
    generatedDocumentId: input.generatedDocumentId ?? input.id,
    ...(input.parentDocumentId
      ? { parentDocumentId: input.parentDocumentId }
      : {}),
    template: layout.template,
    rendererVersion: "sharp-svg-v2",
    format: layout.format,
    brandTokens: layout.brandTokens,
    layers: layout.layers,
    policy: layout.policy,
    sourceAssetIds: layout.sourceAssetIds,
    createdBy: input.createdBy,
    updatedBy: input.updatedBy ?? input.createdBy,
    createdAt: input.createdAt,
    updatedAt: input.updatedAt ?? input.createdAt,
  } satisfies EditableCreativeDocumentV1);
}
