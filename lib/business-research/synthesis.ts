import "server-only";

export const businessDescriptionFailureCodes = [
  "BUSINESS_DESCRIPTION_BOILERPLATE",
  "BUSINESS_DESCRIPTION_TOO_VAGUE",
  "BUSINESS_DESCRIPTION_UNSUPPORTED",
  "BUSINESS_DESCRIPTION_MISSING_OFFERING",
  "BUSINESS_DESCRIPTION_SYNTHESIS_FAILED",
] as const;

export type BusinessDescriptionFailureCode =
  (typeof businessDescriptionFailureCodes)[number];

const provenance = /public information collected|according to (?:the )?(?:website|site)|website (?:provides|says)|(?:crawl|scrap)(?:ed|ing)/i;
const vague = /^(?:[\w&'’.-]+\s+){0,5}(?:business|company|brand)(?:\s+profile)?[.!]?$/i;
const malformedDescription = /(?:\{=|#{1,6}|\s[-–—]\s|\boffering\s+(?:focused|improved|secure)\b)/i;
const sourceBoilerplate = /(?:get started|start (?:your )?(?:free )?trial|sign up|log in|learn more|click here|cookie|privacy policy|terms of use|build a complete website|using the assistance|\{=|#{1,6})/i;
const offeringBoilerplate = /(?:get started|start (?:your )?(?:free )?trial|sign up|log in|learn more|click here|build a complete website|using the assistance|\{=|#{1,6}|https?:\/\/)/i;

export function validateBusinessDescription(input: {
  description: string | null | undefined;
  hasOfferingEvidence: boolean;
}) {
  const description = input.description?.replace(/\s+/g, " ").trim() ?? "";
  if (!description) return { valid: false, code: "BUSINESS_DESCRIPTION_SYNTHESIS_FAILED" as const };
  if (provenance.test(description) || malformedDescription.test(description))
    return { valid: false, code: "BUSINESS_DESCRIPTION_BOILERPLATE" as const };
  if (vague.test(description) || description.length < 28)
    return { valid: false, code: "BUSINESS_DESCRIPTION_TOO_VAGUE" as const };
  if (!input.hasOfferingEvidence)
    return { valid: false, code: "BUSINESS_DESCRIPTION_MISSING_OFFERING" as const };
  return { valid: true as const, description: description.slice(0, 500) };
}

export function deterministicBusinessDescription(input: {
  name: string;
  category?: string | null;
  products: string[];
  services: string[];
  location?: string | null;
  sourceTitle?: string | null;
  sourceDescription?: string | null;
}) {
  const sourceDescription = sourceBusinessDescription(input.sourceDescription);
  if (sourceDescription) return sourceDescription;

  const offerings = meaningfulOfferingCandidates([
    ...input.products,
    ...input.services,
  ]).slice(0, 4);
  if (!offerings.length) {
    const descriptor = sourceTitleDescriptor(input.name, input.sourceTitle);
    if (!descriptor || !input.category?.trim()) return null;
    const [focus, ...locationParts] = descriptor.split(/\s+in\s+/i);
    const focusText = focus.toLowerCase();
    const locationText = locationParts.length
      ? ` in ${locationParts.join(" in ")}`
      : "";
    return `${input.name} is a ${input.category.trim().toLowerCase()} focused on ${focusText}${locationText}.`
      .replace(/\s+/g, " ")
      .slice(0, 500);
  }
  const kind = input.category?.trim() ? ` is a ${input.category.trim()} business` : "";
  const location = input.location?.trim() ? ` in ${input.location.trim()}` : "";
  return `${input.name}${kind}${location} offering ${offerings.join(", ")}.`
    .replace(/\s+/g, " ")
    .slice(0, 500);
}

export function sourceBusinessDescription(value?: string | null) {
  const description = value
    ?.replace(/\s+/g, " ")
    .replace(/^[,;:\s]+|[,;:\s]+$/g, "")
    .trim();
  if (!description || description.length < 35) return null;

  const firstSentence = description.match(/^(.{35,500}?[.!?])(?:[,;]?\s|$)/)?.[1];
  const candidate = (firstSentence ?? description).slice(0, 500).trim();
  if (sourceBoilerplate.test(candidate)) return null;
  return /[.!?]$/.test(candidate) ? candidate : `${candidate}.`;
}

export function meaningfulOfferingCandidates(values: string[]) {
  return [
    ...new Set(
      values
        .map((item) => item.replace(/\s+/g, " ").trim())
        .filter(
          (item) =>
            item.length >= 3 &&
            item.length <= 90 &&
            !offeringBoilerplate.test(item) &&
            !/\s[-–—]\s/.test(item) &&
            !/^(?:improved|secure|focused)\b/i.test(item) &&
            !/^(?:creatively|easily|quickly|simple|everything|more)$/i.test(
              item,
            ),
        ),
    ),
  ];
}

function sourceTitleDescriptor(name: string, sourceTitle?: string | null) {
  const title = sourceTitle?.replace(/\s+/g, " ").trim();
  if (!title) return null;
  const normalizedName = name.trim().toLowerCase();
  const parts = title
    .split(/\s*[|–—]\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  const candidate =
    parts.find((part) => !part.toLowerCase().includes(normalizedName)) ??
    title.replace(new RegExp(`^${escapeRegExp(name)}\\s*[:|–—-]?\\s*`, "i"), "");
  if (
    candidate.length < 8 ||
    candidate.length > 180 ||
    /^(?:home|homepage|official (?:site|website)|welcome)$/i.test(candidate)
  )
    return null;
  return candidate.replace(/[.!?]+$/, "");
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
