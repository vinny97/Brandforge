function fitAtWordBoundary(
  value: unknown,
  maximum: number,
  options: { ellipsis?: boolean } = {},
) {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (trimmed.length <= maximum) return trimmed;

  const suffix = options.ellipsis ? "…" : "";
  const contentLimit = maximum - suffix.length;
  const boundary = trimmed.lastIndexOf(" ", contentLimit);
  const fitted = trimmed
    .slice(0, boundary >= 2 ? boundary : contentLimit)
    .trimEnd();
  return `${fitted}${suffix}`;
}

/**
 * Structured output guarantees the response shape, not presentation limits.
 * Fit bounded display copy before the domain schema validates the brief so a
 * usable plan is not discarded because one generated label is too long.
 */
export function normaliseCreativeBrief(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const brief = value as {
    supportingCopy?: unknown;
    callToAction?: unknown;
    caption?: unknown;
  };
  return {
    ...value,
    supportingCopy: fitAtWordBoundary(brief.supportingCopy, 180, {
      ellipsis: true,
    }),
    callToAction: fitAtWordBoundary(brief.callToAction, 40),
    caption:
      typeof brief.caption === "string"
        ? brief.caption
            .replace(/\s*—\s*/g, ", ")
            .replace(/[ \t]+\n/g, "\n")
            .trim()
        : brief.caption,
  };
}
