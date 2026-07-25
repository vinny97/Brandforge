import { createHash } from "node:crypto";

const words = (value: string) =>
  new Set(
    value
      .toLowerCase()
      .normalize("NFKC")
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((word) => word.length > 2),
  );

export function jaccardSimilarity(left: string, right: string) {
  const a = words(left);
  const b = words(right);
  if (!a.size && !b.size) return 1;
  let overlap = 0;
  for (const word of a) if (b.has(word)) overlap++;
  return overlap / Math.max(1, a.size + b.size - overlap);
}

export function contentFingerprint(input: {
  headline?: string;
  caption?: string;
  offer?: string;
  callToAction?: string;
  recipeKey?: string;
  productId?: string;
}) {
  return createHash("sha256")
    .update(
      JSON.stringify({
        headline: input.headline?.toLowerCase().trim(),
        caption: [...words(input.caption ?? "")].sort(),
        offer: input.offer?.toLowerCase().trim(),
        callToAction: input.callToAction?.toLowerCase().trim(),
        recipeKey: input.recipeKey,
        productId: input.productId,
      }),
    )
    .digest("hex");
}

export function duplicationScore(
  candidate: {
    headline: string;
    caption: string;
    offer?: string;
    callToAction?: string;
    recipeKey?: string;
  },
  recent: (typeof candidate)[],
) {
  return recent.reduce((maximum, item) => {
    const lexical =
      0.55 * jaccardSimilarity(candidate.headline, item.headline) +
      0.3 * jaccardSimilarity(candidate.caption, item.caption);
    const structured =
      (candidate.offer && candidate.offer === item.offer ? 0.07 : 0) +
      (candidate.callToAction && candidate.callToAction === item.callToAction
        ? 0.04
        : 0) +
      (candidate.recipeKey && candidate.recipeKey === item.recipeKey
        ? 0.04
        : 0);
    return Math.max(maximum, Math.min(1, lexical + structured));
  }, 0);
}
