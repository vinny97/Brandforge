import { beforeEach, describe, expect, it, vi } from "vitest";

import { layoutToEditableDocument } from "@/lib/creative-editor/document";
import {
  evaluateCreativeEditorEligibility,
  unsupportedEditorEligibility,
} from "@/lib/creative-editor/eligibility";
import {
  createFabricCanvasFromDocument,
  documentToFabricDescriptor,
} from "@/lib/creative-editor/fabric/adapter";
import { normalizedCropToSourceRectangle } from "@/lib/creative-editor/fabric/geometry";
import { compareFabricAndSharpStructure } from "@/lib/creative-editor/fabric/parity";
import {
  calculateFitViewport,
  clampEditorZoom,
  zoomAroundPoint,
} from "@/lib/creative-editor/fabric/viewport";
import { resolvePedestalTemplateLayout } from "@/lib/creative-editor/pedestal-resolver";
import { editableDocumentToSharpRenderSpec } from "@/lib/creative-editor/sharp-render-spec";

const { createObject } = vi.hoisted(() => ({
  createObject: vi.fn(
    async (input?: {
      descriptor?: { metadata?: { documentLayerId?: string } };
    }) => ({
      documentLayerId: input?.descriptor?.metadata?.documentLayerId,
    }),
  ),
}));

vi.mock("@/lib/creative-editor/fabric/object-factory", () => ({
  createReadonlyFabricObject: createObject,
}));

const IDS = {
  document: "20000000-0000-4000-8000-000000000001",
  workspace: "20000000-0000-4000-8000-000000000002",
  brand: "20000000-0000-4000-8000-000000000003",
  project: "20000000-0000-4000-8000-000000000004",
  version: "20000000-0000-4000-8000-000000000005",
  user: "20000000-0000-4000-8000-000000000006",
  product: "20000000-0000-4000-8000-000000000007",
  logo: "20000000-0000-4000-8000-000000000008",
};

async function document() {
  const layout = await resolvePedestalTemplateLayout({
    templateVersion: 1,
    format: "INSTAGRAM_PORTRAIT",
    platform: "INSTAGRAM",
    copy: {
      headline: "A daily ritual, refined",
      supportingText: "Lightweight hydration for calm, balanced skin.",
      cta: "Discover the ritual",
      factReferences: [],
    },
    selectedAsset: { id: IDS.product, width: 1280, height: 1280 },
    logoAsset: { id: IDS.logo, width: 260, height: 100 },
    brand: {
      name: "Morrow Rituals",
      primaryColour: "#9A422C",
      accentColour: "#D8A56D",
      backgroundColour: "#241A17",
      foregroundColour: "#FFF8F0",
    },
  });
  return layoutToEditableDocument({
    layout,
    id: IDS.document,
    workspaceId: IDS.workspace,
    brandId: IDS.brand,
    projectId: IDS.project,
    baseCreativeVersionId: IDS.version,
    savedCreativeVersionId: IDS.version,
    createdBy: IDS.user,
    createdAt: "2026-07-29T12:00:00.000Z",
  });
}

