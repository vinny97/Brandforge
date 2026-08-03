import "server-only";

import type { OutputFormat } from "@/lib/domain/types";
import type { SocialProvider } from "@/lib/social/capability-types";
import type { TemplateCopy } from "@/lib/templates/copy-contract";

import { documentIdentityChecksum, visualContentChecksum } from "./checksum";
import { layoutToEditableDocument } from "./document";
import { resolveBenefitChecklistTemplateLayout } from "./benefit-checklist-resolver";
import { resolvePedestalTemplateLayout } from "./pedestal-resolver";
import { editableDocumentToSharpRenderSpec } from "./sharp-render-spec";
import { validateEditableCreativeDocument } from "./validation";

type GeneratedTemplateDocumentInput = {
  documentId: string;
  workspaceId: string;
  brandId: string;
  projectId: string;
  creativeVersionId: string;
  createdBy: string;
  createdAt: string;
  format: OutputFormat;
  platform: SocialProvider;
  copy: TemplateCopy;
  templateId?: string;
  selectedAsset?: { id: string; width: number; height: number };
  logoAsset?: { id: string; width: number; height: number };
  brand: {
    name: string;
    primaryColour: string;
    accentColour: string;
    backgroundColour: string;
    foregroundColour: string;
    headingFontToken?: string;
    bodyFontToken?: string;
  };
  focalPoint?: { x: number; y: number };
  variant?: "WARM" | "NIGHT" | "TRANSPARENT_PRODUCT";
};

export async function createTemplateGeneratedDocument(
  input: GeneratedTemplateDocumentInput,
) {
  const noImage = ["benefit-checklist-pilot", "offer-callout-pilot"].includes(
    input.templateId ?? "pedestal-product-pilot",
  );
  if (!noImage && !input.selectedAsset)
    throw new Error("This template requires a selected approved asset.");
  const shared = {
    templateVersion: 1,
    ...(input.templateId ? { templateId: input.templateId } : {}),
    format: input.format,
    platform: input.platform,
    copy: input.copy,
    brand: input.brand,
  };
  const layout = noImage
    ? await resolveBenefitChecklistTemplateLayout(shared)
    : await resolvePedestalTemplateLayout({
        ...shared,
        selectedAsset: input.selectedAsset!,
        ...(input.logoAsset ? { logoAsset: input.logoAsset } : {}),
        focalPoint: input.focalPoint,
        variant: input.variant,
      });
  const document = validateEditableCreativeDocument(
    layoutToEditableDocument({
      layout,
      id: input.documentId,
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      projectId: input.projectId,
      baseCreativeVersionId: input.creativeVersionId,
      savedCreativeVersionId: input.creativeVersionId,
      generatedDocumentId: input.documentId,
      createdBy: input.createdBy,
      createdAt: input.createdAt,
      status: "SAVED",
      revision: 0,
    }),
  );
  return {
    layout,
    document,
    renderSpec: editableDocumentToSharpRenderSpec(document),
    documentChecksum: documentIdentityChecksum(document),
    visualChecksum: visualContentChecksum(document),
  };
}

/** Backward-compatible product-template entry point. */
export async function createPedestalGeneratedDocument(
  input: Omit<GeneratedTemplateDocumentInput, "selectedAsset"> & {
    selectedAsset: { id: string; width: number; height: number };
  },
) {
  return createTemplateGeneratedDocument(input);
}
