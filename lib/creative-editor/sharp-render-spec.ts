import "server-only";

import sharp, { type OverlayOptions } from "sharp";

import type {
  EditableCreativeDocumentV1,
  EditableCreativeLayerV1,
  ResolvedCreativeLayoutV1,
} from "./contracts";
import { requireFontToken } from "./font-registry";
import { validateResolvedCreativeLayout } from "./validation";

export type SharpCreativeRenderSpecV1 = {
  schemaVersion: 1;
  rendererVersion: "sharp-svg-v2";
  width: number;
  height: number;
  output: "png" | "jpeg";
  background: string;
  colours: Record<string, string>;
  layers: Array<
    EditableCreativeLayerV1 & {
      serverFontIdentifier?: string;
    }
  >;
};

function toLayout(
  value: ResolvedCreativeLayoutV1 | EditableCreativeDocumentV1,
): ResolvedCreativeLayoutV1 {
  if (!("id" in value)) return value;
  return {
    schemaVersion: value.schemaVersion,
    template: value.template,
    format: value.format,
    brandTokens: value.brandTokens,
    layers: value.layers,
    policy: value.policy,
    sourceAssetIds: value.sourceAssetIds,
  };
}

export function editableDocumentToSharpRenderSpec(
  documentOrLayout: ResolvedCreativeLayoutV1 | EditableCreativeDocumentV1,
  output: "png" | "jpeg" = "png",
): SharpCreativeRenderSpecV1 {
  const layout = validateResolvedCreativeLayout(toLayout(documentOrLayout));
  return {
    schemaVersion: 1,
    rendererVersion: "sharp-svg-v2",
    width: layout.format.width,
    height: layout.format.height,
    output,
    background: layout.brandTokens.colours["brand.background"]!,
    colours: layout.brandTokens.colours,
    layers: [...layout.layers]
      .sort((left, right) => left.zIndex - right.zIndex)
      .map((layer) =>
        layer.type === "TEXT"
          ? {
              ...layer,
              serverFontIdentifier: requireFontToken(layer.text.fontToken, {
                weight: layer.text.weight,
              }).serverFontIdentifier,
            }
          : layer,
      ),
  };
}

function escapeXml(value: string) {
  return value.replace(
    /[<>&'"]/g,
    (character) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        "'": "&apos;",
        '"': "&quot;",
      })[character]!,
  );
}

function colour(spec: SharpCreativeRenderSpecV1, token?: string) {
  if (!token) return "none";
  const value = spec.colours[token];
  if (!value) throw new Error(`Sharp render spec references colour ${token}.`);
  return value;
}

function textSvg(
  spec: SharpCreativeRenderSpecV1,
  layer: Extract<SharpCreativeRenderSpecV1["layers"][number], { type: "TEXT" }>,
) {
  const { geometry, text } = layer;
  const anchor =
    text.alignment === "CENTER"
      ? "middle"
      : text.alignment === "RIGHT"
        ? "end"
        : "start";
  const x =
    text.alignment === "CENTER"
      ? geometry.x + geometry.width / 2
      : text.alignment === "RIGHT"
        ? geometry.x + geometry.width
        : geometry.x;
  const y =
    text.verticalAlignment === "CENTER"
      ? geometry.y + geometry.height * 0.64
      : geometry.y + text.fontSize;
  const background = text.backgroundColourToken
    ? `<rect x="${geometry.x}" y="${geometry.y}" width="${geometry.width}" height="${geometry.height}" rx="${geometry.height / 2}" fill="${colour(spec, text.backgroundColourToken)}"/>`
    : "";
  return `${background}<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${escapeXml(layer.serverFontIdentifier ?? "Arial")}" font-size="${text.fontSize}" font-weight="${text.weight}" letter-spacing="${text.letterSpacing}" fill="${colour(spec, text.colourToken)}">${text.measuredLines.map((line, index) => `<tspan x="${x}" dy="${index ? text.fontSize * text.lineHeight : 0}">${escapeXml(line)}</tspan>`).join("")}</text>`;
}

