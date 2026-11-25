import type { HtmlSocialTemplateId } from "./types";

export type OrganicPresentation =
  | "PHOTO_ONLY"
  | "MINIMAL_CAPTION"
  | "EDITORIAL_BRAND"
  | "PRODUCT_SPOTLIGHT"
  | "EDUCATIONAL"
  | "ENGAGEMENT"
  | "IMAGE_OVERLAY";

export type TemplateCapabilities = {
  id: HtmlSocialTemplateId;
  presentation: OrganicPresentation;
  requiresImage: boolean;
  supports: {
    eyebrow: boolean;
    headline: boolean;
    body: boolean;
    points: boolean;
  };
  limits: {
    headlineMaxChars?: number;
    bodyMaxChars?: number;
    pointsMax?: number;
  };
};

/** Small V1 contract for isolated feed validation, before any production routing. */
export const HTML_SOCIAL_TEMPLATE_CAPABILITIES: Record<
  HtmlSocialTemplateId,
  TemplateCapabilities
> = {
  "editorial-photo-headline-01": {
    id: "editorial-photo-headline-01",
    presentation: "EDITORIAL_BRAND",
    requiresImage: false,
    supports: { eyebrow: true, headline: true, body: true, points: false },
    limits: { headlineMaxChars: 84, bodyMaxChars: 150 },
  },
  "photo-first-context-01": {
    id: "photo-first-context-01",
    presentation: "MINIMAL_CAPTION",
    requiresImage: true,
    supports: { eyebrow: true, headline: true, body: true, points: false },
    limits: { headlineMaxChars: 72, bodyMaxChars: 130 },
  },
  "photo-only-01": {
    id: "photo-only-01",
    presentation: "PHOTO_ONLY",
    requiresImage: true,
    supports: { eyebrow: false, headline: false, body: false, points: false },
    limits: {},
  },
  "minimal-branded-photo-01": {
    id: "minimal-branded-photo-01",
    presentation: "MINIMAL_CAPTION",
    requiresImage: true,
    supports: { eyebrow: false, headline: true, body: false, points: false },
    limits: { headlineMaxChars: 60 },
  },
  "editorial-brand-02": {
    id: "editorial-brand-02",
    presentation: "EDITORIAL_BRAND",
    requiresImage: true,
    supports: { eyebrow: true, headline: true, body: true, points: false },
    limits: { headlineMaxChars: 72, bodyMaxChars: 145 },
  },
  "simple-educational-01": {
    id: "simple-educational-01",
    presentation: "EDUCATIONAL",
    requiresImage: false,
    supports: { eyebrow: true, headline: true, body: true, points: true },
    limits: { headlineMaxChars: 68, bodyMaxChars: 140, pointsMax: 4 },
  },
  "food-spotlight-01": {
    id: "food-spotlight-01",
    presentation: "PRODUCT_SPOTLIGHT",
    requiresImage: true,
    supports: { eyebrow: true, headline: true, body: true, points: false },
    limits: { headlineMaxChars: 56, bodyMaxChars: 90 },
  },
  "conversation-moment-01": {
    id: "conversation-moment-01",
    presentation: "ENGAGEMENT",
    requiresImage: false,
    supports: { eyebrow: false, headline: true, body: false, points: false },
    limits: { headlineMaxChars: 58 },
  },
  "full-bleed-bottom-left-01": {
    id: "full-bleed-bottom-left-01",
    presentation: "IMAGE_OVERLAY",
    requiresImage: true,
    supports: { eyebrow: true, headline: true, body: true, points: false },
    limits: { headlineMaxChars: 84, bodyMaxChars: 140 },
  },
  "full-bleed-top-left-01": {
    id: "full-bleed-top-left-01",
    presentation: "IMAGE_OVERLAY",
    requiresImage: true,
    supports: { eyebrow: true, headline: true, body: true, points: false },
    limits: { headlineMaxChars: 84, bodyMaxChars: 140 },
  },
  "full-bleed-centered-01": {
    id: "full-bleed-centered-01",
    presentation: "IMAGE_OVERLAY",
    requiresImage: true,
    supports: { eyebrow: false, headline: true, body: false, points: false },
    limits: { headlineMaxChars: 64 },
  },
  "floating-glass-panel-01": {
    id: "floating-glass-panel-01",
    presentation: "IMAGE_OVERLAY",
    requiresImage: true,
    supports: { eyebrow: true, headline: true, body: true, points: false },
    limits: { headlineMaxChars: 78, bodyMaxChars: 150 },
  },
  "typography-editorial-01": {
    id: "typography-editorial-01",
    presentation: "EDITORIAL_BRAND",
    requiresImage: false,
    supports: { eyebrow: true, headline: true, body: true, points: false },
    limits: { headlineMaxChars: 84, bodyMaxChars: 180 },
  },
  "process-notes-01": {
    id: "process-notes-01",
    presentation: "EDUCATIONAL",
    requiresImage: false,
    supports: { eyebrow: true, headline: true, body: false, points: true },
    limits: { headlineMaxChars: 72, pointsMax: 3 },
  },
};
