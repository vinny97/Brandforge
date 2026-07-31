import type { ScreenshotMetadata } from "./types";

export type ScreenshotQualityResult =
  | { ready: true }
  | { ready: false; reasons: string[] };

export function assessScreenshotQuality(
  metadata: ScreenshotMetadata,
): ScreenshotQualityResult {
  const reasons: string[] = [];
  if (metadata.originalWidth < 720 || metadata.originalHeight < 480)
    reasons.push("SCREENSHOT_TOO_SMALL");
  if (
    metadata.sourceType === "website_capture" &&
    !metadata.sourceUrl?.startsWith("https://")
  )
    reasons.push("SCREENSHOT_SOURCE_URL_INVALID");
  if (
    metadata.annotations?.some(
      (item) => item.x < 0 || item.y < 0 || item.x > 1 || item.y > 1,
    )
  )
    reasons.push("SCREENSHOT_ANNOTATION_INVALID");
  return reasons.length ? { ready: false, reasons } : { ready: true };
}
