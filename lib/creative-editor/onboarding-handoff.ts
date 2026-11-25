import "server-only";

import { randomUUID } from "node:crypto";

import type { GeneratedCreativeBrief, OutputFormat } from "@/lib/domain/types";

import { documentIdentityChecksum, visualContentChecksum } from "./checksum";
import { createTemplateGeneratedDocument } from "./generated-document";

/**
 * The editor currently renders its immutable saves with the qualified
 * deterministic product-feature template.  Onboarding uses richer HTML
 * layouts for its first preview, but must still create an editable document
 * so customers never end up with an image-only dead end after signup.
 *
 * This handoff deliberately uses a source image layer plus separate copy
 * layers.  The source can be an upload, a website image, or a quality-checked
 * AI background; text is never baked into the editable document.
 */
export async function createOnboardingEditorDocument(input: {
  workspaceId: string;
  brandId: string;
  projectId: string;
  creativeVersionId: string;
  createdBy: string;
  outputFormat: OutputFormat;
  brief: GeneratedCreativeBrief;
  sourceAsset: { id: string; width: number; height: number };
  brand: {
    name: string;
    primaryColour: string;
    accentColour: string;
    backgroundColour: string;
    foregroundColour: string;
  };
}) {
  if (
    input.outputFormat !== "INSTAGRAM_PORTRAIT" &&
    input.outputFormat !== "INSTAGRAM_SQUARE"
  )
    return null;

  const safeCopy = {
    headline: input.brief.headline.slice(0, 52).trim(),
    supportingText: (input.brief.supportingCopy ?? "").slice(0, 120).trim(),
    cta: input.brief.callToAction.slice(0, 28).trim(),
    factReferences: [],
  };
  if (!safeCopy.headline || !safeCopy.cta) return null;

  const generated = await createTemplateGeneratedDocument({
    documentId: randomUUID(),
    workspaceId: input.workspaceId,
    brandId: input.brandId,
    projectId: input.projectId,
    creativeVersionId: input.creativeVersionId,
    createdBy: input.createdBy,
    createdAt: new Date().toISOString(),
    format: input.outputFormat,
    platform: "INSTAGRAM",
    copy: safeCopy,
    // This qualified editor template is intentionally the stable editing
    // surface while onboarding layouts continue to evolve independently.
    templateId: "menu-product-feature-pilot",
    selectedAsset: input.sourceAsset,
    brand: input.brand,
  });
  return generated.document;
}

export function onboardingEditorDocumentRow(input: {
  document: Awaited<ReturnType<typeof createOnboardingEditorDocument>>;
}) {
  const document = input.document;
  if (!document) return null;
  return {
    id: document.id,
    workspace_id: document.workspaceId,
    brand_id: document.brandId,
    project_id: document.projectId,
    base_creative_version_id: document.baseCreativeVersionId,
    saved_creative_version_id: document.savedCreativeVersionId,
    generated_document_id: document.generatedDocumentId,
    parent_document_id: document.parentDocumentId ?? null,
    status: document.status,
    schema_version: document.schemaVersion,
    template_id: document.template.id,
    template_version: document.template.version,
    renderer_version: document.rendererVersion,
    width: document.format.width,
    height: document.format.height,
    revision: document.revision,
    document_json: document,
    document_checksum: documentIdentityChecksum(document),
    visual_checksum: visualContentChecksum(document),
    created_by: document.createdBy,
    updated_by: document.updatedBy ?? document.createdBy,
    created_at: document.createdAt,
    updated_at: document.updatedAt,
  };
}
