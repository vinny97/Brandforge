export type NormalisedRadius = {
  raw: string | number | null;
  shape: "square" | "soft" | "rounded" | "pill";
  radiusToken: "none" | "sm" | "md" | "lg" | "full";
};

export function normaliseBorderRadius(
  value: string | number | null | undefined,
): NormalisedRadius {
  const raw = value ?? null;
  const pixels =
    typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
  if (!Number.isFinite(pixels) || pixels <= 1)
    return { raw, shape: "square", radiusToken: "none" };
  if (pixels >= 999 || /%|rem|em/.test(String(value)))
    return { raw, shape: "pill", radiusToken: "full" };
  if (pixels <= 6) return { raw, shape: "soft", radiusToken: "sm" };
  if (pixels <= 14) return { raw, shape: "rounded", radiusToken: "md" };
  return { raw, shape: "rounded", radiusToken: "lg" };
}

export function normaliseFontFamily(value?: string | null) {
  const raw = value?.trim() || null;
  if (!raw) return { raw, token: null };
  const primary = raw.split(",")[0]?.replace(/["']/g, "").trim() || raw;
  const token = /serif/i.test(primary)
    ? "serif"
    : /mono/i.test(primary)
      ? "mono"
      : "sans";
  return { raw, primary, token };
}

export function visualFingerprint(input: {
  colours: string[];
  headingFont?: string | null;
  bodyFont?: string | null;
  style?: string | null;
  assetIds: string[];
}) {
  const colours = input.colours.filter((colour) =>
    /^#[0-9a-f]{6}$/i.test(colour),
  );
  const style = input.style?.toLowerCase() ?? "";
  const moodTags = [
    /premium|luxury|editorial/.test(style) ? "premium" : null,
    /playful|friendly|colourful/.test(style) ? "friendly" : null,
    /modern|technology|minimal/.test(style) ? "modern" : null,
  ].filter((value): value is string => Boolean(value));
  return {
    moodTags: moodTags.length ? moodTags : ["clear", "considered"],
    aestheticTags: style ? [style] : ["website-derived"],
    colorSystem: {
      primary: colours[0] ?? null,
      secondary: colours[1] ?? null,
      accent: colours[2] ?? null,
      background: null,
      surface: null,
      text: null,
    },
    typography: {
      headingFont: normaliseFontFamily(input.headingFont),
      bodyFont: normaliseFontFamily(input.bodyFont),
      hierarchy: "balanced",
    },
    layout: {
      density: "balanced",
      alignment: "mixed",
      cornerStyle: normaliseBorderRadius(null),
      shadowStyle: "subtle",
      imageTreatment: ["website-assets-first"],
    },
    preferredPatterns: [
      "Use real website imagery where an eligible asset exists.",
    ],
    forbiddenPatterns: [
      "No neon gradients",
      "No cartoon illustrations",
      "No generic office stock photography",
      "No excessive drop shadows",
    ],
    evidenceAssetIds: input.assetIds,
    confidenceByField: {
      colours: colours.length ? 0.8 : 0.2,
      typography: input.headingFont || input.bodyFont ? 0.65 : 0.2,
      layout: 0.35,
    },
  };
}
