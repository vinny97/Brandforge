import { describe, expect, it } from "vitest";
import sharp from "sharp";
import {
  assetVariationTypes,
  buildAssetVariationProvenance,
  renderAssetVariation,
} from "@/lib/creatives/assets/variations";

async function source(colour: string) {
  return sharp({
    create: { width: 640, height: 800, channels: 3, background: colour },
  })
    .png()
    .toBuffer();
}

describe("real asset variation engine", () => {
  it("supports every planned transformation type", () => {
    expect(assetVariationTypes).toEqual([
      "crop",
      "zoom",
      "background_blur",
      "browser_frame",
      "device_frame",
      "annotation",
      "branded_backdrop",
      "collage",
      "split_comparison",
      "detail_focus",
    ]);
  });

  it("renders crops, blurred backdrops, frames, annotations and collages", async () => {
    const sources = [await source("#ff5c35"), await source("#75479a")];
    for (const type of assetVariationTypes) {
      const result = await renderAssetVariation({
        type,
        sources,
        crop: ["crop", "zoom", "detail_focus"].includes(type)
          ? { x: 0.1, y: 0.1, width: 0.8, height: 0.8 }
          : null,
        parameters: {
          outputWidth: 720,
          outputHeight: 900,
          annotations:
            type === "annotation"
              ? [
                  {
                    type: "highlight",
                    x: 0.1,
                    y: 0.1,
                    width: 0.3,
                    height: 0.2,
                  },
                ]
              : undefined,
        },
      });
      const metadata = await sharp(result.bytes).metadata();
      expect(metadata).toMatchObject({
        width: 720,
        height: 900,
        format: "png",
      });
    }
  }, 20_000);

  it("retains full, reproducible provenance", () => {
    expect(
      buildAssetVariationProvenance({
        sourceAssetIds: ["source-1", "source-2"],
        type: "split_comparison",
        parameters: { outputWidth: 1080, outputHeight: 1350, gap: 20 },
        crop: { x: 0, y: 0, width: 1, height: 1 },
        createdAssetId: "created-1",
        generatedAt: "2026-08-01T12:00:00.000Z",
      }),
    ).toEqual({
      originalAssetId: "source-1",
      originalAssetIds: ["source-1", "source-2"],
      transformationType: "split_comparison",
      transformationParameters: {
        outputWidth: 1080,
        outputHeight: 1350,
        gap: 20,
      },
      cropCoordinates: { x: 0, y: 0, width: 1, height: 1 },
      createdAssetId: "created-1",
      generatedAt: "2026-08-01T12:00:00.000Z",
    });
  });
});
