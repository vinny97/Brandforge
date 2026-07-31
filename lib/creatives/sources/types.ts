import type {
  CreativeFormat,
  CreativeStrategy,
} from "@/lib/creatives/strategy/types";
export const CREATIVE_SOURCE_TYPES = [
  "brand_asset",
  "uploaded_screenshot",
  "approved_website_capture",
  "structured_visual",
  "ai_supporting_visual",
  "typography",
  "none",
] as const;
export type CreativeSourceType = (typeof CREATIVE_SOURCE_TYPES)[number];
export type CreativeSourceCandidate = {
  type: CreativeSourceType;
  id?: string;
  relevance: number;
  quality: number;
  formatFit: number;
  aspectRatioFit: number;
  evidenceFit: number;
  freshness: number;
  brandFit: number;
};
export type ResolvedCreativeSource = {
  source: CreativeSourceCandidate | null;
  fallbackFormat: CreativeFormat | null;
  requiresUserInput: boolean;
  reason: string;
  strategy: CreativeStrategy;
};
