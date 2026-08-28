export const HTML_SOCIAL_TEMPLATE_IDS = [
  "editorial-photo-headline-01",
] as const;

export type HtmlSocialTemplateId = (typeof HTML_SOCIAL_TEMPLATE_IDS)[number];

export type HtmlSocialRenderInput = {
  width: number;
  height: number;
  templateId: HtmlSocialTemplateId;
  content: {
    eyebrow?: string;
    headline: string;
    body?: string;
    label?: string;
  };
  brand: {
    name: string;
    logoUrl?: string;
    primaryColor?: string;
    secondaryColor?: string;
    backgroundColor?: string;
    textColor?: string;
  };
  assets: {
    heroImage?: string;
    heroPosition?: string;
  };
};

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
