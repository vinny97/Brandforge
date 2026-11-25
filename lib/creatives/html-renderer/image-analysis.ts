import sharp from "sharp";

import type {
  CreativeImageAnalysis,
  CreativeImageRegion,
  CreativeProtectedRegion,
  CreativeTextPosition,
} from "./types";

const SAMPLE_WIDTH = 180;
const SAMPLE_HEIGHT = 225;

type PixelStats = { luminance: number; detail: number; saliency: number };

function pixelStats(
  data: Buffer,
  width: number,
  channels: number,
  x: number,
  y: number,
): PixelStats {
  const index = (y * width + x) * channels;
  const r = data[index] ?? 0;
  const g = data[index + 1] ?? r;
  const b = data[index + 2] ?? r;
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const previousX = Math.max(0, x - 1);
  const previousY = Math.max(0, y - 1);
  const leftIndex = (y * width + previousX) * channels;
  const aboveIndex = (previousY * width + x) * channels;
  const detail =
    (Math.abs(r - (data[leftIndex] ?? r)) +
      Math.abs(g - (data[leftIndex + 1] ?? g)) +
      Math.abs(b - (data[leftIndex + 2] ?? b)) +
      Math.abs(r - (data[aboveIndex] ?? r)) +
      Math.abs(g - (data[aboveIndex + 1] ?? g)) +
      Math.abs(b - (data[aboveIndex + 2] ?? b))) /
    (6 * 255);
  const saturation = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
  return { luminance, detail, saliency: detail * 0.7 + saturation * 0.3 };
}

export async function analyzeCreativeImage(
  image: Buffer,
): Promise<CreativeImageAnalysis> {
  const metadata = await sharp(image).metadata();
  if (!metadata.width || !metadata.height)
    throw new Error("Image dimensions could not be read.");

  const { data, info } = await sharp(image)
    .resize(SAMPLE_WIDTH, SAMPLE_HEIGHT, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  let totalLuminance = 0;
  let saliencyTotal = 0;
  let focalX = 0;
  let focalY = 0;
  let saliencySignalTotal = 0;
  let saliencySignalX = 0;
  let saliencySignalY = 0;
  let saliencySignalX2 = 0;
  let saliencySignalY2 = 0;
  const pixels: PixelStats[][] = [];
  for (let y = 0; y < info.height; y += 1) {
    const row: PixelStats[] = [];
    for (let x = 0; x < info.width; x += 1) {
      const stats = pixelStats(data, info.width, info.channels, x, y);
      row.push(stats);
      totalLuminance += stats.luminance;
      const weightedSaliency = stats.saliency + 0.001;
      saliencyTotal += weightedSaliency;
      focalX += x * weightedSaliency;
      focalY += y * weightedSaliency;
      saliencySignalTotal += stats.saliency;
      saliencySignalX += x * stats.saliency;
      saliencySignalY += y * stats.saliency;
      saliencySignalX2 += x * x * stats.saliency;
      saliencySignalY2 += y * y * stats.saliency;
    }
    pixels.push(row);
  }

  const regionDefinitions: Array<{
    position: CreativeImageRegion["position"];
    x0: number;
    x1: number;
    y0: number;
    y1: number;
  }> = [
    { position: "top-left", x0: 0, x1: 0.48, y0: 0, y1: 0.42 },
    { position: "top-right", x0: 0.52, x1: 1, y0: 0, y1: 0.42 },
    { position: "bottom-left", x0: 0, x1: 0.48, y0: 0.58, y1: 1 },
    { position: "bottom-right", x0: 0.52, x1: 1, y0: 0.58, y1: 1 },
  ];

  const regions = regionDefinitions.map((definition) => {
    let luminance = 0;
    let detail = 0;
    let count = 0;
    for (
      let y = Math.floor(definition.y0 * info.height);
      y < Math.floor(definition.y1 * info.height);
      y += 1
    ) {
      for (
        let x = Math.floor(definition.x0 * info.width);
        x < Math.floor(definition.x1 * info.width);
        x += 1
      ) {
        luminance += pixels[y][x].luminance;
        detail += pixels[y][x].detail;
        count += 1;
      }
    }
    const averageDetail = detail / count;
    return {
      position: definition.position,
      luminance: luminance / count,
      detail: averageDetail,
      quietScore: 1 - Math.min(1, averageDetail * 4),
    };
  });

  const quietest = [...regions].sort((a, b) => {
    // A modest top-corner bias helps avoid foreground products and people when
    // local texture alone makes a dark object appear deceptively "quiet".
    const scoreFor = (region: CreativeImageRegion) =>
      region.quietScore + (region.position.startsWith("top") ? 0.075 : 0);
    const scoreDifference = scoreFor(b) - scoreFor(a);
    if (Math.abs(scoreDifference) > 0.02) return scoreDifference;
    return a.position.startsWith("bottom") ? -1 : 1;
  })[0];
  const suggestedTextPosition: CreativeTextPosition = quietest.position;
  const suggestedTextColor = quietest.luminance < 0.58 ? "light" : "dark";
  const contrastGap = Math.abs(quietest.luminance - 0.5);
  const averageSaliency =
    saliencySignalTotal / Math.max(1, info.width * info.height);
  const estimatedProtectedRegions: CreativeProtectedRegion[] = [];
  if (averageSaliency >= 0.018 && saliencySignalTotal > 0) {
    const subjectX = saliencySignalX / saliencySignalTotal / info.width;
    const subjectY = saliencySignalY / saliencySignalTotal / info.height;
    const varianceX = Math.max(
      0,
      saliencySignalX2 / saliencySignalTotal / (info.width * info.width) -
        subjectX * subjectX,
    );
    const varianceY = Math.max(
      0,
      saliencySignalY2 / saliencySignalTotal / (info.height * info.height) -
        subjectY * subjectY,
    );
    const spreadX = Math.sqrt(varianceX);
    const spreadY = Math.sqrt(varianceY);
    // Diffuse texture is not a reliable subject. Only protect concentrated
    // saliency, and deliberately pad the box to favour safety over overlay use.
    if (spreadX + spreadY < 0.52) {
      const width = Math.min(0.72, Math.max(0.24, spreadX * 3.4));
      const height = Math.min(0.72, Math.max(0.24, spreadY * 3.4));
      const x = Math.min(1 - width, Math.max(0, subjectX - width / 2));
      const y = Math.min(1 - height, Math.max(0, subjectY - height / 2));
      estimatedProtectedRegions.push({
        x,
        y,
        width,
        height,
        kind: "subject",
        confidence: Math.min(0.82, 0.45 + averageSaliency * 2.2),
        source: "local-saliency",
      });
    }
  }

  return {
    width: metadata.width,
    height: metadata.height,
    aspectRatio: metadata.width / metadata.height,
    averageLuminance: totalLuminance / (info.width * info.height),
    focalPoint: {
      x: focalX / saliencyTotal / info.width,
      y: focalY / saliencyTotal / info.height,
    },
    suggestedObjectPosition: `${Math.round((focalX / saliencyTotal / info.width) * 100)}% ${Math.round((focalY / saliencyTotal / info.height) * 100)}%`,
    suggestedTextPosition,
    suggestedTextColor,
    suggestedContrastTreatment:
      contrastGap < 0.22
        ? suggestedTextColor === "light"
          ? "dark-gradient"
          : "light-gradient"
        : "none",
    regions,
    estimatedProtectedRegions,
  };
}
