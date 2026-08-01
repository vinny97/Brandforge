import type { ContentGoal, CreativeFormat } from "./types";

export const formatFallbacks: Record<CreativeFormat, CreativeFormat[]> = {
  asset_led: ["website_capture", "ai_supporting_visual", "text_only"],
  product_screenshot: ["website_capture", "screenshot_walkthrough", "process"],
  website_capture: ["product_screenshot", "asset_led", "process"],
  screenshot_walkthrough: ["product_screenshot", "process", "carousel_story"],
  comparison: ["checklist", "process", "ai_supporting_visual"],
  before_after: ["asset_led", "comparison", "ai_supporting_visual"],
  checklist: ["process", "carousel_story", "text_only"],
  process: ["checklist", "carousel_story", "text_only"],
  data_visual: ["comparison", "checklist"],
  quote_proof: ["asset_led", "text_only"],
  carousel_story: ["checklist", "process", "ai_supporting_visual"],
  ai_supporting_visual: ["checklist", "process", "text_only"],
  typography: ["checklist", "process", "text_only"],
  text_only: [],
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
  if (goal === "convert" || goal === "announce") return "asset_led";
  return "ai_supporting_visual";
}
