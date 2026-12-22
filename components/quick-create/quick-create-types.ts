import type {
  AdminImageModelOption,
  AdminVideoModelOption,
} from "@/lib/quick-create/admin-models";

export const quickCreateSources = [
  "HEADER",
  "HOME",
  "CALENDAR",
  "POSTS",
  "IDEAS",
  "CAMPAIGN",
  "OPPORTUNITY",
  "CREATIVE_PATTERN",
  "STUDIO",
] as const;

export type QuickCreateSource = (typeof quickCreateSources)[number];

export const quickCreateStates = [
  "CLOSED",
  "DESCRIBE",
  "PLANNING",
  "PLAN_READY",
  "GENERATING",
  "RESULT_READY",
  "ERROR",
  "CONFIRM_CLOSE",
] as const;

export type QuickCreateState = (typeof quickCreateStates)[number];

export const quickCreateFormats = [
  "AUTO",
  "IMAGE",
  "CAROUSEL",
  "SLIDESHOW",
  "REEL",
  "UPLOAD_VIDEO",
] as const;

export type QuickCreateFormat = (typeof quickCreateFormats)[number];

export const quickCreateVisualPreferenceOverrides = [
  "workspace_default",
  "real_assets",
  "balanced",
  "general_images",
] as const;

export type QuickCreateVisualPreferenceOverride =
  (typeof quickCreateVisualPreferenceOverrides)[number];

export type QuickCreateLaunchContext = {
  workspaceId: string;
  source: QuickCreateSource;
  initialPrompt?: string;
  platform?: string;
  initialFormat?: QuickCreateFormat;
  initialSlideshowTemplateId?: string;
  initialSlideshowVisualMode?: import("@/lib/creatives/tiktok-slideshow/types").TikTokSlideshowVisualMode;
  campaignId?: string;
  campaignItemId?: string;
  ideaId?: string;
  opportunityId?: string;
  suggestedDate?: string;
  selectedAssetIds?: string[];
  productOrServiceId?: string;
  creativePatternId?: string;
};

export type QuickCreateMediaSource =
  | "CUSTOMER_UPLOAD"
  | "WEBSITE"
  | "BRAND_LIBRARY"
  | "PRODUCT"
  | "SCREENSHOT";

export type QuickCreateMediaAsset = {
  id: string;
  label: string;
  url: string;
  source: QuickCreateMediaSource;
  width: number;
  height: number;
  isPreferred: boolean;
};

export type QuickCreateBrandIdentity = {
  brandName: string;
  instagramAccountName?: string;
  profileImageUrl?: string;
};

export type QuickCreateConceptPreview = {
  id: string;
  conceptType?: string;
  title: string;
  hook: string;
  angle: string;
  summary: string;
  mediaStrategy: string;
  templateFamily?: string;
  estimatedCostClass?: string;
  fitReasons?: string[];
  assignedAssetIds?: string[];
  recommended?: boolean;
  requiresAiGeneration?: boolean;
  visualDirection?: string;
};

export type QuickCreateProposal = {
  id: string;
  expiresAt: string;
  interpretedGoal: string;
  platform: "INSTAGRAM" | "TIKTOK";
  format: "IMAGE" | "CAROUSEL" | "SLIDESHOW" | "REEL";
  outputFormat: "INSTAGRAM_PORTRAIT" | "INSTAGRAM_STORY";
  dimensions: { width: number; height: number };
  selectedAssetIds: string[];
  recommendedAssetIds: string[];
  productionStyle: "BRANDFORGE_DESIGN";
  creativeAngle: string;
  headlineDirection: string;
  callToAction: string;
  approvalRequired: boolean;
  estimatedCredits: number;
  currentBalance: number;
  missingMediaRecommendation?: string;
  warnings: string[];
  /** Lightweight concept options when Compare 3 (or concept scoring) is active. */
  concepts?: QuickCreateConceptPreview[];
  compareThreeConcepts?: boolean;
  selectedConceptId?: string | null;
  conceptSelectionReason?: string | null;
};

export type QuickCreateResult = {
  projectId: string;
  creativeVersionId: string;
  versionNumber: number;
  imageUrl: string;
  mediaType?: "IMAGE" | "CAROUSEL" | "VIDEO";
  carouselSlideUrls?: string[];
  carouselSlides?: Array<{
    id: string;
    slideNumber: number;
    sourceType: string;
    sourceAssetId?: string;
  }>;
  videoUrl?: string;
  headline: string;
  supportingCopy: string | null;
  callToAction: string;
  caption: string;
  hashtags: string[];
  sourceImageAssetId?: string;
  postId?: string;
  postStatus?: string;
  scheduledFor?: string | null;
};

export type QuickCreateSession = {
  id: string;
  openedAt: string;
  workspaceId: string;
  source: QuickCreateSource;
  state: QuickCreateState;
  prompt: string;
  platform: string;
  format: QuickCreateFormat;
  slideshowTemplateId?: string;
  slideshowVisualMode?: import("@/lib/creatives/tiktok-slideshow/types").TikTokSlideshowVisualMode;
  visualPreferenceOverride: QuickCreateVisualPreferenceOverride;
  adminImageModel?: AdminImageModelOption;
  adminVideoModel?: AdminVideoModelOption;
  campaignId?: string;
  campaignItemId?: string;
  ideaId?: string;
  opportunityId?: string;
  suggestedDate?: string;
  productOrServiceId?: string;
  creativePatternId?: string;
  selectedAssetIds: string[];
  assets: QuickCreateMediaAsset[];
  brandIdentity?: QuickCreateBrandIdentity;
  recommendedAssetIds: string[];
  mediaStatus: "IDLE" | "LOADING" | "READY" | "ERROR";
  mediaError?: string;
  mediaTrayOpen: boolean;
  proposal?: QuickCreateProposal;
  projectId?: string;
  generationJobId?: string;
  generationStage?: string;
  result?: QuickCreateResult;
  resultActionError?: string;
  errorMessage?: string;
  errorReturnState?: QuickCreateState;
  dirty: boolean;
};
