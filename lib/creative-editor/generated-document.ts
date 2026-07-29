import "server-only";

import type { OutputFormat } from "@/lib/domain/types";
import type { SocialProvider } from "@/lib/social/capability-types";
import type { TemplateCopy } from "@/lib/templates/copy-contract";

import { documentIdentityChecksum, visualContentChecksum } from "./checksum";
import { layoutToEditableDocument } from "./document";
import { resolvePedestalTemplateLayout } from "./pedestal-resolver";
import { editableDocumentToSharpRenderSpec } from "./sharp-render-spec";
import { validateEditableCreativeDocument } from "./validation";

export async function createPedestalGeneratedDocument(input: {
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
  selectedAsset: { id: string; width: number; height: number };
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
}) {
  const layout = await resolvePedestalTemplateLayout({
    templateVersion: 1,
    format: input.format,
    platform: input.platform,
    copy: input.copy,
    selectedAsset: input.selectedAsset,
    ...(input.logoAsset ? { logoAsset: input.logoAsset } : {}),
    brand: input.brand,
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