function shapeSvg(
  spec: SharpCreativeRenderSpecV1,
  layer: Extract<
    SharpCreativeRenderSpecV1["layers"][number],
    { type: "SHAPE" }
  >,
) {
  const { geometry, shape } = layer;
  if (shape.renderVariant === "PEDESTAL_DECORATION")
    return `<ellipse cx="${spec.width * 0.5}" cy="${spec.height * 0.77}" rx="${spec.width * 0.32}" ry="${spec.height * 0.08}" fill="${colour(spec, shape.fillColourToken)}" opacity=".24"/><path d="M${spec.width * 0.18} ${spec.height * 0.81}H${spec.width * 0.82}" stroke="${colour(spec, shape.strokeColourToken)}" stroke-width="${shape.strokeWidth}" opacity=".55"/>`;
  if (shape.shapeType === "ELLIPSE")
    return `<ellipse cx="${geometry.x + geometry.width / 2}" cy="${geometry.y + geometry.height / 2}" rx="${geometry.width / 2}" ry="${geometry.height / 2}" fill="${colour(spec, shape.fillColourToken)}" opacity="${shape.opacity}"/>`;
  if (shape.shapeType === "LINE")
    return `<path d="M${geometry.x} ${geometry.y}H${geometry.x + geometry.width}" stroke="${colour(spec, shape.strokeColourToken)}" stroke-width="${shape.strokeWidth}" opacity="${shape.opacity}"/>`;
  return `<rect x="${geometry.x}" y="${geometry.y}" width="${geometry.width}" height="${geometry.height}" rx="${shape.cornerRadius}" fill="${colour(spec, shape.fillColourToken)}" opacity="${shape.opacity}"/>`;
}

async function imageOverlay(input: {
  layer: Extract<
    SharpCreativeRenderSpecV1["layers"][number],
    { type: "IMAGE" }
  >;
  bytes: Uint8Array;
}) {
  const source = sharp(input.bytes).rotate();
  const metadata = await source.metadata();
  if (!metadata.width || !metadata.height)
    throw new Error(`Image layer ${input.layer.id} has invalid dimensions.`);
  const { crop } = input.layer.image;
  const left = Math.min(
    metadata.width - 1,
    Math.max(0, Math.round(crop.x * metadata.width)),
  );
  const top = Math.min(
    metadata.height - 1,
    Math.max(0, Math.round(crop.y * metadata.height)),
  );
  const width = Math.min(
    metadata.width - left,
    Math.max(1, Math.round(crop.width * metadata.width)),
  );
  const height = Math.min(
    metadata.height - top,
    Math.max(1, Math.round(crop.height * metadata.height)),
  );
  const geometry = input.layer.geometry;
  const image = await source
    .extract({ left, top, width, height })
    .resize(Math.round(geometry.width), Math.round(geometry.height), {
      // COVER must crop, never stretch. The previous `fill` mode made a
      // technically-valid PNG while visibly distorting the supplied asset.
      fit: input.layer.image.fit === "CONTAIN" ? "contain" : "cover",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .ensureAlpha(input.layer.image.opacity);
  const clip = input.layer.image.clipShape;
  const radius =
    clip === "ROUNDED_RECTANGLE"
      ? Math.min(40, geometry.width / 2, geometry.height / 2)
      : 0;
  if (clip !== "RECTANGLE") {
    const mask = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(geometry.width)}" height="${Math.round(geometry.height)}"><${clip === "ELLIPSE" ? "ellipse" : "rect"} ${clip === "ELLIPSE" ? `cx="${geometry.width / 2}" cy="${geometry.height / 2}" rx="${geometry.width / 2}" ry="${geometry.height / 2}"` : `x="0" y="0" width="${geometry.width}" height="${geometry.height}" rx="${radius}"`} fill="#fff"/></svg>`,
    );
    image.composite([{ input: mask, blend: "dest-in" }]);
  }
  const rendered = await image.png().toBuffer();
  return {
    input: rendered,
    left: Math.round(geometry.x),
    top: Math.round(geometry.y),
  } satisfies OverlayOptions;
}

export async function renderSharpCreativeSpec(input: {
  spec: SharpCreativeRenderSpecV1;
  assets: Map<string, Uint8Array>;
}) {
  const composites: OverlayOptions[] = [];
  for (const layer of input.spec.layers) {
    if (!layer.visible) continue;
    if (layer.type === "IMAGE") {
      const bytes = input.assets.get(layer.image.assetId);
      if (!bytes)
        throw new Error(
          `Missing bytes for image asset ${layer.image.assetId}.`,
        );
      composites.push(await imageOverlay({ layer, bytes }));
      continue;
    }
    if (layer.type === "GROUP") continue;
    const svg =
      layer.type === "TEXT"
        ? textSvg(input.spec, layer)
        : shapeSvg(input.spec, layer);
    composites.push({
      input: Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${input.spec.width}" height="${input.spec.height}">${svg}</svg>`,
      ),
      top: 0,
      left: 0,
    });
  }
  const pipeline = sharp({
    create: {
      width: input.spec.width,
      height: input.spec.height,
      channels: 4,
      background: input.spec.background,
    },
  }).composite(composites);
  const bytes =
    input.spec.output === "jpeg"
      ? await pipeline.jpeg({ quality: 92, mozjpeg: true }).toBuffer()
      : await pipeline.png({ compressionLevel: 9 }).toBuffer();
  return {
    bytes,
    width: input.spec.width,
    height: input.spec.height,
    mimeType:
      input.spec.output === "jpeg"
        ? ("image/jpeg" as const)
        : ("image/png" as const),
  };
}
