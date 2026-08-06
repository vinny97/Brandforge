import type {
  CompetitorDiscoveryBrandInput,
  CompetitorScope,
} from "./types";

const LOCAL_HINTS =
  /\b(plumber|electric|salon|hair|beauty|barber|nail|restaurant|cafe|café|coffee|dessert|waffle|bar|pub|dentist|clinic|accountant|accounting|solicitor|lawyer|gym|hotel|bakery|butcher|florist|garage|mechanic|cleaner|painter|builder|trades?|local|near me)\b/i;
const SAAS_HINTS =
  /\b(saas|software|platform|app|api|subscription|dashboard|automation|crm|analytics)\b/i;
const ECOM_HINTS =
  /\b(ecommerce|e-commerce|online shop|shopify|dtc|direct[- ]to[- ]consumer|storefront|skincare brand)\b/i;
const AGENCY_HINTS =
  /\b(agency|marketing agency|consultancy|consulting|studio)\b/i;
const ONLINE_SERVICE_HINTS =
  /\b(online coaching|fitness coaching|remote coaching|virtual|digital course|course creator)\b/i;

/**
 * Decide whether competitor search should be geo-local or category/online.
 */
export function classifyCompetitorScope(
  input: CompetitorDiscoveryBrandInput,
): CompetitorScope {
  const model = (input.businessModel ?? "").toLowerCase();
  // Do not use targetAudience for scope: agencies often serve "SaaS startups"
  // without being SaaS products themselves.
  const selfBlob = [
    input.businessType,
    input.industry,
    input.description,
    ...(input.offerings ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (model === "saas" || model === "software") {
    return "SAAS";
  }
  if (model === "ecommerce" || model === "e-commerce") {
    return "ECOMMERCE";
  }
  if (model === "local_service" || model === "local") {
    return "LOCAL";
  }
  if (model === "marketplace" || model === "online") {
    return "ONLINE";
  }
  if (model === "agency") {
    return input.location?.trim() ? "REGIONAL" : "NATIONAL";
  }

  // Agency before SaaS so "marketing agency for SaaS" is not misclassified.
  if (AGENCY_HINTS.test(selfBlob)) {
    return input.location?.trim() ? "REGIONAL" : "NATIONAL";
  }
  if (SAAS_HINTS.test(selfBlob)) {
    return "SAAS";
  }
  if (ECOM_HINTS.test(selfBlob)) {
    return "ECOMMERCE";
  }
  if (LOCAL_HINTS.test(selfBlob)) {
    return "LOCAL";
  }
  if (ONLINE_SERVICE_HINTS.test(selfBlob)) {
    return "ONLINE";
  }
  // Hospitality / retail enums without strong online signal → local when we have a city.
  if (input.location?.trim()) return "LOCAL";
  return "ONLINE";
}

export function scopeUsesLocation(scope: CompetitorScope): boolean {
  return scope === "LOCAL" || scope === "REGIONAL";
}
