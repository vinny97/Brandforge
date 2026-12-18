import { reelInputSchema, type ReelInput } from "./types";

export interface ScrapedBrandReelSource {
  brandName: string;
  logoUrl?: string | null;
  colours?: {
    background?: string | null;
    foreground?: string | null;
    accent?: string | null;
    secondary?: string | null;
  };
  fonts?: {
    heading?: string | null;
    body?: string | null;
  };
  scrapedImageUrls: string[];
  composition?: ReelInput["composition"];
  motionStyle?: ReelInput["motionStyle"];
  beats: Array<{
    headline: string;
    body?: string;
    durationSeconds?: number;
  }>;
  callToAction: string;
  audioUrl?: string | null;
  fps?: 24 | 30;
}

function isUsableMediaUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "file:"
    );
  } catch {
    return false;
  }
}

/**
 * Converts scraped website media + brand profile + short copy beats into a
 * validated `ReelInput` ready for `HyperframesVideoCreativeRenderer.renderReel()`.
 * Zero paid AI video generation is required.
 */
export function buildReelInputFromScrapedBrand(
  source: ScrapedBrandReelSource,
): ReelInput {
  const fps = source.fps ?? 30;
  const usableImages = source.scrapedImageUrls.filter(isUsableMediaUrl);

  const scenes = source.beats.map((beat, index) => {
    const durationSeconds = Math.max(2, Math.min(8, beat.durationSeconds ?? 3.5));
    const imageUrl =
      usableImages.length > 0
        ? usableImages[index % usableImages.length]!
        : null;

    return {
      durationFrames: Math.round(durationSeconds * fps),
      headline: beat.headline.trim(),
      body: (beat.body ?? "").trim(),
      imageUrl,
      motionPreset: index % 2 === 0 ? "ken_burns_in" : "editorial_lift",
      transitionPreset: "cross_lift",
    };
  });

  return reelInputSchema.parse({
    composition: source.composition ?? "product_spotlight",
    motionStyle: source.motionStyle ?? "premium",
    brand: {
      name: source.brandName.trim(),
      logoUrl: isUsableMediaUrl(source.logoUrl) ? source.logoUrl : null,
      colours: {
        background: source.colours?.background?.trim() || "#FAF9F7",
        foreground: source.colours?.foreground?.trim() || "#18181B",
        accent: source.colours?.accent?.trim() || "#EA5837",
        secondary: source.colours?.secondary?.trim() || "#52525B",
      },
      fonts: {
        heading:
          source.fonts?.heading?.trim() || '"Instrument Serif", Georgia, serif',
        body:
          source.fonts?.body?.trim() ||
          '"Plus Jakarta Sans", -apple-system, sans-serif',
      },
    },
    scenes,
    callToAction: source.callToAction.trim(),
    fps,
    audioUrl: isUsableMediaUrl(source.audioUrl) ? source.audioUrl : null,
    audioVolume: 0.25,
  });
}
