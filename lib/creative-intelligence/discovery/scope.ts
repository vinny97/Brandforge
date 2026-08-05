import type {
  CompetitorDiscoveryBrandInput,
  CompetitorScope,
} from "./types";

const LOCAL_HINTS =
  /\b(plumber|electric|salon|hair|beauty|restaurant|cafe|café|bar|pub|dentist|clinic|gym|hotel|bakery|butcher|florist|garage|mechanic|cleaner|painter|builder|trades?|local|near me)\b/i;
const SAAS_HINTS =
  /\b(saas|software|platform|app|api|subscription|dashboard|automation|crm|analytics)\b/i;
const ECOM_HINTS =
  /\b(ecommerce|e-commerce|online shop|shopify|dtc|direct[- ]to[- ]consumer|storefront)\b/i;
const AGENCY_HINTS =
  /\b(agency|marketing agency|consultancy|consulting|studio)\b/i;

/**
 * Decide whether competitor search should be geo-local or category/online.
 */
export function classifyCompetitorScope(
  input: CompetitorDiscoveryBrandInput,
): CompetitorScope {
  const model = (input.businessModel ?? "").toLowerCase();
  const blob = [
    input.businessType,
    input.industry,
    input.description,
    input.targetAudience,
    ...(input.offerings ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (
    model === "saas" ||
    model === "software" ||
    SAAS_HINTS.test(blob)
  ) {
    return "SAAS";
  }
  if (
    model === "ecommerce" ||
    model === "e-commerce" ||
    ECOM_HINTS.test(blob)
  ) {
    return "ECOMMERCE";
  }
  if (model === "local_service" || model === "local" || LOCAL_HINTS.test(blob)) {
    return "LOCAL";
  }
  if (AGENCY_HINTS.test(blob)) {
    return input.location?.trim() ? "REGIONAL" : "NATIONAL";
  }
  if (model === "marketplace" || model === "online") {
    return "ONLINE";
  }
  // Hospitality / retail enums without strong online signal → local when we have a city.
  if (input.location?.trim()) return "LOCAL";
  return "ONLINE";
}

export function scopeUsesLocation(scope: CompetitorScope): boolean {
  return scope === "LOCAL" || scope === "REGIONAL";
}
