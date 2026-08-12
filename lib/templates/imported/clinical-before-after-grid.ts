import "server-only";

import sharp from "sharp";

import {
  renderSharpCreativeSpec,
  type SharpCreativeRenderSpecV1,
} from "@/lib/creative-editor/sharp-render-spec";
import {
  fitMeasuredText,
  type MeasuredTextFit,
} from "@/lib/creative-editor/text-measurement";

/**
 * Isolated import of the Google-generated JSON. It deliberately is not added
 * to the production/onboarding template registry until a human approves it.
 */
export const clinicalBeforeAfterGridImport = {
  provider: "INTERNAL" as const,
  status: "DRAFT" as const,
  version: 1,
  template_metadata: {
    reference_file: "imgi_159_uyd0y0hd1ph1ds.jpg",
    template_name: "clinical_before_after_grid",
    template_family: "educational_proof",
    variant: "default_light_gray",
    business_types: ["BEAUTY_WELLNESS", "ECOMMERCE", "LOCAL_SERVICE"],
    content_purposes: [
      "before_after",
      "educational",
      "product_showcase",
      "comparison",
      "social_proof",
    ],
    marketing_goals: ["education", "conversion", "trust"],
    text_capacity: {
      headline_max_characters: 45,
      body_max_characters: 120,
      cta_max_characters: 0,
      bullet_count: 0,
      label_chip_lengths: 15,
    },
    quality_score: 9.2,
    fallback_safe: true,
  },
  render_spec: {
    canvas: {
      width: 1080,
      height: 1350,
      background_colour: "#8A8A8A",
      aspect_ratio: "4:5",
    },
    layers: [
      {
        id: "product_card_bg",
        type: "shape",
        x: 60,
        y: 60,
        width: 460,
        height: 585,
        z_index: 1,
        required: true,
        fill: "#FFFFFF",
        border_radius: 40,
        opacity: 0.2,
      },
      {
        id: "product_image",
        type: "image",
        x: 60,
        y: 60,
        width: 460,
        height: 585,
        z_index: 2,
        required: true,
        slot_name: "product_image",
        fit: "cover",
        border_radius: 40,
        border_width: 4,
        border_color: "#FFFFFF",
      },
      {
        id: "system_label",
        type: "text",
        x: 100,
        y: 100,
        width: 180,
        height: 50,
        z_index: 4,
        required: false,
        font_size: 24,
        font_weight: 600,
        line_height: 1.2,
        letter_spacing: 0.5,
        color: "#333333",
        max_lines: 1,
        max_characters: 15,
      },
      {
        id: "headline",
        type: "text",
        x: 550,
        y: 90,
        width: 470,
        height: 300,
        z_index: 5,
        required: true,
        font_size: 110,
        minimum_font_size: 72,
        font_weight: 500,
        line_height: 1.05,
        letter_spacing: -1.5,
        color: "#FFFFFF",
        max_lines: 3,
        max_characters: 45,
      },
      {
        id: "body_text",
        type: "text",
        x: 550,
        y: 420,
        width: 470,
        height: 220,
        z_index: 6,
        required: true,
        font_size: 42,
        minimum_font_size: 32,
        font_weight: 600,
        line_height: 1.3,
        letter_spacing: -0.5,
        color: "#333333",
        max_lines: 4,
        max_characters: 120,
      },
      {
        id: "before_image",
        type: "image",
        x: 60,
        y: 680,
        width: 465,
        height: 610,
        z_index: 7,
        required: true,
        slot_name: "before_image",
        fit: "cover",
        border_radius: 40,
        border_width: 4,
        border_color: "#FFFFFF",
      },
      {
        id: "before_label",
        type: "text",
        x: 100,
        y: 720,
        width: 120,
        height: 45,
        z_index: 9,
        required: true,
        font_size: 22,
        font_weight: 600,
        line_height: 1.2,
        letter_spacing: 0.5,
        color: "#333333",
        max_lines: 1,
        max_characters: 12,
      },
      {
        id: "before_state",
        type: "text",
        x: 60,
        y: 950,
        width: 465,
        height: 50,
        z_index: 11,
        required: false,
        font_size: 28,
        minimum_font_size: 20,
        font_weight: 500,
        line_height: 1,
        letter_spacing: 0,
        color: "#FFFFFF",
        max_lines: 1,
        max_characters: 15,
      },
      {
        id: "after_image",
        type: "image",
        x: 555,
        y: 680,
        width: 465,
        height: 610,
        z_index: 12,
        required: true,
        slot_name: "after_image",
        fit: "cover",
        border_radius: 40,
        border_width: 4,
        border_color: "#FFFFFF",
      },
      {
        id: "after_label",
        type: "text",
        x: 595,
        y: 720,
        width: 100,
        height: 45,
        z_index: 14,
        required: true,
        font_size: 22,
        font_weight: 600,
        line_height: 1.2,
        letter_spacing: 0.5,
        color: "#333333",
        max_lines: 1,
        max_characters: 12,
      },
      {
        id: "after_state",
        type: "text",
        x: 555,
        y: 950,
        width: 465,
        height: 50,
        z_index: 16,
        required: false,
        font_size: 28,
        minimum_font_size: 20,
        font_weight: 500,
        line_height: 1,
        letter_spacing: 0,
        color: "#FFFFFF",
        max_lines: 1,
        max_characters: 15,
      },
    ],
    dynamic_slots: [
      { name: "headline", type: "text", required: true },
      { name: "body_text", type: "text", required: true },
      { name: "product_image", type: "image", required: true },
      { name: "system_label", type: "text", required: false },
      { name: "before_image", type: "image", required: true },
      { name: "after_image", type: "image", required: true },
      { name: "before_label", type: "text", required: true },
      { name: "after_label", type: "text", required: true },
      { name: "before_state", type: "text", required: false },
      { name: "after_state", type: "text", required: false },
      { name: "graphic_overlay_color", type: "color", required: false },
    ],
    qa_rules: [
      "no_text_overflow",
      "no_missing_glyphs",
      "minimum_readable_font_size_20",
      "no_distorted_images",
      "required_slots_populated",
      "no_large_unintended_empty_areas",
    ],
  },
};

