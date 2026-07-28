export const workspaceRoles = [
  "OWNER",
  "ADMIN",
  "EDITOR",
  "REVIEWER",
  "VIEWER",
] as const;
export type WorkspaceRole = (typeof workspaceRoles)[number];

export type WorkspaceMembership = {
  id: string;
  workspace_id: string;
  user_id: string;
  role: WorkspaceRole;
};

export const outputFormats = [
  "INSTAGRAM_SQUARE",
  "INSTAGRAM_PORTRAIT",
  "INSTAGRAM_STORY",
  "FACEBOOK_LANDSCAPE",
] as const;
export type OutputFormat = (typeof outputFormats)[number];

export const outputDimensions: Record<
  OutputFormat,
  { width: number; height: number }
> = {
  INSTAGRAM_SQUARE: { width: 1080, height: 1080 },
  INSTAGRAM_PORTRAIT: { width: 1080, height: 1350 },
  INSTAGRAM_STORY: { width: 1080, height: 1920 },
  FACEBOOK_LANDSCAPE: { width: 1200, height: 630 },
};

export const templateKeys = [
  "bold-headline",
  "product-spotlight",
  "educational-tip",
] as const;
export type TemplateKey = (typeof templateKeys)[number];

export type Brand = {
  id: string;
  workspace_id: string;
  name: string;
  website_url: string | null;
  industry: string | null;
  short_description: string | null;
  detailed_description: string | null;
  target_audience: string | null;
  brand_voice: string | null;
  visual_style: string | null;
  primary_colour: string;
  secondary_colour: string;
  accent_colour: string;
  light_background_colour: string;
  dark_background_colour: string;
  default_call_to_action: string | null;
  brand_guidelines: string | null;
  required_phrases: string[];
  prohibited_words: string[];
  logo_asset_id: string | null;
  onboarding_status:
    | "DRAFT"
    | "ANALYSING"
    | "REVIEW_REQUIRED"
    | "COMPLETE"
    | "FAILED";
  updated_at: string;
};

export type GeneratedCreativeBrief = {
  objective: string;
  intendedAudience: string;
  headline: string;
  supportingCopy: string | null;
  callToAction: string;
  caption: string;
  hashtags: string[];
  visualConcept: string;
  imageSubject: string;
  compositionDirection: string;
  imagePrompt: string;
  exclusions: string[];
  templateFamily: TemplateKey;
};

export type GeneratedCreativeImage = {
  bytes: Buffer;
  mimeType: "image/png" | "image/jpeg";
  width: number;
  height: number;
  provider: string;
  model: string;
  providerRequestId?: string;
  metadata?: Record<string, unknown>;
};

export type RenderedCreative = {
  bytes: Buffer;
  mimeType: "image/png";
  width: number;
  height: number;
};
