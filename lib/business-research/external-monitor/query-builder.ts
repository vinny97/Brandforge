/**
 * Build low-cadence external search queries for Firecrawl web-scale monitors.
 * Scope by business model — never dozens of hourly queries.
 */

export type ExternalMonitorBrandInput = {
  businessName: string;
  industry?: string | null;
  businessType?: string | null;
  businessModel?: string | null;
  description?: string | null;
  offerings?: string[];
  location?: string | null;
  region?: string | null;
  countryCode?: string | null;
  targetAudience?: string | null;
};

export type BuiltExternalMonitorPlan = {
  queries: string[];
  goal: string;
  scheduleText: string;
  searchWindow: "24h" | "7d";
  maxResults: number;
  scope:
    | "saas"
    | "ecommerce"
    | "local"
    | "hospitality"
    | "professional"
    | "general";
};

function primaryOffering(input: ExternalMonitorBrandInput) {
  return (
    input.offerings?.find((item) => item.trim().length > 2)?.trim() ||
    input.industry?.trim() ||
    input.businessType?.trim() ||
    "business"
  );
}

function detectScope(
  input: ExternalMonitorBrandInput,
): BuiltExternalMonitorPlan["scope"] {
  const blob = [
    input.businessModel,
    input.businessType,
    input.industry,
    input.description,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  if (/saas|software|platform|api|subscription/.test(blob)) return "saas";
  if (/ecommerce|online store|shopify|dtc|retail product/.test(blob))
    return "ecommerce";
  if (/restaurant|cafe|hotel|hospitality|menu|bar\b/.test(blob))
    return "hospitality";
  if (
    /salon|plumber|electric|local|appointment|clinic|dentist|gym|beauty/.test(
      blob,
    )
  )
    return "local";
  if (/agency|consult|accountant|lawyer|professional/.test(blob))
    return "professional";
  return "general";
}

/**
 * 2–4 focused search queries + a judge goal.
 * Daily cadence, 24h window by default.
 */
export function buildExternalSearchMonitorPlan(
  input: ExternalMonitorBrandInput,
): BuiltExternalMonitorPlan {
  const scope = detectScope(input);
  const offering = primaryOffering(input);
  const industry = input.industry?.trim() || offering;
  const country = (input.countryCode ?? "GB").toUpperCase();
  const place = input.location?.trim() || input.region?.trim();
  const audience = input.targetAudience?.trim();
  const queries: string[] = [];

  if (scope === "saas") {
    queries.push(`${industry} news ${country}`);
    queries.push(`${offering} software API changes`);
    queries.push(`social media marketing AI news`);
    if (audience) queries.push(`${industry} for ${audience} trends`);
  } else if (scope === "ecommerce") {
    queries.push(`${offering} trend ${country}`);
    queries.push(`${industry} market news ${country}`);
    queries.push(`${offering} consumer research`);
  } else if (scope === "local" || scope === "hospitality") {
    if (place) {
      queries.push(`${industry} ${place} news`);
      queries.push(`${offering} ${place} ${country}`);
    } else {
      queries.push(`${industry} ${country} news`);
    }
    queries.push(`${industry} marketing ideas small business`);
  } else if (scope === "professional") {
    queries.push(`${industry} news ${country}`);
    queries.push(`${offering} regulation OR compliance ${country}`);
    if (audience) queries.push(`${industry} for ${audience}`);
  } else {
    queries.push(`${industry} news ${country}`);
    queries.push(`${offering} trends ${country}`);
  }

  // Cap at 4 queries — cost and noise control.
  const unique = [
    ...new Set(queries.map((q) => q.replace(/\s+/g, " ").trim())),
  ]
    .filter(Boolean)
    .slice(0, 4);

  const goal = [
    `Find timely public web developments relevant to ${input.businessName},`,
    `a ${industry} business${audience ? ` serving ${audience}` : ""}.`,
    "Prefer industry news, platform changes, local market shifts, and content-worthy trends.",
    "Ignore generic listicles, spam, competitor ad copy, personal social posts,",
    "and anything that would require inventing claims about this business.",
    "Do not treat external news as facts about the customer.",
  ].join(" ");

  return {
    queries: unique,
    goal,
    scheduleText: "daily",
    searchWindow: "24h",
    maxResults: 8,
    scope,
  };
}
