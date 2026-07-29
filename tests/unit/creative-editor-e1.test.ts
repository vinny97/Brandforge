import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";

import {
  documentIdentityChecksum,
  visualContentChecksum,
} from "@/lib/creative-editor/checksum";
import { layoutToEditableDocument } from "@/lib/creative-editor/document";
import { createPedestalGeneratedDocument } from "@/lib/creative-editor/generated-document";
import { editorFontTokens } from "@/lib/creative-editor/font-registry";
import { resolvePedestalTemplateLayout } from "@/lib/creative-editor/pedestal-resolver";
import {
  editableDocumentToSharpRenderSpec,
  renderSharpCreativeSpec,
} from "@/lib/creative-editor/sharp-render-spec";
import {
  validateEditableCreativeDocument,
  validateEditableDocumentAssets,
  validateResolvedCreativeLayout,
} from "@/lib/creative-editor/validation";
import { pilotTemplateDefinitions } from "@/lib/templates/pilot-template-definitions";
import { SharpSvgTemplateRendererV2 } from "@/lib/templates/sharp-svg-renderer-v2";

const IDS = {
  document: "10000000-0000-4000-8000-000000000001",
  workspace: "10000000-0000-4000-8000-000000000002",
  brand: "10000000-0000-4000-8000-000000000003",
  project: "10000000-0000-4000-8000-000000000004",
  version: "10000000-0000-4000-8000-000000000005",
  user: "10000000-0000-4000-8000-000000000006",
  product: "10000000-0000-4000-8000-000000000007",
  logo: "10000000-0000-4000-8000-000000000008",
};

const brand = {
  name: "Morrow Rituals",
  primaryColour: "#9A422C",
  accentColour: "#D8A56D",
  backgroundColour: "#241A17",
  foregroundColour: "#FFF8F0",
};

const normalCopy = {
  headline: "A daily ritual, refined",
  supportingText:
    "Lightweight hydration for skin that feels calm, balanced and cared for.",
  cta: "Discover the ritual",
  factReferences: [],
};

let productBytes: Buffer;
let logoBytes: Buffer;
let transparentProductBytes: Buffer;

beforeAll(async () => {
  productBytes = await sharp({
    create: {
      width: 1280,
      height: 1280,
      channels: 4,
      background: "#B87333",
    },
  })
    .png()
    .toBuffer();
  logoBytes = await sharp({
    create: {
      width: 260,
      height: 100,
      channels: 4,
      background: "#FFF8F0",
    },
  })
    .png()
    .toBuffer();
  transparentProductBytes = await sharp({
    create: {
      width: 1280,
      height: 1280,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      {
        input: Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="1280"><rect x="430" y="160" width="420" height="960" rx="100" fill="#C46E32"/></svg>',
        ),
      },
    ])
    .png()
    .toBuffer();
});

async function resolved(
  overrides: Partial<Parameters<typeof resolvePedestalTemplateLayout>[0]> = {},
) {
  return resolvePedestalTemplateLayout({
    templateVersion: 1,
    format: "INSTAGRAM_PORTRAIT",
    platform: "INSTAGRAM",
    copy: normalCopy,
    selectedAsset: { id: IDS.product, width: 1280, height: 1280 },
    logoAsset: { id: IDS.logo, width: 260, height: 100 },
    brand,
    ...overrides,
  });
}

