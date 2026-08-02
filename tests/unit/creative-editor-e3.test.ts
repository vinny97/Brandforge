import { describe, expect, it } from "vitest";

import { layoutToEditableDocument } from "@/lib/creative-editor/document";
import {
  applyCreativeEditBatch,
  applyCreativeEditOperation,
  CreativeEditError,
  creativeEditOperationSchema,
  type CreativeEditOperation,
} from "@/lib/creative-editor/operations";
import { resolvePedestalTemplateLayout } from "@/lib/creative-editor/pedestal-resolver";
import { calculateSnappedPosition } from "@/lib/creative-editor/snapping";

const IDS = {
  document: "40000000-0000-4000-8000-000000000001",
  workspace: "40000000-0000-4000-8000-000000000002",
  brand: "40000000-0000-4000-8000-000000000003",
  project: "40000000-0000-4000-8000-000000000004",
  version: "40000000-0000-4000-8000-000000000005",
  user: "40000000-0000-4000-8000-000000000006",
  product: "40000000-0000-4000-8000-000000000007",
  logo: "40000000-0000-4000-8000-000000000008",
  replacement: "40000000-0000-4000-8000-000000000009",
};

let operationSequence = 100;
function operationBase(
  layerId: string,
  source: CreativeEditOperation["source"] = "DIRECT_CONTROL",
) {
  operationSequence += 1;
  return {
    layerId,
    source,
    clientOperationId: `40000000-0000-4000-8000-${String(operationSequence).padStart(12, "0")}`,
  };
}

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

