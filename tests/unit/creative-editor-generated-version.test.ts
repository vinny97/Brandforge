import sharp from "sharp";
import { beforeAll, describe, expect, it, vi } from "vitest";

import {
  persistRenderedPedestalVersion,
  type GeneratedPedestalVersionDependencies,
} from "@/lib/creative-editor/generated-version-service";

const id = (suffix: string) =>
  `20000000-0000-4000-8000-${suffix.padStart(12, "0")}`;

let rendered: Buffer;

beforeAll(async () => {
  rendered = await sharp({
    create: {
      width: 1080,
      height: 1350,
      channels: 4,
      background: "#241A17",
    },
  })
    .png()
    .toBuffer();
});

function request() {
  return {
    qaPassed: true,
    workspaceId: id("1"),
    brandId: id("2"),
    projectId: id("3"),
    creativeVersionId: id("4"),
    documentId: id("5"),
    createdBy: id("6"),
    createdAt: "2026-07-29T12:00:00.000Z",
    format: "INSTAGRAM_PORTRAIT" as const,
    platform: "INSTAGRAM" as const,
    copy: {
      headline: "A daily ritual, refined",
      supportingText: "Simple care for every day.",
      cta: "Discover more",
      factReferences: [],
    },
    selectedAsset: { id: id("7"), width: 1280, height: 1280 },
    brand: {
      name: "Morrow Rituals",
      primaryColour: "#9A422C",
      accentColour: "#D8A56D",
      backgroundColour: "#241A17",
      foregroundColour: "#FFF8F0",
    },
    rendered: {
      bytes: rendered,
      mimeType: "image/png" as const,
      width: 1080,
      height: 1350,
      metadata: {},
    },
    version: {
      versionNumber: 1,
      changeType: "INITIAL",
      headline: "A daily ritual, refined",
      supportingCopy: "Simple care for every day.",
      callToAction: "Discover more",
      caption: "A daily ritual.",
      hashtags: ["#ritual"],
      creativeBrief: {},
      templateKey: "product-spotlight",
    },
    finalAssetId: id("8"),
  };
}

function dependencies(
  persist = vi.fn().mockResolvedValue({
    creativeVersionId: id("4"),
    editableDocumentId: id("5"),
  }),
) {
  return {
    storeFinalAsset: vi.fn().mockResolvedValue({
      bucket: "brandforge-assets",
      path: "workspaces/final.png",
    }),
    createFinalAssetRecord: vi.fn().mockResolvedValue(undefined),
    persistVersionAndDocument: persist,
    deleteFinalAssetRecord: vi.fn().mockResolvedValue(undefined),
    deleteStoredFinalAsset: vi.fn().mockResolvedValue(undefined),
  } satisfies GeneratedPedestalVersionDependencies;
}

describe("generated pedestal version transaction boundary", () => {
  it("stores the final asset before atomically creating the version and document", async () => {
    const deps = dependencies();
    const result = await persistRenderedPedestalVersion(request(), deps);
    expect(result).toEqual(
      expect.objectContaining({
        creativeVersionId: id("4"),
        editableDocumentId: id("5"),
        finalAssetId: id("8"),
      }),
    );
    expect(deps.storeFinalAsset).toHaveBeenCalledOnce();
    expect(deps.createFinalAssetRecord).toHaveBeenCalledOnce();
    expect(deps.persistVersionAndDocument).toHaveBeenCalledOnce();
    expect(deps.deleteFinalAssetRecord).not.toHaveBeenCalled();
  });

  it("deletes the just-created asset and stored bytes if the database transaction fails", async () => {
    const deps = dependencies(
      vi.fn().mockRejectedValue(new Error("transaction failed")),
    );
    await expect(
      persistRenderedPedestalVersion(request(), deps),
    ).rejects.toThrow("transaction failed");
    expect(deps.deleteFinalAssetRecord).toHaveBeenCalledWith(id("8"));
    expect(deps.deleteStoredFinalAsset).toHaveBeenCalledWith(
      "workspaces/final.png",
    );
  });

  it("does not store anything until QA has passed", async () => {
    const deps = dependencies();
    await expect(
      persistRenderedPedestalVersion(
        { ...request(), qaPassed: false },
        deps,
      ),
    ).rejects.toThrow("before QA passes");
    expect(deps.storeFinalAsset).not.toHaveBeenCalled();
    expect(deps.persistVersionAndDocument).not.toHaveBeenCalled();
  });
});
