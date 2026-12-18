import { z } from "zod";

import { outputDimensions, type OutputFormat } from "@/lib/domain/types";
import type { SocialProvider } from "@/lib/social/capability-types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  documentIdentityChecksum,
  visualContentChecksum,
} from "@/lib/creative-editor/checksum";
import type {
  EditableCreativeDocumentV1,
  EditableCreativeLayerV1,
  ResolvedCreativeLayoutV1,
} from "@/lib/creative-editor/contracts";
import { layoutToEditableDocument } from "@/lib/creative-editor/document";
import {
  editableDocumentToSharpRenderSpec,
  renderSharpCreativeSpec,
} from "@/lib/creative-editor/sharp-render-spec";
import { stableLayerId } from "@/lib/creative-editor/stable-identity";
import { fitMeasuredText } from "@/lib/creative-editor/text-measurement";
import {
  validateEditableCreativeDocument,
  validateResolvedCreativeLayout,
} from "@/lib/creative-editor/validation";

const normalizedRectSchema = z
  .object({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    width: z.number().positive().max(1),
    height: z.number().positive().max(1),
  })
  .strict();

const colourTokenEnum = z.enum([
  "brand.primary",
  "brand.accent",
  "brand.background",
  "brand.foreground",
  "fixed.white",
]);

const storedShapeLayerBlueprintSchema = z
  .object({
    kind: z.literal("SHAPE"),
    elementKey: z.string().regex(/^[a-z][a-zA-Z0-9]{1,63}$/),
    name: z.string().min(1).max(80),
    semanticRole: z.enum(["BACKGROUND", "SHAPE", "DECORATION"]),
    rect: normalizedRectSchema,
    shapeType: z.enum(["RECTANGLE", "ELLIPSE", "LINE"]),
    fillColourToken: colourTokenEnum.optional(),
    strokeColourToken: colourTokenEnum.optional(),
    strokeWidth: z.number().min(0).max(40).default(0),
    opacity: z.number().min(0).max(1).default(1),
    cornerRadius: z.number().min(0).max(200).default(0),
    editable: z.boolean().default(false),
  })
  .strict();

const storedImageLayerBlueprintSchema = z
  .object({
    kind: z.literal("IMAGE"),
    elementKey: z.string().regex(/^[a-z][a-zA-Z0-9]{1,63}$/),
    name: z.string().min(1).max(80),
    semanticRole: z.enum(["IMAGE", "PRODUCT_IMAGE", "LOGO"]),
    slot: z.enum(["primaryPhoto", "logo"]),
    rect: normalizedRectSchema,
    fit: z.enum(["COVER", "CONTAIN"]).default("COVER"),
    clipShape: z
      .enum(["RECTANGLE", "ROUNDED_RECTANGLE", "ELLIPSE"])
      .default("RECTANGLE"),
    opacity: z.number().min(0).max(1).default(1),
    required: z.boolean().default(true),
  })
  .strict();

const storedTextLayerBlueprintSchema = z
  .object({
    kind: z.literal("TEXT"),
    elementKey: z.string().regex(/^[a-z][a-zA-Z0-9]{1,63}$/),
    name: z.string().min(1).max(80),
    semanticRole: z.enum(["HEADLINE", "BODY_TEXT", "CTA", "BADGE", "LOGO"]),
    slot: z.enum(["headline", "supportingText", "cta", "badge", "brandName"]),
    rect: normalizedRectSchema,
    fontSizeRatio: z.number().min(0.015).max(0.12),
    minFontSizeRatio: z.number().min(0.012).max(0.08),
    weight: z.union([z.literal(400), z.literal(700)]).default(700),
    lineHeight: z.number().min(1).max(2).default(1.18),
    letterSpacing: z.number().min(-4).max(12).default(0),
    alignment: z.enum(["LEFT", "CENTER", "RIGHT"]).default("LEFT"),
    verticalAlignment: z.enum(["TOP", "CENTER", "BOTTOM"]).default("TOP"),
    maximumLines: z.number().int().min(1).max(6).default(3),
    colourToken: colourTokenEnum,
    backgroundColourToken: colourTokenEnum.optional(),
    required: z.boolean().default(true),
    hideable: z.boolean().default(false),
    defaultText: z.string().max(160).optional(),
  })
  .strict();

export const storedLayeredRenderSchemaV1 = z
  .object({
    schemaVersion: z.literal(1),
    rendererKey: z.literal("stored_layered"),
    variant: z.enum(["WARM", "NIGHT", "TRANSPARENT_PRODUCT"]).default("WARM"),
    safeMarginRatio: z.number().min(0.03).max(0.12).default(0.05),
    layers: z
      .array(
        z.discriminatedUnion("kind", [
          storedShapeLayerBlueprintSchema,
          storedImageLayerBlueprintSchema,
          storedTextLayerBlueprintSchema,
        ]),
      )
      .min(2)
      .max(24),
  })
  .strict();

export type StoredLayeredRenderSchemaV1 = z.infer<
  typeof storedLayeredRenderSchemaV1
>;

export type StoredTemplateRecord = {
  templateKey: string;
  name: string;
  family: string;
  version: number;
  description: string;
  supportedFormats: OutputFormat[];
  supportedChannels: string[];
  supportedPillars: string[];
  minAssets: number;
  maxAssets: number;
  supportsLogo: boolean;
  renderSchema: StoredLayeredRenderSchemaV1;
  slots: Array<{
    slotKey: string;
    slotType: "IMAGE" | "TEXT" | "LOGO" | "BADGE" | "CALLOUT";
    required: boolean;
  }>;
};

const ALL_BRAND_COLOUR_TOKENS = [
  "brand.primary",
  "brand.accent",
  "brand.background",
  "brand.foreground",
  "fixed.white",
];