describe("E3 structured edit operations", () => {
  it("accepts only strict, bounded operation payloads", async () => {
    const source = await document();
    const headline = source.layers.find(
      (layer) => layer.semanticRole === "HEADLINE",
    )!;
    expect(
      creativeEditOperationSchema.parse({
        ...operationBase(headline.id),
        type: "MOVE_LAYER",
        previousValue: {
          x: headline.geometry.x,
          y: headline.geometry.y,
        },
        requestedValue: {
          x: headline.geometry.x,
          y: headline.geometry.y + 4,
        },
      }),
    ).toMatchObject({ type: "MOVE_LAYER", layerId: headline.id });
    expect(() =>
      creativeEditOperationSchema.parse({
        ...operationBase(headline.id),
        type: "MOVE_LAYER",
        previousValue: { x: 0, y: 0 },
        requestedValue: { x: 1, y: 1 },
        script: "alert(1)",
      }),
    ).toThrow();
  });

  it("moves and resizes editable layers within safe bounds", async () => {
    const source = await document();
    const headline = source.layers.find(
      (layer) => layer.semanticRole === "HEADLINE",
    )!;
    const moved = applyCreativeEditOperation(source, {
      ...operationBase(headline.id, "DIRECT_CANVAS"),
      type: "MOVE_LAYER",
      previousValue: {
        x: headline.geometry.x,
        y: headline.geometry.y,
      },
      requestedValue: {
        x: headline.geometry.x,
        y: headline.geometry.y + 4,
      },
    });
    expect(
      moved.layers.find((layer) => layer.id === headline.id)!.geometry.y,
    ).toBe(headline.geometry.y + 4);
    const movedHeadline = moved.layers.find(
      (layer) => layer.id === headline.id,
    )!;
    const resized = applyCreativeEditOperation(moved, {
      ...operationBase(headline.id),
      type: "RESIZE_LAYER",
      previousValue: {
        x: movedHeadline.geometry.x,
        y: movedHeadline.geometry.y,
        width: movedHeadline.geometry.width,
        height: movedHeadline.geometry.height,
      },
      requestedValue: {
        x: movedHeadline.geometry.x,
        y: movedHeadline.geometry.y,
        width: movedHeadline.geometry.width - 20,
        height: movedHeadline.geometry.height,
      },
    });
    expect(
      resized.layers.find((layer) => layer.id === headline.id)!.geometry.width,
    ).toBe(headline.geometry.width - 20);
  });

  it("moves and resizes the product image as a template object", async () => {
    const source = await document();
    const product = source.layers.find(
      (layer) => layer.semanticRole === "PRODUCT_IMAGE",
    );
    if (!product || product.type !== "IMAGE")
      throw new Error("Missing product image.");

    expect(product.locked).toBe(false);
    expect(product.constraints).toMatchObject({
      movable: true,
      resizable: true,
      replaceable: true,
    });

    const moved = applyCreativeEditOperation(source, {
      ...operationBase(product.id, "DIRECT_CANVAS"),
      type: "MOVE_LAYER",
      previousValue: { x: product.geometry.x, y: product.geometry.y },
      requestedValue: { x: product.geometry.x - 24, y: product.geometry.y + 18 },
    });
    const movedProduct = moved.layers.find((layer) => layer.id === product.id);
    if (!movedProduct || movedProduct.type !== "IMAGE")
      throw new Error("Missing moved product image.");
    expect(movedProduct.geometry).toMatchObject({
      x: product.geometry.x - 24,
      y: product.geometry.y + 18,
    });

    const resized = applyCreativeEditOperation(moved, {
      ...operationBase(product.id, "DIRECT_CANVAS"),
      type: "RESIZE_LAYER",
      previousValue: {
        x: movedProduct.geometry.x,
        y: movedProduct.geometry.y,
        width: movedProduct.geometry.width,
        height: movedProduct.geometry.height,
      },
      requestedValue: {
        x: movedProduct.geometry.x,
        y: movedProduct.geometry.y,
        width: movedProduct.geometry.width - 54,
        height: movedProduct.geometry.height - 38,
      },
    });
    expect(
      resized.layers.find((layer) => layer.id === product.id)!.geometry,
    ).toMatchObject({
      width: product.geometry.width - 54,
      height: product.geometry.height - 38,
    });
  });

  it("rejects stale operations, unsafe bounds, locked layers and rotation", async () => {
    const source = await document();
    const headline = source.layers.find(
      (layer) => layer.semanticRole === "HEADLINE",
    )!;
    expect(() =>
      applyCreativeEditOperation(source, {
        ...operationBase(headline.id),
        type: "MOVE_LAYER",
        previousValue: { x: -1, y: -1 },
        requestedValue: {
          x: headline.geometry.x,
          y: headline.geometry.y + 1,
        },
      }),
    ).toThrowError(
      expect.objectContaining({ code: "EDIT_PRECONDITION_FAILED" }),
    );
    expect(() =>
      applyCreativeEditOperation(source, {
        ...operationBase(headline.id),
        type: "MOVE_LAYER",
        previousValue: {
          x: headline.geometry.x,
          y: headline.geometry.y,
        },
        requestedValue: { x: -500, y: -500 },
      }),
    ).toThrowError(expect.objectContaining({ code: "EDIT_GEOMETRY_INVALID" }));
    expect(() =>
      applyCreativeEditOperation(source, {
        ...operationBase(headline.id),
        type: "ROTATE_LAYER",
        previousValue: 0,
        requestedValue: 15,
      }),
    ).toThrowError(
      expect.objectContaining({ code: "EDIT_OPERATION_NOT_ALLOWED" }),
    );
    const locked = applyCreativeEditOperation(source, {
      ...operationBase(headline.id),
      type: "LOCK_LAYER",
      previousValue: false,
      requestedValue: true,
    });
    expect(() =>
      applyCreativeEditOperation(locked, {
        ...operationBase(headline.id),
        type: "MOVE_LAYER",
        previousValue: {
          x: headline.geometry.x,
          y: headline.geometry.y,
        },
        requestedValue: {
          x: headline.geometry.x,
          y: headline.geometry.y + 1,
        },
      }),
    ).toThrowError(expect.objectContaining({ code: "EDIT_LAYER_LOCKED" }));
  });

  it("applies server-measured text and rejects text without a valid fit", async () => {
    const source = await document();
    const headline = source.layers.find(
      (layer) => layer.semanticRole === "HEADLINE",
    )!;
    if (headline.type !== "TEXT") throw new Error("Missing headline.");
    const updated = applyCreativeEditOperation(
      source,
      {
        ...operationBase(headline.id),
        type: "UPDATE_TEXT",
        previousValue: headline.text.value,
        requestedValue: "A calmer daily ritual",
      },
      {
        textFit: {
          lines: ["A calmer daily ritual"],
          overflow: false,
          fontSize: headline.text.fontSize,
          width: 620,
          height: 84,
        },
      },
    );
    const updatedHeadline = updated.layers.find(
      (layer) => layer.id === headline.id,
    )!;
    expect(updatedHeadline.type).toBe("TEXT");
    if (updatedHeadline.type === "TEXT")
      expect(updatedHeadline.text).toMatchObject({
        value: "A calmer daily ritual",
        measuredLines: ["A calmer daily ritual"],
        measuredWidth: 620,
        overflow: false,
      });
    expect(() =>
      applyCreativeEditOperation(source, {
        ...operationBase(headline.id),
        type: "UPDATE_TEXT",
        previousValue: headline.text.value,
        requestedValue: "An impossibly long headline",
      }),
    ).toThrowError(expect.objectContaining({ code: "EDIT_TEXT_CANNOT_FIT" }));
  });

  it("enforces font and colour allowlists", async () => {
    const source = await document();
    const headline = source.layers.find(
      (layer) => layer.semanticRole === "HEADLINE",
    )!;
    if (headline.type !== "TEXT") throw new Error("Missing headline.");
    expect(() =>
      applyCreativeEditOperation(
        source,
        {
          ...operationBase(headline.id),
          type: "CHANGE_FONT",
          previousValue: headline.text.fontToken,
          requestedValue: "unapproved-font",
        },
        {
          textFit: {
            lines: headline.text.measuredLines,
            overflow: false,
            fontSize: headline.text.fontSize,
            width: headline.text.measuredWidth,
            height: headline.text.measuredHeight,
          },
        },
      ),
    ).toThrowError(expect.objectContaining({ code: "EDIT_FONT_NOT_ALLOWED" }));
    expect(() =>
      applyCreativeEditOperation(source, {
        ...operationBase(headline.id),
        type: "CHANGE_COLOUR",
        target: "TEXT",
        previousValue: headline.text.colourToken,
        requestedValue: "brand.accent",
      }),
    ).toThrowError(
      expect.objectContaining({ code: "EDIT_COLOUR_NOT_ALLOWED" }),
    );
  });

  it("replaces and crops images only with eligible same-tenant assets", async () => {
    const source = await document();
    const image = source.layers.find(
      (layer) => layer.semanticRole === "PRODUCT_IMAGE",
    )!;
    if (image.type !== "IMAGE") throw new Error("Missing product image.");
    const eligible = {
      id: IDS.replacement,
      workspaceId: IDS.workspace,
      brandId: IDS.brand,
      approvalStatus: "APPROVED" as const,
      eligibilityStatus: "READY_TO_USE" as const,
      doNotUse: false,
    };
    const replaced = applyCreativeEditOperation(
      source,
      {
        ...operationBase(image.id),
        type: "REPLACE_IMAGE",
        previousValue: image.image.assetId,
        requestedValue: IDS.replacement,
      },
      { eligibleAssets: [eligible] },
    );
    const replacedImage = replaced.layers.find(
      (layer) => layer.id === image.id,
    )!;
    expect(replacedImage.type).toBe("IMAGE");
    if (replacedImage.type !== "IMAGE") return;
    expect(replacedImage.image).toMatchObject({
      assetId: IDS.replacement,
      crop: { x: 0, y: 0, width: 1, height: 1 },
    });
    expect(replaced.sourceAssetIds).toContain(IDS.replacement);
    expect(replaced.sourceAssetIds).not.toContain(IDS.product);

    const cropped = applyCreativeEditOperation(replaced, {
      ...operationBase(image.id),
      type: "SET_CROP",
      previousValue: replacedImage.image.crop,
      requestedValue: { x: 0.1, y: 0.1, width: 0.8, height: 0.8 },
    });
    const croppedImage = cropped.layers.find((layer) => layer.id === image.id)!;
    if (croppedImage.type === "IMAGE")
      expect(croppedImage.image.focalPoint).toEqual({ x: 0.5, y: 0.5 });

    for (const invalid of [
      { ...eligible, workspaceId: crypto.randomUUID() },
      { ...eligible, doNotUse: true },
      { ...eligible, approvalStatus: "REJECTED" as const },
    ])
      expect(() =>
        applyCreativeEditOperation(
          source,
          {
            ...operationBase(image.id),
            type: "REPLACE_IMAGE",
            previousValue: image.image.assetId,
            requestedValue: IDS.replacement,
          },
          { eligibleAssets: [invalid] },
        ),
      ).toThrowError(
        expect.objectContaining({ code: "EDIT_ASSET_NOT_ELIGIBLE" }),
      );
  });

  it("supports protected visibility, locking, reset and atomic batches", async () => {
    const source = await document();
    const supporting = source.layers.find(
      (layer) => layer.semanticRole === "BODY_TEXT",
    )!;
    const hidden = applyCreativeEditOperation(source, {
      ...operationBase(supporting.id),
      type: "HIDE_LAYER",
      previousValue: true,
      requestedValue: false,
    });
    expect(
      hidden.layers.find((layer) => layer.id === supporting.id)!.visible,
    ).toBe(false);
    const reset = applyCreativeEditOperation(
      hidden,
      {
        ...operationBase(supporting.id),
        type: "RESET_LAYER",
        previousValue: hidden.layers.find(
          (layer) => layer.id === supporting.id,
        )!,
        requestedValue: "GENERATED_DOCUMENT",
      },
      { resetDocument: source },
    );
    expect(
      reset.layers.find((layer) => layer.id === supporting.id)!.visible,
    ).toBe(true);

    const background = source.layers.find(
      (layer) => layer.semanticRole === "BACKGROUND",
    )!;
    expect(() =>
      applyCreativeEditOperation(source, {
        ...operationBase(background.id),
        type: "UNLOCK_LAYER",
        previousValue: true,
        requestedValue: false,
      }),
    ).toThrowError(
      expect.objectContaining({ code: "EDIT_OPERATION_NOT_ALLOWED" }),
    );

    const headline = source.layers.find(
      (layer) => layer.semanticRole === "HEADLINE",
    )!;
    const operations: CreativeEditOperation[] = [
      {
        ...operationBase(headline.id),
        type: "MOVE_LAYER",
        previousValue: {
          x: headline.geometry.x,
          y: headline.geometry.y,
        },
        requestedValue: {
          x: headline.geometry.x,
          y: headline.geometry.y + 2,
        },
      },
      {
        ...operationBase(background.id),
        type: "UNLOCK_LAYER",
        previousValue: true,
        requestedValue: false,
      },
    ];
    expect(() =>
      applyCreativeEditBatch({ document: source, operations }),
    ).toThrow(CreativeEditError);
    expect(
      source.layers.find((layer) => layer.id === headline.id)!.geometry.y,
    ).toBe(headline.geometry.y);
  });
});

describe("E3 snapping", () => {
  it("snaps to the closest layout anchor and supports bypass", async () => {
    const source = await document();
    const headline = source.layers.find(
      (layer) => layer.semanticRole === "HEADLINE",
    )!;
    const requested = {
      x: source.policy.safeArea.x + 3,
      y: headline.geometry.y,
    };
    const snapped = calculateSnappedPosition({
      document: source,
      layer: headline,
      requested,
    });
    expect(snapped.position.x).toBe(source.policy.safeArea.x);
    expect(snapped.guides).toContainEqual({
      orientation: "VERTICAL",
      position: source.format.width / 2,
      source: "CANVAS",
    });
    expect(
      calculateSnappedPosition({
        document: source,
        layer: headline,
        requested,
        bypass: true,
      }),
    ).toEqual({ position: requested, guides: [] });
  });
});