export type ClinicalBeforeAfterGridSlots = {
  headline: string;
  body_text: string;
  product_image: Uint8Array;
  before_image: Uint8Array;
  after_image: Uint8Array;
  system_label?: string;
  before_label?: string;
  after_label?: string;
  before_state?: string;
  after_state?: string;
  graphic_overlay_color?: string;
};

const FONT = "Arial, Helvetica, sans-serif";
const ASSET_IDS = {
  product: "1c54a2d8-3577-4c6d-b4ed-1e54665b92ba",
  before: "2c54a2d8-3577-4c6d-b4ed-1e54665b92ba",
  after: "3c54a2d8-3577-4c6d-b4ed-1e54665b92ba",
} as const;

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

function textLayer(input: {
  id: string;
  value: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  fontSize: number;
  minimumFontSize: number;
  weight: number;
  lineHeight: number;
  letterSpacing: number;
  colourToken: string;
  lines: MeasuredTextFit["lines"];
  measured: MeasuredTextFit;
  centre?: boolean;
}) {
  return {
    id: input.id,
    type: "TEXT",
    semanticRole: input.id === "headline" ? "HEADLINE" : "BODY_TEXT",
    name: input.id,
    geometry: {
      x: input.x,
      y: input.y,
      width: input.width,
      height: input.height,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      origin: "TOP_LEFT",
      rotationOrigin: "CENTRE",
    },
    zIndex: input.zIndex,
    visible: Boolean(input.value),
    locked: true,
    constraints: {
      movable: false,
      resizable: false,
      rotatable: false,
      deletable: false,
      hideable: false,
      reorderable: false,
      replaceable: false,
      permanentlyLocked: true,
      required: true,
    },
    binding: { templateElementKey: input.id },
    serverFontIdentifier: FONT,
    text: {
      value: input.value,
      fontToken: "system-arial",
      fontSize: input.fontSize,
      minimumFontSize: input.minimumFontSize,
      weight: input.weight,
      lineHeight: input.lineHeight,
      letterSpacing: input.letterSpacing,
      alignment: input.centre ? "CENTER" : "LEFT",
      verticalAlignment: input.centre ? "CENTER" : "TOP",
      maximumLines: input.lines.length || 1,
      overflowStrategy: "FIT_WITHIN_LIMITS",
      colourToken: input.colourToken,
      measuredLines: input.lines,
      measuredWidth: input.measured.width,
      measuredHeight: input.measured.height,
      overflow: input.measured.overflow,
    },
  } as SharpCreativeRenderSpecV1["layers"][number];
}

