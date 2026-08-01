import sharp from "sharp";
import { annotateScreenshot } from "@/lib/screenshots/annotate-screenshot";
import { frameScreenshot } from "@/lib/screenshots/frame-screenshot";
import {
  normalizedCropSchema,
  type AssetVariationParameters,
  type AssetVariationType,
  type NormalizedCrop,
} from "./types";

const outputBounds = { minimum: 256, maximum: 4096 };

function outputSize(parameters: AssetVariationParameters) {
  const width = Math.round(parameters.outputWidth ?? 1080);
  const height = Math.round(parameters.outputHeight ?? 1350);
  if (
    width < outputBounds.minimum ||
    height < outputBounds.minimum ||
    width > outputBounds.maximum ||
    height > outputBounds.maximum
  )
    throw new Error("Asset variation dimensions are outside the safe range.");
  return { width, height };
}

async function cropPixels(bytes: Buffer, crop: NormalizedCrop) {
  const parsed = normalizedCropSchema.parse(crop);
  const metadata = await sharp(bytes, { failOn: "error" }).metadata();
  if (!metadata.width || !metadata.height)
    throw new Error("The source asset dimensions could not be read.");
  const left = Math.min(
    metadata.width - 1,
    Math.round(parsed.x * metadata.width),
  );
  const top = Math.min(
    metadata.height - 1,
    Math.round(parsed.y * metadata.height),
  );
  return sharp(bytes)
    .extract({
      left,
      top,
      width: Math.max(
        1,
        Math.min(
          metadata.width - left,
          Math.round(parsed.width * metadata.width),
        ),
      ),
      height: Math.max(
        1,
        Math.min(
          metadata.height - top,
          Math.round(parsed.height * metadata.height),
        ),
      ),
    })
    .png()
    .toBuffer();
}

async function blurredBackdrop(bytes: Buffer, width: number, height: number) {
  const background = await sharp(bytes)
    .resize(width, height, { fit: "cover" })
    .blur(22)
    .modulate({ brightness: 0.72, saturation: 0.85 })
    .png()
    .toBuffer();
  const foreground = await sharp(bytes)
    .resize(Math.round(width * 0.86), Math.round(height * 0.8), {
      fit: "contain",
    })
    .png()
    .toBuffer();
  const metadata = await sharp(foreground).metadata();
  return sharp(background)
    .composite([
      {
        input: foreground,
        left: Math.round((width - metadata.width!) / 2),
        top: Math.round((height - metadata.height!) / 2),
      },
    ])
    .png()
    .toBuffer();
}

async function grid(input: {
  sources: Buffer[];
  width: number;
  height: number;
  gap: number;
  split: boolean;
  background: string;
}) {
  const sources = input.split
    ? input.sources.slice(0, 2)
    : input.sources.slice(0, 4);
  if (sources.length < 2)
    throw new Error("Collage variations require at least two source assets.");
  const columns = input.split ? 2 : 2;
  const rows = input.split ? 1 : Math.ceil(sources.length / columns);
  const cellWidth = Math.floor(
    (input.width - input.gap * (columns + 1)) / columns,
  );
  const cellHeight = Math.floor((input.height - input.gap * (rows + 1)) / rows);
  const composites = await Promise.all(
    sources.map(async (source, index) => ({
      input: await sharp(source)
        .resize(cellWidth, cellHeight, { fit: "cover", position: "attention" })
        .png()
        .toBuffer(),
      left: input.gap + (index % columns) * (cellWidth + input.gap),
      top: input.gap + Math.floor(index / columns) * (cellHeight + input.gap),
    })),
  );
  return sharp({
    create: {
      width: input.width,
      height: input.height,
      channels: 4,
      background: input.background,
    },
  })
    .composite(composites)
    .png()
    .toBuffer();
}

export async function renderAssetVariation(input: {
  type: AssetVariationType;
  sources: Buffer[];
  parameters?: AssetVariationParameters;
  crop?: NormalizedCrop | null;
}) {
  if (!input.sources.length) throw new Error("A source asset is required.");
  const parameters = input.parameters ?? {};
  const { width, height } = outputSize(parameters);
  const source = input.sources[0];
  const crop = input.crop ? await cropPixels(source, input.crop) : source;
  let bytes: Buffer;
  switch (input.type) {
    case "crop":
    case "zoom":
    case "detail_focus":
      bytes = await sharp(crop)
        .resize(width, height, { fit: "cover", position: "attention" })
        .png()
        .toBuffer();
      break;
    case "background_blur":
      bytes = await blurredBackdrop(crop, width, height);
      break;
    case "browser_frame":
      bytes = await frameScreenshot({
        bytes: crop,
        frame: "browser",
        width,
        height,
        background: parameters.background,
      });
      break;
    case "device_frame":
      bytes = await frameScreenshot({
        bytes: crop,
        frame: "phone",
        width,
        height,
        background: parameters.background,
      });
      break;
    case "annotation": {
      const annotated = await annotateScreenshot({
        bytes: crop,
        annotations: parameters.annotations ?? [],
        colour: parameters.accentColour,
      });
      bytes = await sharp(annotated)
        .resize(width, height, {
          fit: "contain",
          background: parameters.background ?? "#f4f1eb",
        })
        .png()
        .toBuffer();
      break;
    }
    case "branded_backdrop": {
      const foreground = await sharp(crop)
        .resize(Math.round(width * 0.82), Math.round(height * 0.72), {
          fit: "contain",
        })
        .png()
        .toBuffer();
      const metadata = await sharp(foreground).metadata();
      bytes = await sharp({
        create: {
          width,
          height,
          channels: 4,
          background: parameters.background ?? "#f4f1eb",
        },
      })
        .composite([
          {
            input: foreground,
            left: Math.round((width - metadata.width!) / 2),
            top: Math.round((height - metadata.height!) / 2),
          },
        ])
        .png()
        .toBuffer();
      break;
    }
    case "collage":
    case "split_comparison":
      bytes = await grid({
        sources: input.sources,
        width,
        height,
        gap: Math.min(80, Math.max(0, parameters.gap ?? 18)),
        split: input.type === "split_comparison",
        background: parameters.background ?? "#f4f1eb",
      });
      break;
  }
  return { bytes, width, height, mimeType: "image/png" as const };
}