/**
 * Five ready-to-use, data-driven layered templates stored in public.templates.
 * Every template renders directly via Sharp (zero AI/SaaS cost) and opens as a
 * fully editable multi-layer document inside Brandforge's Fabric.js editor.
 */
export const READY_TO_USE_STORED_TEMPLATES: StoredTemplateRecord[] = [
  {
    templateKey: "editorial-hero-card",
    name: "Editorial Hero Card",
    family: "editorial-hero",
    version: 1,
    description:
      "Full-bleed photo with a dark readability scrim, eyebrow badge, bold headline, supporting copy, and CTA pill.",
    supportedFormats: [
      "INSTAGRAM_PORTRAIT",
      "INSTAGRAM_SQUARE",
      "INSTAGRAM_STORY",
    ],
    supportedChannels: ["INSTAGRAM", "FACEBOOK", "LINKEDIN"],
    supportedPillars: ["PRODUCT", "STORY", "LIFESTYLE"],
    minAssets: 1,
    maxAssets: 1,
    supportsLogo: true,
    slots: [
      { slotKey: "primaryPhoto", slotType: "IMAGE", required: true },
      { slotKey: "logo", slotType: "LOGO", required: false },
      { slotKey: "badge", slotType: "BADGE", required: false },
      { slotKey: "headline", slotType: "TEXT", required: true },
      { slotKey: "supportingText", slotType: "TEXT", required: false },
      { slotKey: "cta", slotType: "CALLOUT", required: true },
    ],
    renderSchema: {
      schemaVersion: 1,
      rendererKey: "stored_layered",
      variant: "NIGHT",
      safeMarginRatio: 0.05,
      layers: [
        {
          kind: "SHAPE",
          elementKey: "canvasBackground",
          name: "Canvas background",
          semanticRole: "BACKGROUND",
          rect: { x: 0, y: 0, width: 1, height: 1 },
          shapeType: "RECTANGLE",
          fillColourToken: "brand.background",
          strokeWidth: 0,
          opacity: 1,
          cornerRadius: 0,
          editable: false,
        },
        {
          kind: "IMAGE",
          elementKey: "heroPhoto",
          name: "Hero photo",
          semanticRole: "PRODUCT_IMAGE",
          slot: "primaryPhoto",
          rect: { x: 0, y: 0, width: 1, height: 1 },
          fit: "COVER",
          clipShape: "RECTANGLE",
          opacity: 1,
          required: true,
        },
        {
          kind: "SHAPE",
          elementKey: "bottomScrim",
          name: "Bottom readability scrim",
          semanticRole: "SHAPE",
          rect: { x: 0, y: 0.48, width: 1, height: 0.52 },
          shapeType: "RECTANGLE",
          fillColourToken: "brand.background",
          strokeWidth: 0,
          opacity: 0.78,
          cornerRadius: 0,
          editable: false,
        },
        {
          kind: "TEXT",
          elementKey: "brandWordmark",
          name: "Brand name",
          semanticRole: "LOGO",
          slot: "brandName",
          rect: { x: 0.07, y: 0.06, width: 0.5, height: 0.05 },
          fontSizeRatio: 0.028,
          minFontSizeRatio: 0.02,
          weight: 700,
          lineHeight: 1.15,
          letterSpacing: 1.5,
          alignment: "LEFT",
          verticalAlignment: "TOP",
          maximumLines: 1,
          colourToken: "fixed.white",
          required: false,
          hideable: true,
        },
        {
          kind: "IMAGE",
          elementKey: "brandLogo",
          name: "Brand logo",
          semanticRole: "LOGO",
          slot: "logo",
          rect: { x: 0.72, y: 0.055, width: 0.21, height: 0.07 },
          fit: "CONTAIN",
          clipShape: "RECTANGLE",
          opacity: 1,
          required: false,
        },
        {
          kind: "TEXT",
          elementKey: "eyebrowBadge",
          name: "Eyebrow badge",
          semanticRole: "BADGE",
          slot: "badge",
          rect: { x: 0.07, y: 0.53, width: 0.36, height: 0.048 },
          fontSizeRatio: 0.022,
          minFontSizeRatio: 0.016,
          weight: 700,
          lineHeight: 1.1,
          letterSpacing: 1,
          alignment: "CENTER",
          verticalAlignment: "CENTER",
          maximumLines: 1,
          colourToken: "brand.background",
          backgroundColourToken: "brand.accent",
          required: false,
          hideable: true,
          defaultText: "FEATURED",
        },
        {
          kind: "TEXT",
          elementKey: "headline",
          name: "Headline",
          semanticRole: "HEADLINE",
          slot: "headline",
          rect: { x: 0.07, y: 0.6, width: 0.86, height: 0.16 },
          fontSizeRatio: 0.062,
          minFontSizeRatio: 0.036,
          weight: 700,
          lineHeight: 1.12,
          letterSpacing: 0,
          alignment: "LEFT",
          verticalAlignment: "TOP",
          maximumLines: 3,
          colourToken: "fixed.white",
          required: true,
          hideable: false,
        },
        {
          kind: "TEXT",
          elementKey: "supportingText",
          name: "Supporting copy",
          semanticRole: "BODY_TEXT",
          slot: "supportingText",
          rect: { x: 0.07, y: 0.77, width: 0.84, height: 0.085 },
          fontSizeRatio: 0.028,
          minFontSizeRatio: 0.02,
          weight: 400,
          lineHeight: 1.3,
          letterSpacing: 0,
          alignment: "LEFT",
          verticalAlignment: "TOP",
          maximumLines: 2,
          colourToken: "brand.foreground",
          required: false,
          hideable: true,
        },
        {
          kind: "TEXT",
          elementKey: "cta",
          name: "Call to action",
          semanticRole: "CTA",
          slot: "cta",
          rect: { x: 0.07, y: 0.875, width: 0.44, height: 0.062 },
          fontSizeRatio: 0.026,
          minFontSizeRatio: 0.018,
          weight: 700,
          lineHeight: 1.1,
          letterSpacing: 0.5,
          alignment: "CENTER",
          verticalAlignment: "CENTER",
          maximumLines: 1,
          colourToken: "fixed.white",
          backgroundColourToken: "brand.primary",
          required: true,
          hideable: true,
          defaultText: "Learn more",
        },
      ],
    },
  },
  {
    templateKey: "split-product-showcase",
    name: "Split Product Showcase",
    family: "product-showcase",
    version: 1,
    description:
      "Crisp rounded product photo in the upper frame paired with a clean branded copy panel and CTA below.",
    supportedFormats: [
      "INSTAGRAM_PORTRAIT",
      "INSTAGRAM_SQUARE",
      "INSTAGRAM_STORY",
    ],
    supportedChannels: ["INSTAGRAM", "FACEBOOK", "LINKEDIN"],
    supportedPillars: ["PRODUCT", "OFFER", "EDUCATION"],
    minAssets: 1,
    maxAssets: 1,
    supportsLogo: true,
    slots: [
      { slotKey: "primaryPhoto", slotType: "IMAGE", required: true },
      { slotKey: "logo", slotType: "LOGO", required: false },
      { slotKey: "headline", slotType: "TEXT", required: true },
      { slotKey: "supportingText", slotType: "TEXT", required: false },
      { slotKey: "cta", slotType: "CALLOUT", required: true },
    ],
    renderSchema: {
      schemaVersion: 1,
      rendererKey: "stored_layered",
      variant: "WARM",
      safeMarginRatio: 0.05,
      layers: [
        {
          kind: "SHAPE",
          elementKey: "canvasBackground",
          name: "Canvas background",
          semanticRole: "BACKGROUND",
          rect: { x: 0, y: 0, width: 1, height: 1 },
          shapeType: "RECTANGLE",
          fillColourToken: "brand.foreground",
          strokeWidth: 0,
          opacity: 1,
          cornerRadius: 0,
          editable: false,
        },
        {
          kind: "IMAGE",
          elementKey: "productPhoto",
          name: "Product photo",
          semanticRole: "PRODUCT_IMAGE",
          slot: "primaryPhoto",
          rect: { x: 0.06, y: 0.06, width: 0.88, height: 0.5 },
          fit: "COVER",
          clipShape: "ROUNDED_RECTANGLE",
          opacity: 1,
          required: true,
        },
        {
          kind: "SHAPE",
          elementKey: "accentDivider",
          name: "Accent divider",
          semanticRole: "DECORATION",
          rect: { x: 0.07, y: 0.6, width: 0.16, height: 0.008 },
          shapeType: "RECTANGLE",
          fillColourToken: "brand.primary",
          strokeWidth: 0,
          opacity: 1,
          cornerRadius: 4,
          editable: true,
        },
        {
          kind: "TEXT",
          elementKey: "brandWordmark",
          name: "Brand name",
          semanticRole: "LOGO",
          slot: "brandName",
          rect: { x: 0.52, y: 0.585, width: 0.41, height: 0.04 },
          fontSizeRatio: 0.023,
          minFontSizeRatio: 0.017,
          weight: 700,
          lineHeight: 1.15,
          letterSpacing: 1.2,
          alignment: "RIGHT",
          verticalAlignment: "TOP",
          maximumLines: 1,
          colourToken: "brand.primary",
          required: false,
          hideable: true,
        },
        {
          kind: "IMAGE",
          elementKey: "brandLogo",
          name: "Brand logo",
          semanticRole: "LOGO",
          slot: "logo",
          rect: { x: 0.72, y: 0.875, width: 0.21, height: 0.065 },
          fit: "CONTAIN",
          clipShape: "RECTANGLE",
          opacity: 1,
          required: false,
        },
        {
          kind: "TEXT",
          elementKey: "headline",
          name: "Headline",
          semanticRole: "HEADLINE",
          slot: "headline",
          rect: { x: 0.07, y: 0.635, width: 0.86, height: 0.13 },
          fontSizeRatio: 0.054,
          minFontSizeRatio: 0.032,
          weight: 700,
          lineHeight: 1.14,
          letterSpacing: 0,
          alignment: "LEFT",
          verticalAlignment: "TOP",
          maximumLines: 2,
          colourToken: "brand.background",
          required: true,
          hideable: false,
        },
        {
          kind: "TEXT",
          elementKey: "supportingText",
          name: "Supporting copy",
          semanticRole: "BODY_TEXT",
          slot: "supportingText",
          rect: { x: 0.07, y: 0.775, width: 0.84, height: 0.08 },
          fontSizeRatio: 0.027,
          minFontSizeRatio: 0.019,
          weight: 400,
          lineHeight: 1.3,
          letterSpacing: 0,
          alignment: "LEFT",
          verticalAlignment: "TOP",
          maximumLines: 2,
          colourToken: "brand.background",
          required: false,
          hideable: true,
        },
        {
          kind: "TEXT",
          elementKey: "cta",
          name: "Call to action",
          semanticRole: "CTA",
          slot: "cta",
          rect: { x: 0.07, y: 0.875, width: 0.44, height: 0.062 },
          fontSizeRatio: 0.026,
          minFontSizeRatio: 0.018,
          weight: 700,
          lineHeight: 1.1,
          letterSpacing: 0.5,
          alignment: "CENTER",
          verticalAlignment: "CENTER",
          maximumLines: 1,
          colourToken: "fixed.white",
          backgroundColourToken: "brand.primary",
          required: true,
          hideable: true,
          defaultText: "Shop now",
        },
      ],
    },
  },
  {
    templateKey: "bold-promo-offer",
    name: "Bold Promo & Offer",
    family: "promo-offer",
    version: 1,
    description:
      "High-contrast promotional announcement with brand-primary backdrop, offer badge, oversized headline, and white CTA button. Works with or without a photo.",
    supportedFormats: [
      "INSTAGRAM_PORTRAIT",
      "INSTAGRAM_SQUARE",
      "INSTAGRAM_STORY",
      "FACEBOOK_LANDSCAPE",
    ],
    supportedChannels: ["INSTAGRAM", "FACEBOOK", "LINKEDIN"],
    supportedPillars: ["OFFER", "ANNOUNCEMENT", "PROMO"],
    minAssets: 0,
    maxAssets: 1,
    supportsLogo: true,
    slots: [
      { slotKey: "badge", slotType: "BADGE", required: false },
      { slotKey: "headline", slotType: "TEXT", required: true },
      { slotKey: "supportingText", slotType: "TEXT", required: false },
      { slotKey: "cta", slotType: "CALLOUT", required: true },
      { slotKey: "logo", slotType: "LOGO", required: false },
    ],
    renderSchema: {
      schemaVersion: 1,
      rendererKey: "stored_layered",
      variant: "NIGHT",
      safeMarginRatio: 0.05,
      layers: [
        {
          kind: "SHAPE",
          elementKey: "canvasBackground",
          name: "Canvas background",
          semanticRole: "BACKGROUND",
          rect: { x: 0, y: 0, width: 1, height: 1 },
          shapeType: "RECTANGLE",
          fillColourToken: "brand.primary",
          strokeWidth: 0,
          opacity: 1,
          cornerRadius: 0,
          editable: false,
        },
        {
          kind: "SHAPE",
          elementKey: "accentCard",
          name: "Inner frame",
          semanticRole: "SHAPE",
          rect: { x: 0.055, y: 0.055, width: 0.89, height: 0.89 },
          shapeType: "RECTANGLE",
          fillColourToken: "brand.background",
          strokeWidth: 0,
          opacity: 0.22,
          cornerRadius: 36,
          editable: false,
        },
        {
          kind: "TEXT",
          elementKey: "brandWordmark",
          name: "Brand name",
          semanticRole: "LOGO",
          slot: "brandName",
          rect: { x: 0.1, y: 0.1, width: 0.8, height: 0.045 },
          fontSizeRatio: 0.026,
          minFontSizeRatio: 0.018,
          weight: 700,
          lineHeight: 1.15,
          letterSpacing: 2,
          alignment: "CENTER",
          verticalAlignment: "TOP",
          maximumLines: 1,
          colourToken: "fixed.white",
          required: false,
          hideable: true,
        },
        {
          kind: "TEXT",
          elementKey: "offerBadge",
          name: "Offer badge",
          semanticRole: "BADGE",
          slot: "badge",
          rect: { x: 0.28, y: 0.21, width: 0.44, height: 0.055 },
          fontSizeRatio: 0.024,
          minFontSizeRatio: 0.016,
          weight: 700,
          lineHeight: 1.1,
          letterSpacing: 1.4,
          alignment: "CENTER",
          verticalAlignment: "CENTER",
          maximumLines: 1,
          colourToken: "brand.background",
          backgroundColourToken: "brand.accent",
          required: false,
          hideable: true,
          defaultText: "LIMITED OFFER",
        },
        {
          kind: "TEXT",
          elementKey: "headline",
          name: "Headline",
          semanticRole: "HEADLINE",
          slot: "headline",
          rect: { x: 0.09, y: 0.31, width: 0.82, height: 0.28 },
          fontSizeRatio: 0.076,
          minFontSizeRatio: 0.04,
          weight: 700,
          lineHeight: 1.1,
          letterSpacing: 0,
          alignment: "CENTER",
          verticalAlignment: "CENTER",
          maximumLines: 3,
          colourToken: "fixed.white",
          required: true,
          hideable: false,
        },
        {
          kind: "TEXT",
          elementKey: "supportingText",
          name: "Supporting copy",
          semanticRole: "BODY_TEXT",
          slot: "supportingText",
          rect: { x: 0.12, y: 0.62, width: 0.76, height: 0.12 },
          fontSizeRatio: 0.03,
          minFontSizeRatio: 0.02,
          weight: 400,
          lineHeight: 1.32,
          letterSpacing: 0,
          alignment: "CENTER",
          verticalAlignment: "TOP",
          maximumLines: 3,
          colourToken: "brand.foreground",
          required: false,
          hideable: true,
        },
        {
          kind: "TEXT",
          elementKey: "cta",
          name: "Call to action",
          semanticRole: "CTA",
          slot: "cta",
          rect: { x: 0.24, y: 0.79, width: 0.52, height: 0.072 },
          fontSizeRatio: 0.028,
          minFontSizeRatio: 0.019,
          weight: 700,
          lineHeight: 1.1,
          letterSpacing: 0.6,
          alignment: "CENTER",
          verticalAlignment: "CENTER",
          maximumLines: 1,
          colourToken: "brand.background",
          backgroundColourToken: "fixed.white",
          required: true,
          hideable: true,
          defaultText: "Claim offer",
        },
      ],
    },
  },
  {
    templateKey: "customer-quote-proof",
    name: "Customer Proof & Quote",
    family: "social-proof",
    version: 1,
    description:
      "Trust-building testimonial card with accent bar, bold quote headline, attribution line, and optional circular photo.",
    supportedFormats: [
      "INSTAGRAM_PORTRAIT",
      "INSTAGRAM_SQUARE",
      "INSTAGRAM_STORY",
    ],
    supportedChannels: ["INSTAGRAM", "FACEBOOK", "LINKEDIN"],
    supportedPillars: ["PROOF", "TESTIMONIAL", "TRUST"],
    minAssets: 0,
    maxAssets: 1,
    supportsLogo: true,
    slots: [
      { slotKey: "primaryPhoto", slotType: "IMAGE", required: false },
      { slotKey: "badge", slotType: "BADGE", required: false },
      { slotKey: "headline", slotType: "TEXT", required: true },
      { slotKey: "supportingText", slotType: "TEXT", required: false },
      { slotKey: "cta", slotType: "CALLOUT", required: true },
    ],
    renderSchema: {
      schemaVersion: 1,
      rendererKey: "stored_layered",
      variant: "NIGHT",
      safeMarginRatio: 0.05,
      layers: [
        {
          kind: "SHAPE",
          elementKey: "canvasBackground",
          name: "Canvas background",
          semanticRole: "BACKGROUND",
          rect: { x: 0, y: 0, width: 1, height: 1 },
          shapeType: "RECTANGLE",
          fillColourToken: "brand.background",
          strokeWidth: 0,
          opacity: 1,
          cornerRadius: 0,
          editable: false,
        },
        {
          kind: "SHAPE",
          elementKey: "quoteAccentBar",
          name: "Quote accent bar",
          semanticRole: "DECORATION",
          rect: { x: 0.08, y: 0.25, width: 0.015, height: 0.34 },
          shapeType: "RECTANGLE",
          fillColourToken: "brand.accent",
          strokeWidth: 0,
          opacity: 1,
          cornerRadius: 8,
          editable: true,
        },
        {
          kind: "TEXT",
          elementKey: "proofBadge",
          name: "Review badge",
          semanticRole: "BADGE",
          slot: "badge",
          rect: { x: 0.08, y: 0.09, width: 0.42, height: 0.05 },
          fontSizeRatio: 0.022,
          minFontSizeRatio: 0.016,
          weight: 700,
          lineHeight: 1.1,
          letterSpacing: 1.2,
          alignment: "CENTER",
          verticalAlignment: "CENTER",
          maximumLines: 1,
          colourToken: "brand.background",
          backgroundColourToken: "brand.accent",
          required: false,
          hideable: true,
          defaultText: "CLIENT REVIEW",
        },
        {
          kind: "TEXT",
          elementKey: "headline",
          name: "Quote headline",
          semanticRole: "HEADLINE",
          slot: "headline",
          rect: { x: 0.125, y: 0.24, width: 0.79, height: 0.34 },
          fontSizeRatio: 0.056,
          minFontSizeRatio: 0.032,
          weight: 700,
          lineHeight: 1.2,
          letterSpacing: 0,
          alignment: "LEFT",
          verticalAlignment: "TOP",
          maximumLines: 4,
          colourToken: "fixed.white",
          required: true,
          hideable: false,
        },
        {
          kind: "TEXT",
          elementKey: "supportingText",
          name: "Attribution",
          semanticRole: "BODY_TEXT",
          slot: "supportingText",
          rect: { x: 0.125, y: 0.61, width: 0.62, height: 0.09 },
          fontSizeRatio: 0.027,
          minFontSizeRatio: 0.019,
          weight: 400,
          lineHeight: 1.3,
          letterSpacing: 0,
          alignment: "LEFT",
          verticalAlignment: "TOP",
          maximumLines: 2,
          colourToken: "brand.foreground",
          required: false,
          hideable: true,
        },
        {
          kind: "IMAGE",
          elementKey: "proofAvatar",
          name: "Featured photo",
          semanticRole: "PRODUCT_IMAGE",
          slot: "primaryPhoto",
          rect: { x: 0.74, y: 0.68, width: 0.18, height: 0.145 },
          fit: "COVER",
          clipShape: "ELLIPSE",
          opacity: 1,
          required: false,
        },
        {
          kind: "TEXT",
          elementKey: "brandWordmark",
          name: "Brand name",
          semanticRole: "LOGO",
          slot: "brandName",
          rect: { x: 0.08, y: 0.76, width: 0.56, height: 0.045 },
          fontSizeRatio: 0.024,
          minFontSizeRatio: 0.017,
          weight: 700,
          lineHeight: 1.15,
          letterSpacing: 1.5,
          alignment: "LEFT",
          verticalAlignment: "TOP",
          maximumLines: 1,
          colourToken: "brand.accent",
          required: false,
          hideable: true,
        },
        {
          kind: "TEXT",
          elementKey: "cta",
          name: "Call to action",
          semanticRole: "CTA",
          slot: "cta",
          rect: { x: 0.08, y: 0.855, width: 0.44, height: 0.064 },
          fontSizeRatio: 0.026,
          minFontSizeRatio: 0.018,
          weight: 700,
          lineHeight: 1.1,
          letterSpacing: 0.5,
          alignment: "CENTER",
          verticalAlignment: "CENTER",
          maximumLines: 1,
          colourToken: "fixed.white",
          backgroundColourToken: "brand.primary",
          required: true,
          hideable: true,
          defaultText: "Book now",
        },
      ],
    },
  },
  {
    templateKey: "minimal-photo-frame",
    name: "Minimal Photo Frame",
    family: "minimal-gallery",
    version: 1,
    description:
      "Gallery-style framed photo with generous brand mat border, centered wordmark, crisp minimal headline, and subtle CTA.",
    supportedFormats: [
      "INSTAGRAM_PORTRAIT",
      "INSTAGRAM_SQUARE",
      "INSTAGRAM_STORY",
    ],
    supportedChannels: ["INSTAGRAM", "FACEBOOK", "LINKEDIN"],
    supportedPillars: ["LIFESTYLE", "PRODUCT", "BRAND"],
    minAssets: 1,
    maxAssets: 1,
    supportsLogo: true,
    slots: [
      { slotKey: "primaryPhoto", slotType: "IMAGE", required: true },
      { slotKey: "logo", slotType: "LOGO", required: false },
      { slotKey: "headline", slotType: "TEXT", required: true },
      { slotKey: "supportingText", slotType: "TEXT", required: false },
      { slotKey: "cta", slotType: "CALLOUT", required: true },
    ],
    renderSchema: {
      schemaVersion: 1,
      rendererKey: "stored_layered",
      variant: "WARM",
      safeMarginRatio: 0.05,
      layers: [
        {
          kind: "SHAPE",
          elementKey: "canvasBackground",
          name: "Canvas background",
          semanticRole: "BACKGROUND",
          rect: { x: 0, y: 0, width: 1, height: 1 },
          shapeType: "RECTANGLE",
          fillColourToken: "brand.foreground",
          strokeWidth: 0,
          opacity: 1,
          cornerRadius: 0,
          editable: false,
        },
        {
          kind: "TEXT",
          elementKey: "brandWordmark",
          name: "Brand name",
          semanticRole: "LOGO",
          slot: "brandName",
          rect: { x: 0.14, y: 0.055, width: 0.72, height: 0.045 },
          fontSizeRatio: 0.025,
          minFontSizeRatio: 0.017,
          weight: 700,
          lineHeight: 1.15,
          letterSpacing: 2.2,
          alignment: "CENTER",
          verticalAlignment: "TOP",
          maximumLines: 1,
          colourToken: "brand.background",
          required: false,
          hideable: true,
        },
        {
          kind: "IMAGE",
          elementKey: "galleryPhoto",
          name: "Framed photo",
          semanticRole: "PRODUCT_IMAGE",
          slot: "primaryPhoto",
          rect: { x: 0.09, y: 0.12, width: 0.82, height: 0.56 },
          fit: "COVER",
          clipShape: "ROUNDED_RECTANGLE",
          opacity: 1,
          required: true,
        },
        {
          kind: "TEXT",
          elementKey: "headline",
          name: "Headline",
          semanticRole: "HEADLINE",
          slot: "headline",
          rect: { x: 0.09, y: 0.715, width: 0.82, height: 0.11 },
          fontSizeRatio: 0.048,
          minFontSizeRatio: 0.028,
          weight: 700,
          lineHeight: 1.16,
          letterSpacing: 0,
          alignment: "CENTER",
          verticalAlignment: "TOP",
          maximumLines: 2,
          colourToken: "brand.background",
          required: true,
          hideable: false,
        },
        {
          kind: "TEXT",
          elementKey: "supportingText",
          name: "Supporting copy",
          semanticRole: "BODY_TEXT",
          slot: "supportingText",
          rect: { x: 0.12, y: 0.825, width: 0.76, height: 0.055 },
          fontSizeRatio: 0.024,
          minFontSizeRatio: 0.017,
          weight: 400,
          lineHeight: 1.25,
          letterSpacing: 0,
          alignment: "CENTER",
          verticalAlignment: "TOP",
          maximumLines: 2,
          colourToken: "brand.background",
          required: false,
          hideable: true,
        },
        {
          kind: "TEXT",
          elementKey: "cta",
          name: "Call to action",
          semanticRole: "CTA",
          slot: "cta",
          rect: { x: 0.3, y: 0.895, width: 0.4, height: 0.052 },
          fontSizeRatio: 0.023,
          minFontSizeRatio: 0.016,
          weight: 700,
          lineHeight: 1.1,
          letterSpacing: 0.6,
          alignment: "CENTER",
          verticalAlignment: "CENTER",
          maximumLines: 1,
          colourToken: "fixed.white",
          backgroundColourToken: "brand.primary",
          required: true,
          hideable: true,
          defaultText: "Explore",
        },
      ],
    },
  },
];

