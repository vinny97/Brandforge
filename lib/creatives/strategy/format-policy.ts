import type { ContentGoal, CreativeFormat } from "./types";

export const formatFallbacks: Record<CreativeFormat, CreativeFormat[]> = {
  asset_led: [
    "website_capture",
    "ai_supporting_visual",
    "typography",
    "text_only",
  ],
  product_screenshot: [
    "website_capture",
    "screenshot_walkthrough",
    "process",
    "typography",
  ],
  website_capture: ["product_screenshot", "asset_led", "process", "typography"],
  screenshot_walkthrough: [
    "product_screenshot",
    "process",
    "carousel_story",
    "typography",
  ],
  comparison: ["checklist", "process", "ai_supporting_visual", "typography"],
  before_after: [
    "asset_led",
    "comparison",
    "ai_supporting_visual",
    "typography",
  ],
  checklist: ["process", "carousel_story", "typography", "text_only"],
  process: ["checklist", "carousel_story", "typography", "text_only"],
  data_visual: ["comparison", "checklist", "typography"],
  quote_proof: ["asset_led", "typography", "text_only"],
  carousel_story: [
    "checklist",
    "process",
    "ai_supporting_visual",
    "typography",
  ],
  ai_supporting_visual: ["checklist", "process", "typography", "text_only"],
  typography: ["checklist", "process", "text_only"],
  text_only: ["typography"],
};

// This is deliberately deterministic for mock and shadow-mode runs. The model
// may recommend a richer strategy, but it still has to satisfy validation.
export function defaultFormatForGoal(
  goal: ContentGoal,
  hasScreenshot: boolean,
  hasAsset: boolean,
): CreativeFormat {
  if (goal === "demonstrate")
    return hasScreenshot ? "product_screenshot" : "process";
  if (goal === "build_trust") return hasAsset ? "asset_led" : "quote_proof";
  if (goal === "educate") return "checklist";
  if (goal === "convert" || goal === "announce")
    return hasAsset ? "asset_led" : "typography";
  return "ai_supporting_visual";
}
