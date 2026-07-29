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

export function validateBusinessDescription(input: {
  description: string | null | undefined;
  hasOfferingEvidence: boolean;
}) {
  const description = input.description?.replace(/\s+/g, " ").trim() ?? "";
  if (!description) return { valid: false, code: "BUSINESS_DESCRIPTION_SYNTHESIS_FAILED" as const };
  if (provenance.test(description)) return { valid: false, code: "BUSINESS_DESCRIPTION_BOILERPLATE" as const };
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
}) {
  const offerings = [...input.products, ...input.services]
    .map((item) => item.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, 4);
  if (!offerings.length) return null;
  const kind = input.category?.trim() ? ` is a ${input.category.trim()} business` : "";
  const location = input.location?.trim() ? ` in ${input.location.trim()}` : "";
  return `${input.name}${kind}${location} offering ${offerings.join(", ")}.`
    .replace(/\s+/g, " ")
    .slice(0, 500);
}
