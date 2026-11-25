import type {
  CreativeImageAnalysis,
  CreativePurpose,
  HtmlSocialTemplateId,
} from "./types";

const OVERLAY_TEMPLATES = [
  "full-bleed-bottom-left-01",
  "full-bleed-top-left-01",
  "full-bleed-centered-01",
  "floating-glass-panel-01",
] as const satisfies readonly HtmlSocialTemplateId[];

export function selectOverlayComposition(input: {
  purpose: CreativePurpose;
  headline?: string;
  body?: string;
  analysis?: CreativeImageAnalysis;
  recentlyUsed?: HtmlSocialTemplateId[];
}): (typeof OVERLAY_TEMPLATES)[number] {
  let preferred: (typeof OVERLAY_TEMPLATES)[number][];
  if (input.body || input.purpose === "educational") {
    preferred = ["floating-glass-panel-01", "full-bleed-top-left-01"];
  } else if (input.purpose === "engagement") {
    preferred = ["full-bleed-centered-01", "full-bleed-bottom-left-01"];
  } else if (input.analysis?.suggestedTextPosition.startsWith("top")) {
    preferred = ["full-bleed-top-left-01", "floating-glass-panel-01"];
  } else {
    preferred = ["full-bleed-bottom-left-01", "full-bleed-centered-01"];
  }
  const candidates = [...preferred, ...OVERLAY_TEMPLATES];
  return (
    candidates.find((id) => !input.recentlyUsed?.includes(id)) ?? preferred[0]
  );
}