async function document() {
  return layoutToEditableDocument({
    layout: await resolved(),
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

describe("E1 shared creative contract", () => {
  it("produces stable layer IDs and deterministic layout-to-document conversion", async () => {
    const first = await resolved();
    const second = await resolved();
    expect(first.layers.map((layer) => layer.id)).toEqual(
      second.layers.map((layer) => layer.id),
    );
    expect(
      layoutToEditableDocument({
        layout: first,
        id: IDS.document,
        workspaceId: IDS.workspace,
        brandId: IDS.brand,
        projectId: IDS.project,
        baseCreativeVersionId: IDS.version,
        savedCreativeVersionId: IDS.version,
        createdBy: IDS.user,
        createdAt: "2026-07-29T12:00:00.000Z",
      }),
    ).toEqual(await document());
  });

  it("creates an immutable generated document and matching render spec before persistence", async () => {
    const generated = await createPedestalGeneratedDocument({
      documentId: IDS.document,
      workspaceId: IDS.workspace,
      brandId: IDS.brand,
      projectId: IDS.project,
      creativeVersionId: IDS.version,
      createdBy: IDS.user,
      createdAt: "2026-07-29T12:00:00.000Z",
      format: "INSTAGRAM_PORTRAIT",
      platform: "INSTAGRAM",
      copy: normalCopy,
      selectedAsset: { id: IDS.product, width: 1280, height: 1280 },
      logoAsset: { id: IDS.logo, width: 260, height: 100 },
      brand,
    });
    expect(generated.document.status).toBe("SAVED");
    expect(generated.document.savedCreativeVersionId).toBe(IDS.version);
    expect(generated.renderSpec.layers.map((layer) => layer.id)).toEqual(
      generated.document.layers.map((layer) => layer.id),
    );
    expect(generated.documentChecksum).toMatch(/^[a-f0-9]{64}$/);
    expect(generated.visualChecksum).toBe(
      visualContentChecksum(generated.document),
    );
  });

  it("separates identity and visual checksums and excludes timestamps from visual identity", async () => {
    const first = await document();
    const later = {
      ...first,
      createdAt: "2026-07-30T12:00:00.000Z",
      updatedAt: "2026-07-30T12:00:00.000Z",
    };
    expect(visualContentChecksum(first)).toBe(visualContentChecksum(later));
    expect(documentIdentityChecksum(first)).toBe(
      documentIdentityChecksum(later),
    );
    expect(visualContentChecksum(first)).toMatch(/^[a-f0-9]{64}$/);
  });

  it("exposes only a bounded, verified editor font token", () => {
    expect(editorFontTokens()).toEqual([
      expect.objectContaining({
        id: "system-arial",
        serverFontIdentifier: "Arial",
        supportedWeights: [400, 700],
        editorEligible: true,
      }),
    ]);
    expect(editorFontTokens()[0]).not.toHaveProperty("serverPathReference");
  });

  it("rejects invalid font and colour tokens", async () => {
    const valid = await document();
    const headlineIndex = valid.layers.findIndex(
      (layer) => layer.semanticRole === "HEADLINE",
    );
    const headline = valid.layers[headlineIndex]!;
    if (headline.type !== "TEXT") throw new Error("Missing headline.");
    const invalidFont = structuredClone(valid);
    const fontLayer = invalidFont.layers[headlineIndex]!;
    if (fontLayer.type !== "TEXT") throw new Error("Missing headline.");
    fontLayer.text.fontToken = "unapproved-font";
    expect(() => validateEditableCreativeDocument(invalidFont)).toThrow(
      "Font token",
    );
    const invalidColour = structuredClone(valid);
    const colourLayer = invalidColour.layers[headlineIndex]!;
    if (colourLayer.type !== "TEXT") throw new Error("Missing headline.");
    colourLayer.text.colourToken = "brand.unapproved";
    expect(() => validateEditableCreativeDocument(invalidColour)).toThrow(
      "invalid colour token",
    );
  });

  it("rejects duplicate IDs, duplicate z-indexes, and invalid crops", async () => {
    const duplicate = structuredClone(await document());
    duplicate.layers[1]!.id = duplicate.layers[0]!.id;
    expect(() => validateEditableCreativeDocument(duplicate)).toThrow(
      "Duplicate layer ID",
    );
    const duplicateZ = structuredClone(await document());
    duplicateZ.layers[1]!.zIndex = duplicateZ.layers[0]!.zIndex;
    expect(() => validateEditableCreativeDocument(duplicateZ)).toThrow(
      "Duplicate z-index",
    );
    const crop = structuredClone(await document());
    const image = crop.layers.find((layer) => layer.type === "IMAGE")!;
    if (image.type !== "IMAGE") throw new Error("Missing image.");
    image.image.crop.x = 0.8;
    image.image.crop.width = 0.5;
    expect(() => validateEditableCreativeDocument(crop)).toThrow(
      "Crop coordinates",
    );
  });

  it("requires all pedestal layers and keeps protected layers immutable", async () => {
    const missing = structuredClone(await document());
    missing.layers = missing.layers.filter(
      (layer) => layer.binding.templateElementKey !== "headline",
    );
    expect(() => validateEditableCreativeDocument(missing)).toThrow(
      "Required pedestal layer headline",
    );
    const editable = structuredClone(await document());
    const protectedLayer = editable.layers.find(
      (layer) => layer.binding.templateElementKey === "imageScrim",
    )!;
    protectedLayer.locked = false;
    protectedLayer.constraints.movable = true;
    expect(() => validateEditableCreativeDocument(editable)).toThrow(
      "cannot become editable",
    );
  });

  it("rejects cross-tenant and pending assets for immutable saved documents", async () => {
    const saved = await document();
    const validAssets = saved.sourceAssetIds.map((id) => ({
      id,
      workspaceId: IDS.workspace,
      brandId: IDS.brand,
      approvalStatus: "APPROVED" as const,
      eligibilityStatus: "READY_TO_USE" as const,
      doNotUse: false,
    }));
    expect(
      validateEditableDocumentAssets({
        document: saved,
        workspaceId: IDS.workspace,
        brandId: IDS.brand,
        assets: validAssets,
      }),
    ).toEqual(saved);
    expect(() =>
      validateEditableDocumentAssets({
        document: saved,
        workspaceId: IDS.workspace,
        brandId: IDS.brand,
        assets: [
          { ...validAssets[0]!, workspaceId: IDS.project },
          validAssets[1]!,
        ],
      }),
    ).toThrow("outside the document tenant");
    expect(() =>
      validateEditableDocumentAssets({
        document: saved,
        workspaceId: IDS.workspace,
        brandId: IDS.brand,
        assets: [
          {
            ...validAssets[0]!,
            approvalStatus: "PENDING",
            eligibilityStatus: "NEEDS_REVIEW",
          },
          validAssets[1]!,
        ],
      }),
    ).toThrow("must be approved and ready to use");
  });

  it("fails unsupported template and document schema versions safely", async () => {
    await expect(
      resolved({ templateVersion: 2 }),
    ).rejects.toThrow("Unsupported pedestal template version");
    const unsupported = { ...(await document()), schemaVersion: 2 };
    expect(() => validateEditableCreativeDocument(unsupported)).toThrow();
  });

  it("resolves the complete expected layer set in square, portrait, transparent, and night variants", async () => {
    for (const format of [
      "INSTAGRAM_SQUARE",
      "INSTAGRAM_PORTRAIT",
    ] as const) {
      for (const variant of [
        "WARM",
        "NIGHT",
        "TRANSPARENT_PRODUCT",
      ] as const) {
        const layout = await resolved({ format, variant });
        expect(validateResolvedCreativeLayout(layout)).toEqual(layout);
        expect(
          layout.layers.map((layer) => layer.binding.templateElementKey),
        ).toEqual([
          "canvasBackground",
          "primaryProduct",
          "imageScrim",
          "pedestalDecoration",
          "brandWordmark",
          "headline",
          "supportingText",
          "cta",
          "logoAsset",
        ]);
      }
    }
  });

  it("preserves every layer geometry value in the Sharp render spec", async () => {
    const layout = await resolved();
    const spec = editableDocumentToSharpRenderSpec(layout);
    expect(
      spec.layers.map((layer) => ({
        id: layer.id,
        geometry: layer.geometry,
      })),
    ).toEqual(
      layout.layers.map((layer) => ({
        id: layer.id,
        geometry: layer.geometry,
      })),
    );
  });

  it("renders square, portrait, night, and transparent-product fixtures successfully", async () => {
    const fixtures = [
      {
        format: "INSTAGRAM_SQUARE" as const,
        variant: "WARM" as const,
        bytes: productBytes,
        fixtureBrand: brand,
      },
      {
        format: "INSTAGRAM_PORTRAIT" as const,
        variant: "NIGHT" as const,
        bytes: productBytes,
        fixtureBrand: {
          ...brand,
          primaryColour: "#385F7A",
          accentColour: "#A9D7E8",
          backgroundColour: "#101D27",
        },
      },
      {
        format: "INSTAGRAM_PORTRAIT" as const,
        variant: "TRANSPARENT_PRODUCT" as const,
        bytes: transparentProductBytes,
        fixtureBrand: brand,
      },
    ];
    for (const fixture of fixtures) {
      const layout = await resolved({
        format: fixture.format,
        variant: fixture.variant,
        brand: fixture.fixtureBrand,
      });
      const result = await renderSharpCreativeSpec({
        spec: editableDocumentToSharpRenderSpec(layout),
        assets: new Map([
          [IDS.product, fixture.bytes],
          [IDS.logo, logoBytes],
        ]),
      });
      const metadata = await sharp(result.bytes).metadata();
      expect(metadata.width).toBe(layout.format.width);
      expect(metadata.height).toBe(layout.format.height);
      expect(metadata.format).toBe("png");
    }
  });

  it("keeps the renderer entry point pixel-equivalent to the shared render spec", async () => {
    const layout = await resolved();
    const direct = await renderSharpCreativeSpec({
      spec: editableDocumentToSharpRenderSpec(layout),
      assets: new Map([
        [IDS.product, productBytes],
        [IDS.logo, logoBytes],
      ]),
    });
    const renderer = await new SharpSvgTemplateRendererV2().render({
      template: {
        ...pilotTemplateDefinitions[0]!,
        status: "QUALIFIED",
      },
      format: "INSTAGRAM_PORTRAIT",
      platform: "INSTAGRAM",
      brand: {
        ...brand,
        headingFont: "Arial",
        bodyFont: "Arial",
      },
      approvedImages: [productBytes],
      approvedImageAssetIds: [IDS.product],
      logo: logoBytes,
      logoAssetId: IDS.logo,
      copy: normalCopy,
    });
    const [directPixels, rendererPixels] = await Promise.all([
      sharp(direct.bytes).raw().toBuffer(),
      sharp(renderer.bytes).raw().toBuffer(),
    ]);
    expect(directPixels.byteLength).toBe(rendererPixels.byteLength);
    const difference = directPixels.map((value, index) =>
      Math.abs(value - rendererPixels[index]!),
    );
    expect(
      difference.reduce((maximum, value) => Math.max(maximum, value), 0),
    ).toBe(0);
  });
});

describe("E1 measured pedestal text fitting", () => {
  it("accepts short, maximum-length, long-word, and multiline headlines without clipping", async () => {
    for (const headline of [
      "Simple care",
      "A".repeat(52),
      "Supercalifragilisticexpialidociouscare",
      "A replenishing ritual for everyday balance",
    ]) {
      const layout = await resolved({
        copy: { ...normalCopy, headline },
      });
      const layer = layout.layers.find(
        (candidate) => candidate.semanticRole === "HEADLINE",
      )!;
      if (layer.type !== "TEXT") throw new Error("Missing headline.");
      expect(layer.text.overflow).toBe(false);
      expect(layer.text.measuredWidth).toBeLessThanOrEqual(
        layer.geometry.width,
      );
      expect(layer.text.measuredHeight).toBeLessThanOrEqual(
        layer.geometry.height,
      );
    }
  });

  it("rejects one-character-over, supporting-copy overflow, and CTA overflow", async () => {
    await expect(
      resolved({
        copy: { ...normalCopy, headline: "A".repeat(53) },
      }),
    ).rejects.toThrow("HEADLINE_TOO_LONG");
    await expect(
      resolved({
        copy: { ...normalCopy, supportingText: "B".repeat(121) },
      }),
    ).rejects.toThrow("SUPPORTING_TEXT_TOO_LONG");
    await expect(
      resolved({
        copy: { ...normalCopy, cta: "C".repeat(29) },
      }),
    ).rejects.toThrow("CTA_TOO_LONG");
  });
});