function aspectRatioForFormat(format: OutputFormat): string {
  switch (format) {
    case "INSTAGRAM_SQUARE":
      return "1:1";
    case "INSTAGRAM_PORTRAIT":
      return "4:5";
    case "INSTAGRAM_STORY":
      return "9:16";
    case "FACEBOOK_LANDSCAPE":
      return "40:21";
  }
}

function fullCoverCrop(input: {
  sourceWidth: number;
  sourceHeight: number;
  targetWidth: number;
  targetHeight: number;
}) {
  const sourceRatio = input.sourceWidth / input.sourceHeight;
  const targetRatio = input.targetWidth / input.targetHeight;
  if (sourceRatio > targetRatio) {
    const width = targetRatio / sourceRatio;
    return {
      x: Number(((1 - width) / 2).toFixed(6)),
      y: 0,
      width: Number(width.toFixed(6)),
      height: 1,
    };
  }
  const height = sourceRatio / targetRatio;
  return {
    x: 0,
    y: Number(((1 - height) / 2).toFixed(6)),
    width: 1,
    height: Number(height.toFixed(6)),
  };
}

export type StoredTemplateRenderInput = {
  templateKey: string;
  templateVersion?: number;
  renderSchema?: StoredLayeredRenderSchemaV1;
  format: OutputFormat;
  platform?: SocialProvider;
  brand: {
    name: string;
    primaryColour: string;
    accentColour: string;
    backgroundColour: string;
    foregroundColour: string;
  };
  copy: {
    headline: string;
    supportingText?: string;
    cta?: string;
    badge?: string;
  };
  primaryAsset?: { id: string; width: number; height: number };
  logoAsset?: { id: string; width: number; height: number };
};

