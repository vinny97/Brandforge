import type { CrawledWebsite } from "../types";

const STYLE_RULES: Array<[RegExp, string]> = [
  [/\b(luxury|bespoke|exclusive|premium|elegant)\b/i, "Luxury"],
  [/\b(playful|fun|colourful|colorful|creative)\b/i, "Playful"],
  [/\b(traditional|heritage|established|classic)\b/i, "Traditional"],
  [/\b(professional|trusted|expert|corporate)\b/i, "Professional"],
  [/\b(friendly|community|welcoming|family)\b/i, "Friendly"],
  [/\b(modern|innovative|digital|technology)\b/i, "Modern"],
];

export class BrandStyleDetectorService {
  detect(website: CrawledWebsite) {
    const evidence = website.pages
      .map((page) => `${page.title ?? ""} ${page.description ?? ""}`)
      .join(" ");
    const visualStyle =
      STYLE_RULES.find(([pattern]) => pattern.test(evidence))?.[1] ?? "Minimal";
    const fontEvidence = website.fonts.join(" ").toLowerCase();
    const typography = /serif/.test(fontEvidence)
      ? /playfair|baskerville|garamond|georgia/.test(fontEvidence)
        ? "Classic"
        : "Serif"
      : /inter|roboto|helvetica|arial|sans/.test(fontEvidence)
        ? "Sans-serif"
        : /bold|black|heavy/.test(fontEvidence)
          ? "Bold"
          : "Modern";
    return {
      colours: website.prominentColours.slice(0, 8),
      visualStyle,
      typography,
      fonts: website.fonts.slice(0, 8),
      headingFont: website.headingFont ?? website.fonts[0] ?? null,
      bodyFont:
        website.bodyFont ?? website.fonts[1] ?? website.fonts[0] ?? null,
    };
  }
}