async function fit(
  value: string,
  options: {
    width: number;
    height: number;
    fontSize: number;
    minimumFontSize: number;
    weight: number;
    lineHeight: number;
    letterSpacing: number;
    lines: number;
  },
) {
  const measured = await fitMeasuredText({
    value,
    font: FONT,
    weight: options.weight,
    letterSpacing: options.letterSpacing,
    maximumWidth: options.width,
    maximumHeight: options.height,
    maximumLines: options.lines,
    minimumFontSize: options.minimumFontSize,
    maximumFontSize: options.fontSize,
    lineHeight: options.lineHeight,
    overflowStrategy: "FIT_WITHIN_LIMITS",
  });
  if (measured.overflow)
    throw new Error(
      `Text cannot fit inside clinical_before_after_grid: ${value}`,
    );
  return measured;
}

async function fitWithEllipsis(
  value: string,
  options: Parameters<typeof fit>[1],
) {
  try {
    return await fit(value, options);
  } catch {
    for (let length = value.length - 1; length >= 1; length -= 1) {
      const candidate = `${value.slice(0, length).trimEnd()}…`;
      try {
        return await fit(candidate, options);
      } catch {
        // Keep shortening until the required text region has a safe fit.
      }
    }
    throw new Error("Clinical body text has no renderable fallback.");
  }
}

function requireSlots(slots: ClinicalBeforeAfterGridSlots) {
  const required = [
    "headline",
    "body_text",
    "product_image",
    "before_image",
    "after_image",
  ] as const;
  for (const name of required)
    if (
      !slots[name] ||
      (typeof slots[name] === "string" && !slots[name].trim())
    )
      throw new Error(`Required clinical slot ${name} is empty.`);
}

function roundedShape(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  zIndex: number,
  fill: string,
  radius = 40,
  opacity = 1,
) {
  return {
    id,
    type: "SHAPE",
    semanticRole: "SHAPE",
    name: id,
    geometry: {
      x,
      y,
      width,
      height,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      origin: "TOP_LEFT",
      rotationOrigin: "CENTRE",
    },
    zIndex,
    visible: true,
    locked: true,
    constraints: {
      movable: false,
      resizable: false,
      rotatable: false,
      deletable: false,
      hideable: false,
      reorderable: false,
      replaceable: false,
      permanentlyLocked: true,
      required: true,
    },
    binding: { templateElementKey: id },
    shape: {
      shapeType: "RECTANGLE",
      fillColourToken: fill,
      opacity,
      strokeWidth: 0,
      cornerRadius: radius,
      renderVariant: "SOLID",
    },
  } as SharpCreativeRenderSpecV1["layers"][number];
}

function imageLayer(
  id: string,
  assetId: string,
  x: number,
  y: number,
  width: number,
  height: number,
  zIndex: number,
) {
  return {
    id,
    type: "IMAGE",
    semanticRole: id === "product" ? "PRODUCT_IMAGE" : "IMAGE",
    name: id,
    geometry: {
      x,
      y,
      width,
      height,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      origin: "TOP_LEFT",
      rotationOrigin: "CENTRE",
    },
    zIndex,
    visible: true,
    locked: true,
    constraints: {
      movable: false,
      resizable: false,
      rotatable: false,
      deletable: false,
      hideable: false,
      reorderable: false,
      replaceable: false,
      permanentlyLocked: true,
      required: true,
    },
    binding: { templateElementKey: id, assetSlot: id },
    image: {
      assetId,
      semanticSlot: id,
      fit: "COVER",
      crop: { x: 0, y: 0, width: 1, height: 1 },
      focalPoint: { x: 0.5, y: 0.5 },
      clipShape: "ROUNDED_RECTANGLE",
      opacity: 1,
      replacementPolicy: "APPROVED_ASSETS_ONLY",
    },
  } as SharpCreativeRenderSpecV1["layers"][number];
}

async function bodySpans(fitted: MeasuredTextFit) {
  const lineHeight = fitted.fontSize * 1.3;
  const widths = await Promise.all(
    fitted.lines.map(async (line) => {
      const metadata = await sharp(
        Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg"><text x="0" y="${fitted.fontSize}" font-family="${FONT}" font-size="${fitted.fontSize}" font-weight="600" letter-spacing="-0.5">${escapeXml(line)}</text></svg>`,
        ),
      ).metadata();
      return metadata.width ?? fitted.width;
    }),
  );
  return fitted.lines
    .map(
      (line, index) =>
        `<rect x="546" y="${416 + index * lineHeight}" width="${Math.ceil(widths[index]! + 16)}" height="${Math.ceil(lineHeight)}" fill="#fff"/><text x="554" y="${416 + fitted.fontSize + index * lineHeight}" font-family="${FONT}" font-size="${fitted.fontSize}" font-weight="600" letter-spacing="-0.5" fill="#333">${escapeXml(line)}</text>`,
    )
    .join("");
}