/**
 * Resolves a stored layered template blueprint into a validated
 * ResolvedCreativeLayoutV1 ready for Sharp PNG rendering or Fabric.js editing.
 */
export async function resolveStoredLayeredTemplateLayout(
  input: StoredTemplateRenderInput,
): Promise<ResolvedCreativeLayoutV1> {
  const fallbackRecord = READY_TO_USE_STORED_TEMPLATES.find(
    (item) => item.templateKey === input.templateKey,
  );
  const schema = storedLayeredRenderSchemaV1.parse(
    input.renderSchema ?? fallbackRecord?.renderSchema,
  );
  const templateVersion = input.templateVersion ?? fallbackRecord?.version ?? 1;
  const dimensions = outputDimensions[input.format];
  const minSide = Math.min(dimensions.width, dimensions.height);
  const safeMargin = Math.round(minSide * schema.safeMarginRatio);
  const safeArea = {
    x: safeMargin,
    y: safeMargin,
    width: dimensions.width - safeMargin * 2,
    height: dimensions.height - safeMargin * 2,
  };
  const brandTokens = {
    name: input.brand.name.trim() || "Brand",
    colours: {
      "brand.primary": input.brand.primaryColour.toUpperCase(),
      "brand.accent": input.brand.accentColour.toUpperCase(),
      "brand.background": input.brand.backgroundColour.toUpperCase(),
      "brand.foreground": input.brand.foregroundColour.toUpperCase(),
      "fixed.white": "#FFFFFF",
    },
    fonts: {
      "system-arial": "system-arial",
    },
  };

  const layers: EditableCreativeLayerV1[] = [];
  const sourceAssetIds: string[] = [];
  const formatSlug = input.format.toLowerCase();

  for (let index = 0; index < schema.layers.length; index++) {
    const blueprint = schema.layers[index]!;
    const geometry = {
      x: Math.round(blueprint.rect.x * dimensions.width),
      y: Math.round(blueprint.rect.y * dimensions.height),
      width: Math.max(1, Math.round(blueprint.rect.width * dimensions.width)),
      height: Math.max(
        1,
        Math.round(blueprint.rect.height * dimensions.height),
      ),
      rotation: 0,
      scaleX: 1 as const,
      scaleY: 1 as const,
      origin: "TOP_LEFT" as const,
      rotationOrigin: "CENTRE" as const,
    };

    const id = stableLayerId({
      templateId: input.templateKey,
      templateVersion,
      format: formatSlug,
      semanticRole: blueprint.semanticRole,
      templateElementKey: blueprint.elementKey,
      occurrenceIndex: index,
    });

    if (blueprint.kind === "SHAPE") {
      const permanentlyLocked = !blueprint.editable;
      layers.push({
        id,
        type: "SHAPE",
        semanticRole: blueprint.semanticRole,
        name: blueprint.name,
        geometry,
        zIndex: index * 10,
        visible: true,
        locked: permanentlyLocked,
        constraints: {
          movable: blueprint.editable,
          resizable: blueprint.editable,
          rotatable: false,
          deletable: false,
          hideable: blueprint.editable,
          reorderable: false,
          replaceable: false,
          permanentlyLocked,
          required: !blueprint.editable,
          ...(blueprint.editable ? { safeBounds: safeArea } : {}),
        },
        binding: { templateElementKey: blueprint.elementKey },
        shape: {
          shapeType: blueprint.shapeType,
          ...(blueprint.fillColourToken
            ? { fillColourToken: blueprint.fillColourToken }
            : {}),
          ...(blueprint.strokeColourToken
            ? { strokeColourToken: blueprint.strokeColourToken }
            : {}),
          strokeWidth: blueprint.strokeWidth,
          opacity: blueprint.opacity,
          cornerRadius: blueprint.cornerRadius,
          renderVariant: "SOLID",
        },
      });
      continue;
    }

    if (blueprint.kind === "IMAGE") {
      const asset =
        blueprint.slot === "logo" ? input.logoAsset : input.primaryAsset;
      if (!asset) {
        if (blueprint.required) {
          throw new Error(
            `Stored template ${input.templateKey} requires ${blueprint.slot}.`,
          );
        }
        continue;
      }
      if (!sourceAssetIds.includes(asset.id)) sourceAssetIds.push(asset.id);
      const crop =
        blueprint.fit === "COVER"
          ? fullCoverCrop({
              sourceWidth: asset.width,
              sourceHeight: asset.height,
              targetWidth: geometry.width,
              targetHeight: geometry.height,
            })
          : { x: 0, y: 0, width: 1, height: 1 };
      layers.push({
        id,
        type: "IMAGE",
        semanticRole: blueprint.semanticRole,
        name: blueprint.name,
        geometry,
        zIndex: index * 10,
        visible: true,
        locked: false,
        constraints: {
          movable: blueprint.slot === "logo" || geometry.width < dimensions.width,
          resizable: true,
          rotatable: false,
          deletable: false,
          hideable: !blueprint.required,
          reorderable: false,
          replaceable: true,
          permanentlyLocked: false,
          required: blueprint.required,
          ...(blueprint.slot === "logo" ? { safeBounds: safeArea } : {}),
        },
        binding: {
          templateElementKey: blueprint.elementKey,
          assetSlot: blueprint.slot,
        },
        image: {
          assetId: asset.id,
          semanticSlot: blueprint.slot,
          fit: blueprint.fit,
          crop,
          focalPoint: { x: 0.5, y: 0.5 },
          clipShape: blueprint.clipShape,
          opacity: blueprint.opacity,
          replacementPolicy: "APPROVED_ASSETS_ONLY",
        },
      });
      continue;
    }

    // TEXT layer
    const rawValue =
      blueprint.slot === "headline"
        ? input.copy.headline
        : blueprint.slot === "supportingText"
          ? (input.copy.supportingText ?? "")
          : blueprint.slot === "cta"
            ? (input.copy.cta ?? blueprint.defaultText ?? "Learn more")
            : blueprint.slot === "badge"
              ? (input.copy.badge ?? blueprint.defaultText ?? "")
              : brandTokens.name;
    const trimmed = rawValue.trim();
    if (!trimmed && !blueprint.required) continue;
    const finalText = trimmed || blueprint.defaultText || brandTokens.name;

    const preferredFontSize = Math.max(
      14,
      Math.round(minSide * blueprint.fontSizeRatio),
    );
    const minimumFontSize = Math.max(
      12,
      Math.round(minSide * blueprint.minFontSizeRatio),
    );
    const measured = await fitMeasuredText({
      value: finalText,
      font: "Arial",
      weight: blueprint.weight,
      maximumFontSize: preferredFontSize,
      minimumFontSize,
      lineHeight: blueprint.lineHeight,
      letterSpacing: blueprint.letterSpacing,
      maximumWidth: geometry.width,
      maximumHeight: geometry.height,
      maximumLines: blueprint.maximumLines,
      overflowStrategy: "FIT_WITHIN_LIMITS",
    });
    if (measured.overflow) {
      throw new Error(
        `Text for ${blueprint.elementKey} does not fit stored template ${input.templateKey}.`,
      );
    }

    const copyField =
      blueprint.slot === "headline" ||
      blueprint.slot === "supportingText" ||
      blueprint.slot === "cta"
        ? blueprint.slot
        : undefined;

    layers.push({
      id,
      type: "TEXT",
      semanticRole: blueprint.semanticRole,
      name: blueprint.name,
      geometry,
      zIndex: index * 10,
      visible: true,
      locked: false,
      constraints: {
        movable: true,
        resizable: true,
        rotatable: false,
        deletable: false,
        hideable: blueprint.hideable,
        reorderable: false,
        replaceable: false,
        permanentlyLocked: false,
        required: blueprint.required,
        safeBounds: safeArea,
        allowedFontTokens: ["system-arial"],
        allowedColourTokens: ALL_BRAND_COLOUR_TOKENS,
      },
      binding: {
        templateElementKey: blueprint.elementKey,
        ...(copyField ? { copyField } : {}),
      },
      text: {
        value: finalText,
        fontToken: "system-arial",
        fontSize: measured.fontSize,
        minimumFontSize,
        weight: blueprint.weight,
        lineHeight: blueprint.lineHeight,
        letterSpacing: blueprint.letterSpacing,
        alignment: blueprint.alignment,
        verticalAlignment: blueprint.verticalAlignment,
        maximumLines: blueprint.maximumLines,
        overflowStrategy: "FIT_WITHIN_LIMITS",
        colourToken: blueprint.colourToken,
        ...(blueprint.backgroundColourToken
          ? { backgroundColourToken: blueprint.backgroundColourToken }
          : {}),
        measuredLines: measured.lines,
        measuredWidth: measured.width,
        measuredHeight: measured.height,
        overflow: false,
      },
    });
  }

  return validateResolvedCreativeLayout({
    schemaVersion: 1,
    template: {
      id: input.templateKey,
      version: templateVersion,
      rendererKey: "stored_layered",
      variant: schema.variant,
    },
    format: {
      key: input.format,
      width: dimensions.width,
      height: dimensions.height,
      aspectRatio: aspectRatioForFormat(input.format),
      ...(input.platform ? { platform: input.platform } : {}),
    },
    brandTokens,
    layers,
    policy: {
      safeArea,
      snapThreshold: 8,
    },
    sourceAssetIds,
  });
}

