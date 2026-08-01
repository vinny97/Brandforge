import sharp from "sharp";
import type { ScreenshotPageRegion } from "./types";

function pixelRegion(
  region: ScreenshotPageRegion,
  width: number,
  height: number,
) {
  if (
    region.x < 0 ||
    region.y < 0 ||
    region.width <= 0 ||
    region.height <= 0 ||
    region.x + region.width > 1 ||
    region.y + region.height > 1
  )
    throw new Error(`Screenshot region ${region.id} is outside the image.`);
  const left = Math.min(width - 1, Math.round(region.x * width));
  const top = Math.min(height - 1, Math.round(region.y * height));
  return {
    left,
    top,
    width: Math.max(
      1,
      Math.min(width - left, Math.round(region.width * width)),
    ),
    height: Math.max(
      1,
      Math.min(height - top, Math.round(region.height * height)),
    ),
  };
}

export async function extractPageRegions(input: {
  bytes: Buffer;
  regions: ScreenshotPageRegion[];
}) {
  const metadata = await sharp(input.bytes, { failOn: "error" }).metadata();
  if (!metadata.width || !metadata.height)
    throw new Error("Screenshot dimensions could not be read.");
  return Promise.all(
    input.regions.map(async (region) => ({
      region,
      bytes: await sharp(input.bytes, { failOn: "error" })
        .extract(pixelRegion(region, metadata.width!, metadata.height!))
        .png()
        .toBuffer(),
    })),
  );
}
