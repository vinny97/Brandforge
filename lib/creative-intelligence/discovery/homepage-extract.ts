/** Lightweight homepage text extraction — no second AI call. */
export function extractProfileFromHomepageText(input: {
  title: string;
  description?: string | null;
  markdown?: string | null;
}): {
  locationText?: string | null;
  shortDescription?: string | null;
  positioning?: string | null;
  offerings?: string[];
} {
  const rawMarkdown = input.markdown ?? "";
  const markdownFlat = rawMarkdown.replace(/\s+/g, " ").trim();
  const description = (input.description ?? "").trim();
  const blob = `${input.title}. ${description} ${markdownFlat.slice(0, 2_500)}`;

  const locationMatch =
    blob.match(
      /\b(?:based in|serving|located in)\s+([A-Z][A-Za-z\s'-]{2,40})/,
    ) ||
    blob.match(
      /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}),\s*(UK|United Kingdom|England|Scotland|Wales|USA|US)\b/,
    );
  const locationText = locationMatch?.[1]
    ? `${locationMatch[1]}${locationMatch[2] ? `, ${locationMatch[2]}` : ""}`.trim()
    : null;

  const offeringMatches = [
    ...blob.matchAll(
      /\b(?:we (?:offer|provide|specialise in|specialize in|sell)|services? include[sd]?|products? include[sd]?)\s+([^.]{8,120})/gi,
    ),
  ]
    .map((match) => match[1].replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, 6);

  const headingOfferings = [...rawMarkdown.matchAll(/^#{1,3}\s+(.{3,60})$/gm)]
    .map((match) => match[1].trim())
    .filter(
      (heading) =>
        !/home|about|contact|blog|menu|login|cart|privacy|terms/i.test(heading),
    )
    .slice(0, 6);

  const offerings = [
    ...new Set([...offeringMatches, ...headingOfferings]),
  ].slice(0, 8);

  const shortDescription =
    description.slice(0, 400) ||
    rawMarkdown
      .replace(/^#+\s+/gm, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 400) ||
    null;

  const positioning =
    description.slice(0, 240) ||
    (shortDescription ? shortDescription.slice(0, 240) : null);

  return {
    locationText,
    shortDescription,
    positioning,
    offerings: offerings.length ? offerings : undefined,
  };
}