/**
 * Loads an APPROVED stored_layered template from Supabase public.templates,
 * falling back to the built-in ready-to-use templates if not yet seeded.
 */
export async function loadStoredLayeredTemplate(
  templateKey: string,
): Promise<{ version: number; renderSchema: StoredLayeredRenderSchemaV1 } | null> {
  try {
    const database = createSupabaseAdminClient();
    const { data, error } = await database
      .from("templates")
      .select("version,render_schema")
      .eq("template_key", templateKey)
      .eq("renderer_key", "stored_layered")
      .eq("status", "APPROVED")
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!error && data?.render_schema) {
      return {
        version: Number(data.version),
        renderSchema: storedLayeredRenderSchemaV1.parse(data.render_schema),
      };
    }
  } catch {
    // Fall back to the ready-to-use template bundle when running without DB.
  }
  const builtIn = READY_TO_USE_STORED_TEMPLATES.find(
    (item) => item.templateKey === templateKey,
  );
  if (!builtIn) return null;
  return {
    version: builtIn.version,
    renderSchema: builtIn.renderSchema,
  };
}

/**
 * Bannerbear-style one-call renderer: resolves a stored layered template into
 * an EditableCreativeDocumentV1 + Sharp PNG/JPEG bytes at $0 external API cost.
 */
