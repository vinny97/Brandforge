import sharp from "sharp";
import type { ScreenshotAnnotation } from "./types";

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function box(annotation: ScreenshotAnnotation, width: number, height: number) {
  const x = Math.round(annotation.x * width);
  const y = Math.round(annotation.y * height);
  const boxWidth = Math.max(1, Math.round((annotation.width ?? 0.18) * width));
  const boxHeight = Math.max(
    1,
    Math.round((annotation.height ?? 0.1) * height),
  );
  if (
    annotation.x < 0 ||
    annotation.y < 0 ||
    x + boxWidth > width ||
    y + boxHeight > height
  )
    throw new Error("Screenshot annotation is outside the image.");
  return { x, y, width: boxWidth, height: boxHeight };
}

export async function annotateScreenshot(input: {
  bytes: Buffer;
  annotations: ScreenshotAnnotation[];
  colour?: string;
}) {
  const metadata = await sharp(input.bytes, { failOn: "error" }).metadata();
  if (!metadata.width || !metadata.height)
    throw new Error("Screenshot dimensions could not be read.");
  const width = metadata.width;
  const height = metadata.height;
  const colour = input.colour ?? "#ff5c35";
  let base = input.bytes;
  const blur = input.annotations.find(
    (annotation) => annotation.type === "blur_surrounding",
  );
  if (blur) {
    const focus = box(blur, width, height);
    const sharpFocus = await sharp(input.bytes)
      .extract({
        left: focus.x,
        top: focus.y,
        width: focus.width,
        height: focus.height,
      })
      .png()
      .toBuffer();
    base = await sharp(input.bytes)
      .blur(12)
      .composite([{ input: sharpFocus, left: focus.x, top: focus.y }])
      .png()
      .toBuffer();
  }
  const composites: Array<{ input: Buffer; left: number; top: number }> = [];
  for (const annotation of input.annotations) {
    if (annotation.type === "blur_surrounding") continue;
    const region = box(annotation, width, height);
    if (annotation.type === "zoom") {
      const targetWidth = Math.max(
        1,
        Math.round((annotation.targetWidth ?? 0.42) * width),
      );
      const targetHeight = Math.max(
        1,
        Math.round((annotation.targetHeight ?? 0.3) * height),
      );
      const zoomed = await sharp(input.bytes)
        .extract({
          left: region.x,
          top: region.y,
          width: region.width,
          height: region.height,
        })
        .resize(targetWidth, targetHeight, { fit: "cover" })
        .extend({
          top: 5,
          bottom: 5,
          left: 5,
          right: 5,
          background: colour,
        })
        .png()
        .toBuffer();
      composites.push({
        input: zoomed,
        left: Math.min(
          width - targetWidth - 10,
          Math.max(0, Math.round((annotation.targetX ?? 0.52) * width)),
        ),
        top: Math.min(
          height - targetHeight - 10,
          Math.max(0, Math.round((annotation.targetY ?? 0.56) * height)),
        ),
      });
      continue;
    }
    const label = annotation.label ? escapeXml(annotation.label) : "";
    const svg =
      Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs><marker id="arrow" markerWidth="12" markerHeight="12" refX="10" refY="6" orient="auto"><path d="M0,0 L12,6 L0,12 z" fill="${colour}"/></marker></defs>
      ${annotation.type === "highlight" ? `<rect x="${region.x}" y="${region.y}" width="${region.width}" height="${region.height}" rx="16" fill="none" stroke="${colour}" stroke-width="8"/>` : ""}
      ${annotation.type === "arrow" ? `<path d="M ${region.x} ${region.y} L ${region.x + region.width} ${region.y + region.height}" stroke="${colour}" stroke-width="10" fill="none" marker-end="url(#arrow)"/>` : ""}
      ${annotation.type === "label" ? `<rect x="${region.x}" y="${region.y}" width="${region.width}" height="${region.height}" rx="14" fill="${colour}"/><text x="${region.x + 18}" y="${region.y + Math.min(region.height - 12, 42)}" fill="white" font-family="Arial, sans-serif" font-size="28" font-weight="700">${label}</text>` : ""}
    </svg>`);
    composites.push({ input: svg, left: 0, top: 0 });
  }
  return sharp(base).composite(composites).png().toBuffer();
}
