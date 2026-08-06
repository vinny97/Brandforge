import type { ContentGoal, CreativeFormat } from "./types";

export const formatFallbacks: Record<CreativeFormat, CreativeFormat[]> = {
  // Prefer real sources first, then evidence-free layouts. Never invent products/UI.
  asset_led: ["website_capture", "process", "typography", "ai_supporting_visual"],
  product_screenshot: [
    "website_capture",
    "screenshot_walkthrough",
    "process",
    "checklist",
    "typography",
  ],
  website_capture: ["product_screenshot", "asset_led", "process", "typography"],
  screenshot_walkthrough: ["product_screenshot", "process", "carousel_story", "typography"],
  comparison: ["checklist", "process", "typography", "ai_supporting_visual"],
  before_after: ["asset_led", "process", "comparison", "typography"],
  checklist: ["process", "carousel_story", "typography"],
  process: ["checklist", "carousel_story", "typography"],
  data_visual: ["comparison", "checklist", "typography"],
  // Never invent testimonials — fall to offer/trust/process typography.
  quote_proof: ["typography", "process", "checklist", "asset_led"],
  carousel_story: ["checklist", "process", "typography", "ai_supporting_visual"],
  ai_supporting_visual: ["checklist", "process", "typography"],
  typography: ["checklist", "process"],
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
  // Trust without real proof stays typography — never invent testimonials.
  if (goal === "build_trust") return hasAsset ? "asset_led" : "typography";
  if (goal === "educate") return "checklist";
  if (goal === "convert" || goal === "announce") return "asset_led";
  return "ai_supporting_visual";
}