export async function renderStoredLayeredTemplate(
  input: StoredTemplateRenderInput & {
    documentId: string;
    workspaceId: string;
    brandId: string;
    projectId: string;
    creativeVersionId: string;
    createdBy: string;
    createdAt?: string;
    assets: Map<string, Uint8Array>;
    output?: "png" | "jpeg";
  },
): Promise<{
  layout: ResolvedCreativeLayoutV1;
  document: EditableCreativeDocumentV1;
  rendered: Awaited<ReturnType<typeof renderSharpCreativeSpec>>;
  documentChecksum: string;
  visualChecksum: string;
}> {
  const stored = input.renderSchema
    ? {
        version: input.templateVersion ?? 1,
        renderSchema: input.renderSchema,
      }
    : await loadStoredLayeredTemplate(input.templateKey);
  if (!stored) {
    throw new Error(`Stored layered template "${input.templateKey}" not found.`);
  }
  const layout = await resolveStoredLayeredTemplateLayout({
    ...input,
    templateVersion: stored.version,
    renderSchema: stored.renderSchema,
  });
  const now = input.createdAt ?? new Date().toISOString();
  const document = validateEditableCreativeDocument(
    layoutToEditableDocument({
      layout,
      id: input.documentId,
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      projectId: input.projectId,
      baseCreativeVersionId: input.creativeVersionId,
      savedCreativeVersionId: input.creativeVersionId,
      generatedDocumentId: input.documentId,
      createdBy: input.createdBy,
      createdAt: now,
      status: "SAVED",
      revision: 0,
    }),
  );
  const spec = editableDocumentToSharpRenderSpec(document, input.output ?? "png");
  const rendered = await renderSharpCreativeSpec({
    spec,
    assets: input.assets,
  });
  return {
    layout,
    document,
    rendered,
    documentChecksum: documentIdentityChecksum(document),
    visualChecksum: visualContentChecksum(document),
  };
}
