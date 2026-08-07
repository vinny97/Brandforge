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
    // Prefer natural local phrasing without always forcing "nearby".
    queries.push(`${offering} near ${place} ${country}`);
    queries.push(`${industry} serving ${place} ${country}`);
    queries.push(`${industry} ${place} ${country}`);
    // Broader: drop city, keep region when both known.
    if (city && region) {
      queries.push(`${offering} ${region} ${country}`);
    }
  } else if (scope === "SAAS") {
    const brandName = input.businessName?.trim();
    queries.push(
      `${industry} software for ${audience || "small businesses"}`,
    );
    queries.push(`${offering} platform alternatives ${country}`);
    queries.push(`${industry} SaaS tools`);
    // Category peers / alternatives phrasing (never rely on this alone).
    if (brandName && brandName.length >= 3) {
      queries.push(`${brandName} alternatives`);
    }
    if (audience) {
      queries.push(`AI ${industry} tools for ${audience}`);
    }
  } else if (scope === "ECOMMERCE") {
    queries.push(`${country} online brands selling ${offering}`);
    queries.push(`${offering} online stores ${country}`);
    queries.push(`${offering} ecommerce brands ${country}`);
    if (input.region?.trim()) {
      queries.push(`${offering} brands ${input.region.trim()} ${country}`);
    }
  } else if (scope === "NATIONAL") {
    // Agencies / professional services without a strong local footprint.
    if (audience) {
      queries.push(`${industry} for ${audience} ${country}`);
    }
    queries.push(`${industry} ${country}`);
    queries.push(`${offering} companies ${country}`);
  } else {
    // ONLINE default (coaching, digital services, etc.)
    queries.push(`${offering} brands ${country}`);
    queries.push(`${industry} online ${country}`);
    if (audience) {
      queries.push(`${offering} for ${audience}`);
    }
  }

  // Always keep a product-only broadening option last (no city).
  // Room for city + region + product-only failure paths (spec §10).
  const broad = `${offering} ${country}`.replace(/\s+/g, " ").trim();
  const unique = [
    ...new Set(queries.map((q) => q.replace(/\s+/g, " ").trim())),
  ].filter(Boolean);
  const primary = unique.filter((q) => q !== broad);
  const finalQueries = [...new Set([...primary.slice(0, 4), broad])].filter(
    Boolean,
  );

  return {
    scope,
    queries: finalQueries,
    location: scopeUsesLocation(scope)
      ? city || region || undefined
      : undefined,
    country,
  };
}
