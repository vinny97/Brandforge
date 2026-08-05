import { classifyCompetitorScope, scopeUsesLocation } from "./scope";
import type {
  CompetitorDiscoveryBrandInput,
  CompetitorScope,
} from "./types";

export type BuiltDiscoveryQueries = {
  scope: CompetitorScope;
  queries: string[];
  location?: string;
  country?: string;
};

function primaryOffering(input: CompetitorDiscoveryBrandInput) {
  return (
    input.offerings?.find((item) => item.trim().length > 2)?.trim() ||
    input.industry?.trim() ||
    input.businessType?.trim() ||
    "business"
  );
}

/**
 * Build 1–3 Firecrawl search queries from the brand profile and scope.
 */
export function buildCompetitorSearchQueries(
  input: CompetitorDiscoveryBrandInput,
): BuiltDiscoveryQueries {
  const scope = classifyCompetitorScope(input);
  const country = (input.countryCode ?? "GB").toUpperCase();
  const city = input.location?.trim();
  const region = input.region?.trim();
  const offering = primaryOffering(input);
  const audience = input.targetAudience?.trim();
  const industry = input.industry?.trim() || offering;
  const queries: string[] = [];

  if (scope === "LOCAL" || scope === "REGIONAL") {
    const place = city || region || country;
    queries.push(`${offering} near ${place} ${country}`);
    queries.push(`${industry} ${place} ${country}`);
    if (city && region) {
      queries.push(`${offering} ${region} ${country}`);
    }
  } else if (scope === "SAAS") {
    queries.push(
      `${industry} software for ${audience || "small businesses"}`,
    );
    queries.push(`${offering} platform alternatives ${country}`);
    queries.push(`${industry} SaaS tools`);
  } else if (scope === "ECOMMERCE") {
    queries.push(
      `${country} online brands selling ${offering}`,
    );
    queries.push(`${offering} online stores ${country}`);
    queries.push(`best ${offering} ecommerce brands ${country}`);
  } else if (scope === "NATIONAL") {
    queries.push(`${industry} ${country}`);
    queries.push(`${offering} companies ${country}`);
  } else {
    // ONLINE default
    queries.push(`${offering} brands ${country}`);
    queries.push(`${industry} online ${country}`);
    if (audience) {
      queries.push(`${offering} for ${audience}`);
    }
  }

  // Always have a product-only broadening option last.
  queries.push(`${offering} ${country}`);

  const unique = [...new Set(queries.map((q) => q.replace(/\s+/g, " ").trim()))]
    .filter(Boolean)
    .slice(0, 4);

  return {
    scope,
    queries: unique,
    location: scopeUsesLocation(scope)
      ? city || region || undefined
      : undefined,
    country,
  };
}