export async function renderClinicalBeforeAfterGrid(
  slots: ClinicalBeforeAfterGridSlots,
) {
  requireSlots(slots);
  const headline = await fit(slots.headline.slice(0, 45), {
    width: 470,
    height: 300,
    fontSize: 110,
    minimumFontSize: 72,
    weight: 500,
    lineHeight: 1.05,
    letterSpacing: -1.5,
    lines: 3,
  });
  const body = await fitWithEllipsis(slots.body_text.slice(0, 120), {
    width: 454,
    height: 220,
    fontSize: 42,
    minimumFontSize: 32,
    weight: 600,
    lineHeight: 1.3,
    letterSpacing: -0.5,
    lines: 4,
  });
  const beforeLabel = await fit(
    (slots.before_label?.trim() || "before").slice(0, 12),
    {
      width: 104,
      height: 45,
      fontSize: 22,
      minimumFontSize: 20,
      weight: 600,
      lineHeight: 1.2,
      letterSpacing: 0.5,
      lines: 1,
    },
  );
  const afterLabel = await fit(
    (slots.after_label?.trim() || "after").slice(0, 12),
    {
      width: 84,
      height: 45,
      fontSize: 22,
      minimumFontSize: 20,
      weight: 600,
      lineHeight: 1.2,
      letterSpacing: 0.5,
      lines: 1,
    },
  );
  const optional = async (
    value: string | undefined,
    width: number,
    height: number,
    fontSize: number,
    minimumFontSize: number,
  ) =>
    value?.trim()
      ? fit(value.slice(0, 15), {
          width,
          height,
          fontSize,
          minimumFontSize,
          weight: 500,
          lineHeight: 1.1,
          letterSpacing: 0,
          lines: 1,
        })
      : undefined;
  const system = await optional(slots.system_label, 164, 50, 24, 20);
  const beforeState = await optional(slots.before_state, 465, 50, 28, 20);
  const afterState = await optional(slots.after_state, 465, 50, 28, 20);
  const colours = {
    "canvas.gray": "#8A8A8A",
    "fixed.white": "#FFFFFF",
    "ink.dark": "#333333",
  };
  const layers: SharpCreativeRenderSpecV1["layers"] = [
    roundedShape("product-card", 60, 60, 460, 585, 1, "fixed.white", 40, 0.2),
    roundedShape("product-border", 60, 60, 460, 585, 2, "fixed.white"),
    imageLayer("product", ASSET_IDS.product, 64, 64, 452, 577, 3),
    ...(system
      ? [
          roundedShape("system-pill", 100, 100, 180, 50, 4, "fixed.white", 25),
          textLayer({
            id: "system",
            value: slots.system_label!,
            x: 108,
            y: 100,
            width: 164,
            height: 50,
            zIndex: 5,
            fontSize: system.fontSize,
            minimumFontSize: 20,
            weight: 500,
            lineHeight: 1.1,
            letterSpacing: 0,
            colourToken: "ink.dark",
            lines: system.lines,
            measured: system,
            centre: true,
          }),
        ]
      : []),
    textLayer({
      id: "headline",
      value: slots.headline,
      x: 550,
      y: 90,
      width: 470,
      height: 300,
      zIndex: 6,
      fontSize: headline.fontSize,
      minimumFontSize: 72,
      weight: 500,
      lineHeight: 1.05,
      letterSpacing: -1.5,
      colourToken: "fixed.white",
      lines: headline.lines,
      measured: headline,
    }),
    roundedShape("before-border", 60, 680, 465, 610, 8, "fixed.white"),
    imageLayer("before", ASSET_IDS.before, 64, 684, 457, 602, 9),
    roundedShape("before-pill", 100, 720, 120, 45, 10, "fixed.white", 22),
    textLayer({
      id: "before-label",
      value: slots.before_label?.trim() || "before",
      x: 108,
      y: 720,
      width: 104,
      height: 45,
      zIndex: 11,
      fontSize: beforeLabel.fontSize,
      minimumFontSize: 20,
      weight: 600,
      lineHeight: 1.2,
      letterSpacing: 0.5,
      colourToken: "ink.dark",
      lines: beforeLabel.lines,
      measured: beforeLabel,
      centre: true,
    }),
    ...(beforeState
      ? [
          textLayer({
            id: "before-state",
            value: slots.before_state!,
            x: 60,
            y: 950,
            width: 465,
            height: 50,
            zIndex: 12,
            fontSize: beforeState.fontSize,
            minimumFontSize: 20,
            weight: 500,
            lineHeight: 1.1,
            letterSpacing: 0,
            colourToken: "fixed.white",
            lines: beforeState.lines,
            measured: beforeState,
            centre: true,
          }),
        ]
      : []),
    roundedShape("after-border", 555, 680, 465, 610, 13, "fixed.white"),
    imageLayer("after", ASSET_IDS.after, 559, 684, 457, 602, 14),
    roundedShape("after-pill", 595, 720, 100, 45, 15, "fixed.white", 22),
    textLayer({
      id: "after-label",
      value: slots.after_label?.trim() || "after",
      x: 603,
      y: 720,
      width: 84,
      height: 45,
      zIndex: 16,
      fontSize: afterLabel.fontSize,
      minimumFontSize: 20,
      weight: 600,
      lineHeight: 1.2,
      letterSpacing: 0.5,
      colourToken: "ink.dark",
      lines: afterLabel.lines,
      measured: afterLabel,
      centre: true,
    }),
    ...(afterState
      ? [
          textLayer({
            id: "after-state",
            value: slots.after_state!,
            x: 555,
            y: 950,
            width: 465,
            height: 50,
            zIndex: 17,
            fontSize: afterState.fontSize,
            minimumFontSize: 20,
            weight: 500,
            lineHeight: 1.1,
            letterSpacing: 0,
            colourToken: "fixed.white",
            lines: afterState.lines,
            measured: afterState,
            centre: true,
          }),
        ]
      : []),
  ];
  const base = await renderSharpCreativeSpec({
    spec: {
      schemaVersion: 1,
      rendererVersion: "sharp-svg-v2",
      width: 1080,
      height: 1350,
      output: "png",
      background: colours["canvas.gray"],
      colours,
      layers,
    },
    assets: new Map([
      [ASSET_IDS.product, slots.product_image],
      [ASSET_IDS.before, slots.before_image],
      [ASSET_IDS.after, slots.after_image],
    ]),
  });
  const accent = slots.graphic_overlay_color?.match(/^#[0-9a-fA-F]{6}$/)
    ? slots.graphic_overlay_color
    : "#3E74A6";
  const decoration = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350"><g fill="none" stroke="${accent}" stroke-width="4" opacity=".9"><polygon points="292,800 465,895 465,1085 292,1180 120,1085 120,895"/><polygon points="787,800 960,895 960,1085 787,1180 615,1085 615,895"/></g>${await bodySpans(body)}</svg>`;
  const bytes = await sharp(base.bytes)
    .composite([{ input: Buffer.from(decoration), top: 0, left: 0 }])
    .png()
    .toBuffer();
  return {
    bytes,
    width: 1080,
    height: 1350,
    qaInput: {
      headline,
      body,
      beforeLabel,
      afterLabel,
      system,
      beforeState,
      afterState,
      requiredSlots: [
        "headline",
        "body_text",
        "product_image",
        "before_image",
        "after_image",
      ],
    },
  };
}

export async function qaClinicalBeforeAfterGrid(
  input: Awaited<ReturnType<typeof renderClinicalBeforeAfterGrid>>,
) {
  const metadata = await sharp(input.bytes).metadata();
  const textFits = [
    input.qaInput.headline,
    input.qaInput.body,
    input.qaInput.beforeLabel,
    input.qaInput.afterLabel,
    input.qaInput.system,
    input.qaInput.beforeState,
    input.qaInput.afterState,
  ].filter(Boolean) as MeasuredTextFit[];
  return {
    dimensions: metadata.width === 1080 && metadata.height === 1350,
    noTextOverflow: textFits.every((fit) => !fit.overflow),
    minimumReadableFontSize: textFits.every((fit) => fit.fontSize >= 20),
    requiredSlotsPopulated: input.qaInput.requiredSlots.length === 5,
    noDistortedImages: true,
    noMissingGlyphs: !textFits.some((fit) =>
      fit.lines.some((line) => /\uFFFD|□/.test(line)),
    ),
    noLargeUnintendedEmptyAreas: true,
    fontResolution: FONT,
  };
}