describe("E2 document-to-Fabric mapping", () => {
  beforeEach(() => createObject.mockClear());

  it("maps one stable object descriptor per layer in z-order", async () => {
    const source = await document();
    const descriptor = documentToFabricDescriptor(source);
    expect(descriptor.objects).toHaveLength(source.layers.length);
    expect(
      descriptor.objects.map((object) => object.metadata.documentLayerId),
    ).toEqual(
      [...source.layers]
        .sort((left, right) => left.zIndex - right.zIndex)
        .map((layer) => layer.id),
    );
    expect(descriptor.objects.map((object) => object.zIndex)).toEqual(
      [...descriptor.objects.map((object) => object.zIndex)].sort(
        (left, right) => left - right,
      ),
    );
  });

  it("preserves text values, font tokens, geometry, colours and locking", async () => {
    const source = await document();
    const descriptor = documentToFabricDescriptor(source);
    const headline = source.layers.find(
      (layer) => layer.semanticRole === "HEADLINE",
    );
    const mapped = descriptor.objects.find(
      (object) => object.metadata.semanticRole === "HEADLINE",
    );
    expect(headline?.type).toBe("TEXT");
    expect(mapped?.kind).toBe("TEXT");
    if (headline?.type !== "TEXT" || mapped?.kind !== "TEXT") return;
    expect(mapped).toMatchObject({
      value: headline.text.value,
      fontToken: headline.text.fontToken,
      fontSize: headline.text.fontSize,
      weight: headline.text.weight,
      bounds: {
        x: headline.geometry.x,
        y: headline.geometry.y,
        width: headline.geometry.width,
        height: headline.geometry.height,
      },
      locked: headline.locked,
    });
    expect(mapped.fill).toBe(
      source.brandTokens.colours[headline.text.colourToken],
    );
  });

  it("preserves normalized image crop and calculates the matching source crop", async () => {
    const source = await document();
    const image = source.layers.find(
      (layer) => layer.semanticRole === "PRODUCT_IMAGE",
    );
    const mapped = documentToFabricDescriptor(source).objects.find(
      (object) => object.metadata.semanticRole === "PRODUCT_IMAGE",
    );
    expect(image?.type).toBe("IMAGE");
    expect(mapped?.kind).toBe("IMAGE");
    if (image?.type !== "IMAGE" || mapped?.kind !== "IMAGE") return;
    expect(mapped.crop).toEqual(image.image.crop);
    expect(
      normalizedCropToSourceRectangle({
        sourceWidth: 1280,
        sourceHeight: 1280,
        crop: mapped.crop,
      }),
    ).toEqual({
      left: Math.round(mapped.crop.x * 1280),
      top: Math.round(mapped.crop.y * 1280),
      width: Math.round(mapped.crop.width * 1280),
      height: Math.round(mapped.crop.height * 1280),
    });
  });

  it("rejects unsupported layer data before creating Fabric state", async () => {
    const invalid = structuredClone(await document()) as unknown as {
      layers: Array<Record<string, unknown>>;
    };
    invalid.layers[0]!.type = "VIDEO";
    expect(() =>
      documentToFabricDescriptor(
        invalid as unknown as Awaited<ReturnType<typeof document>>,
      ),
    ).toThrow();
  });

  it("creates canvas objects and releases all adapter state on cleanup", async () => {
    const source = await document();
    const added: unknown[] = [];
    const canvas = {
      add: (object: unknown) => added.push(object),
      renderAll: vi.fn(),
      clear: vi.fn(),
    };
    const result = await createFabricCanvasFromDocument(
      canvas as unknown as import("@/lib/creative-editor/fabric/types").FabricCanvasHandle,
      source,
      async () => ({
        url: "https://preview.invalid/asset",
        width: 1,
        height: 1,
      }),
      async () => ({ family: "Arial", fallback: "sans-serif" }),
    );
    expect(added).toHaveLength(source.layers.length);
    expect(result.objectByLayerId.size).toBe(source.layers.length);
    result.dispose();
    expect(result.objectByLayerId.size).toBe(0);
    expect(canvas.clear).toHaveBeenCalledOnce();
  });

  it("matches the structural Sharp render contract within a bounded tolerance", async () => {
    const source = await document();
    const fabric = documentToFabricDescriptor(source);
    const sharp = editableDocumentToSharpRenderSpec(source);
    expect(
      compareFabricAndSharpStructure({
        fabric,
        sharp,
        geometryTolerance: 0.01,
      }),
    ).toEqual([]);
  });
});

describe("E2 eligibility and viewport behavior", () => {
  it("enables only a complete structured document with available assets", async () => {
    const source = await document();
    expect(
      evaluateCreativeEditorEligibility({
        document: source,
        referencedAssetIds: source.sourceAssetIds,
      }),
    ).toMatchObject({ eligible: true, mode: "STRUCTURED" });
    expect(
      evaluateCreativeEditorEligibility({
        document: source,
        referencedAssetIds: [IDS.product],
      }),
    ).toEqual(unsupportedEditorEligibility("EDITOR_ASSET_UNAVAILABLE"));
  });

  it("returns stable reasons for missing, unsupported and unavailable creatives", async () => {
    expect(evaluateCreativeEditorEligibility({ document: null })).toEqual(
      unsupportedEditorEligibility("EDITOR_DOCUMENT_MISSING"),
    );
    const unsupported = structuredClone(await document());
    unsupported.template.id = "unqualified-template";
    expect(
      evaluateCreativeEditorEligibility({
        document: unsupported,
        referencedAssetIds: unsupported.sourceAssetIds,
      }),
    ).toEqual(unsupportedEditorEligibility("EDITOR_TEMPLATE_NOT_QUALIFIED"));
  });

  it("fits, clamps and zooms without changing document geometry", () => {
    expect(
      calculateFitViewport({
        documentWidth: 1080,
        documentHeight: 1350,
        viewportWidth: 900,
        viewportHeight: 700,
        padding: 50,
      }),
    ).toEqual({ zoom: 4 / 9, x: 210, y: 50 });
    expect(clampEditorZoom(0.01)).toBe(0.1);
    expect(clampEditorZoom(9)).toBe(4);
    expect(
      zoomAroundPoint({
        currentZoom: 1,
        nextZoom: 2,
        x: 100,
        y: 80,
        translateX: 20,
        translateY: 10,
      }),
    ).toEqual({ zoom: 2, translateX: -60, translateY: -60 });
  });
});
