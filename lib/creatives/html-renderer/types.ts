export const HTML_SOCIAL_TEMPLATE_IDS = [
  "editorial-photo-headline-01",
  "photo-first-context-01",
  "photo-only-01",
  "minimal-branded-photo-01",
  "editorial-brand-02",
  "simple-educational-01",
  "food-spotlight-01",
  "conversation-moment-01",
  "full-bleed-bottom-left-01",
  "full-bleed-top-left-01",
  "full-bleed-centered-01",
  "floating-glass-panel-01",
  "typography-editorial-01",
  "process-notes-01",
] as const;

export type HtmlSocialTemplateId = (typeof HTML_SOCIAL_TEMPLATE_IDS)[number];

export type HtmlSocialRenderInput = {
  width: number;
  height: number;
  templateId: HtmlSocialTemplateId;
  content: {
    eyebrow?: string;
    /** Optional for true photo-only organic posts. */
    headline?: string;
    body?: string;
    supportingText?: string;
    points?: string[];
    label?: string;
  };
  brand: {
    name: string;
    logoUrl?: string;
    primaryColor?: string;
    secondaryColor?: string;
    backgroundColor?: string;
    textColor?: string;
    accentColor?: string;
    headingFontFamily?: string;
    bodyFontFamily?: string;
    /** Trusted, internally generated @font-face declarations. */
    fontFacesCss?: string;
    /** Organic posts may omit a visible brand mark when the account context is enough. */
    showMark?: boolean;
  };
  assets: {
    heroImage?: string;
    heroPosition?: string;
    /** Normalised boxes for known faces, products, logos or interface details. */
    protectedRegions?: CreativeProtectedRegion[];
  };
  composition?: {
    textPosition?: CreativeTextPosition;
    textColor?: "light" | "dark";
    contrastTreatment?: CreativeContrastTreatment;
  };
};

export type CreativeTextPosition =
  | "top-left"
  | "top-right"
  | "center"
  | "bottom-left"
  | "bottom-right";

export type CreativeContrastTreatment =
  | "none"
  | "dark-gradient"
  | "light-gradient"
  | "dark-scrim"
  | "glass";

export type CreativeImageRegion = {
  position: Exclude<CreativeTextPosition, "center">;
  luminance: number;
  detail: number;
  quietScore: number;
};

export type CreativeProtectedRegion = {
  x: number;
  y: number;
  width: number;
  height: number;
  kind: "face" | "person" | "product" | "logo" | "interface" | "subject";
  confidence?: number;
  source?: "explicit" | "local-saliency";
};

export type CreativePlacementDecision = {
  safe: boolean;
  position: CreativeTextPosition | null;
  textColor: "light" | "dark";
  contrastTreatment: CreativeContrastTreatment;
  collisionRatio: number;
  fallbackTemplateId?: HtmlSocialTemplateId;
};

export type CreativeImageAnalysis = {
  width: number;
  height: number;
  aspectRatio: number;
  averageLuminance: number;
  focalPoint: { x: number; y: number };
  suggestedObjectPosition: string;
  suggestedTextPosition: CreativeTextPosition;
  suggestedTextColor: "light" | "dark";
  suggestedContrastTreatment: CreativeContrastTreatment;
  regions: CreativeImageRegion[];
  estimatedProtectedRegions: CreativeProtectedRegion[];
};

export type CreativePurpose =
  | "photo"
  | "product"
  | "educational"
  | "engagement"
  | "brand-story";

export type HtmlSocialRenderOutput = {
  success: boolean;
  outputPath?: string;
  width: number;
  height: number;
  templateId: HtmlSocialTemplateId;
  renderTimeMs: number;
  qa?: HtmlSocialRenderQa;
  error?: string;
};

export type HtmlSocialRenderQa = {
  heroLoaded: boolean;
  logoOrBrandRendered: boolean;
  headlineRendered: boolean;
  criticalElementsWithinCanvas: boolean;
  readableTypography: boolean;
  textElementsWithinCanvas: boolean;
  contentOverflow: boolean;
  browserErrors: string[];
};

export type HtmlSocialRasterizer = {
  rasterize(input: {
    html: string;
    width: number;
    height: number;
    outputPath: string;
  }): Promise<HtmlSocialRenderQa>;
};
