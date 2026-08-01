import type { TikTokSlideRole, TikTokSlideSourceType } from "./types";
import type { CreativeFormat } from "@/lib/creatives/strategy/types";

const sourcePolicy: Record<
  TikTokSlideRole,
  { sources: TikTokSlideSourceType[]; format: CreativeFormat }
> = {
  hook: {
    sources: [
      "brand_asset",
      "riverflow_supporting_visual",
      "structured_visual",
    ],
    format: "asset_led",
  },
  problem: {
    sources: ["brand_asset", "riverflow_supporting_visual"],
    format: "ai_supporting_visual",
  },
  agitation: {
    sources: ["structured_visual", "riverflow_supporting_visual"],
    format: "comparison",
  },
  insight: {
    sources: ["structured_visual", "brand_asset"],
    format: "checklist",
  },
  solution: {
    sources: [
      "brand_asset",
      "product_screenshot",
      "website_capture",
      "structured_visual",
    ],
    format: "asset_led",
  },
  demonstration: {
    sources: ["product_screenshot", "website_capture", "brand_asset"],
    format: "screenshot_walkthrough",
  },
  proof: {
    sources: ["brand_asset", "product_screenshot", "website_capture"],
    format: "before_after",
  },
  cta: {
    sources: ["brand_asset", "structured_visual", "typography"],
    format: "typography",
  },
};

export function sourcePolicyForTikTokSlide(role: TikTokSlideRole) {
  return sourcePolicy[role];
}
