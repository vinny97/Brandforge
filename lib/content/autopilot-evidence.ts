import type { WebsiteContentOpportunity } from "@/lib/business-research/structured-extraction";

export type AutopilotEvidenceSource =
  | "RESEARCH_OPPORTUNITY"
  | "CONFIRMED_FACT"
  | "SAFE_WEBSITE_FACT"
  | "PRODUCT_SERVICE"
  | "BRAND_PROFILE";

export type AutopilotEvidenceOpportunity = {
  id: string;
  topic: string;
  subject: string;
  objective: string;
  contentPillar: string;
  headline: string;
  captionSeed: string;
  callToAction: string;
  sourceUrls: string[];
  source: AutopilotEvidenceSource;
  evidenceType: string;
  confidence: number;
  recommendedFormats: Array<"STATIC" | "CAROUSEL">;
  preferredAssetIds: string[];
};

type ProductServiceRecord = {
  id?: string | null;
  type?: string | null;
  name?: string | null;
  description?: string | null;
  url?: string | null;
  image_asset_id?: string | null;
};

type BrandFactRecord = {
  fact_type?: string | null;
  key?: string | null;
  value_text?: string | null;
  value_json?: unknown;
  confidence?: number | null;
  approval_status?: string | null;
  origin?: string | null;
};

type ResearchRunRecord = { result_summary?: unknown };

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function clean(value: unknown, max = 500) {
  return typeof value === "string"
    ? value.replace(/\s+/g, " ").trim().slice(0, max)
    : "";
}

function confidence(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(1, value))
    : fallback;
}

function urls(value: unknown) {
  return Array.isArray(value)
    ? [...new Set(value.map((item) => clean(item, 500)).filter(Boolean))].slice(
        0,
        8,
      )
    : [];
}

function stableId(prefix: string, value: string) {
  return `${prefix}:${value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 72)}`;
}

function pillarFor(type: string) {
  if (type === "FAQ" || type === "OBJECTION") return "Helpful answer";
  if (type === "PROCESS" || type === "HOW_TO") return "How it works";
  if (type === "FEATURE" || type === "BENEFIT") return "Useful expertise";
  if (type === "USE_CASE") return "Customer use case";
  if (type === "FOUNDER_STORY" || type === "BRAND_BELIEF") return "Brand story";
  if (type === "SERVICE") return "Service spotlight";
  if (type === "PRODUCT") return "Product spotlight";
  return "Business spotlight";
}

function objectiveFor(type: string, topic: string) {
  if (type === "FAQ" || type === "OBJECTION")
    return `Answer a real customer question about ${topic}`;
  if (type === "PROCESS" || type === "HOW_TO")
    return `Explain how ${topic} works`;
  if (type === "FEATURE" || type === "BENEFIT")
    return `Share a useful, verified detail about ${topic}`;
  if (type === "FOUNDER_STORY" || type === "BRAND_BELIEF")
    return `Tell the verified story behind ${topic}`;
  return `Spotlight ${topic} using verified business information`;
}

const opportunityTypes = new Set<WebsiteContentOpportunity["opportunityType"]>([
  "PRODUCT",
  "SERVICE",
  "FEATURE",
  "BENEFIT",
  "FAQ",
  "OBJECTION",
  "USE_CASE",
  "PROCESS",
]);

/** Parse only source-linked, non-claim opportunities from completed research. */
export function researchOpportunitiesFromSummaries(
  runs: ResearchRunRecord[],
): WebsiteContentOpportunity[] {
  const found: WebsiteContentOpportunity[] = [];
  for (const run of runs) {
    const summary = record(run.result_summary);
    const structured = record(summary?.structuredExtraction);
    const raw = Array.isArray(structured?.contentOpportunities)
      ? structured.contentOpportunities
      : [];
    for (const value of raw) {
      const row = record(value);
      if (!row) continue;
      const opportunityType = clean(row.opportunityType, 40).toUpperCase() as
        | WebsiteContentOpportunity["opportunityType"]
        | "";
      const title = clean(row.title, 180);
      const summaryText = clean(row.summary, 700);
      const sourceUrls = urls(row.sourceUrls);
      if (
        !opportunityTypes.has(
          opportunityType as WebsiteContentOpportunity["opportunityType"],
        ) ||
        !title ||
        summaryText.length < 8 ||
        sourceUrls.length === 0
      )
        continue;
      const recommendedFormats = Array.isArray(row.recommendedFormats)
        ? row.recommendedFormats
            .map((item) => clean(item, 20).toUpperCase())
            .filter(
              (item): item is "STATIC" | "CAROUSEL" =>
                item === "STATIC" || item === "CAROUSEL",
            )
        : [];
      found.push({
        title,
        summary: summaryText,
        opportunityType:
          opportunityType as WebsiteContentOpportunity["opportunityType"],
        sourceUrls,
        recommendedFormats: recommendedFormats.length
          ? recommendedFormats
          : ["STATIC"],
        relevanceScore: confidence(row.relevanceScore, 0.5),
        evidenceConfidence: confidence(
          row.evidenceConfidence,
          confidence(row.relevanceScore, 0.5),
        ),
      });
    }
  }
  return found;
}

/**
 * Build a launch-safe topic pool. Unsupported testimonials, offers, prices,
 * statistics and proof claims never enter this planner from inferred data.
 */
export function buildAutopilotEvidenceOpportunities(input: {
  brand: {
    name: string;
    shortDescription?: string | null;
    defaultCallToAction?: string | null;
  };
  productsServices?: ProductServiceRecord[];
  facts?: BrandFactRecord[];
  researchRuns?: ResearchRunRecord[];
}): AutopilotEvidenceOpportunity[] {
  const cta = clean(input.brand.defaultCallToAction, 40) || "Learn more";
  const candidates: AutopilotEvidenceOpportunity[] = [];

  for (const opportunity of researchOpportunitiesFromSummaries(
    input.researchRuns ?? [],
  )) {
    if (opportunity.evidenceConfidence < 0.45) continue;
    candidates.push({
      id: stableId(
        "research",
        `${opportunity.opportunityType}-${opportunity.title}`,
      ),
      topic: opportunity.title,
      subject: opportunity.title,
      objective: objectiveFor(opportunity.opportunityType, opportunity.title),
      contentPillar: pillarFor(opportunity.opportunityType),
      headline: opportunity.title.slice(0, 90),
      captionSeed: opportunity.summary,
      callToAction: cta,
      sourceUrls: opportunity.sourceUrls,
      source: "RESEARCH_OPPORTUNITY",
      evidenceType: opportunity.opportunityType,
      confidence: opportunity.evidenceConfidence,
      recommendedFormats: opportunity.recommendedFormats,
      preferredAssetIds: [],
    });
  }

  for (const fact of input.facts ?? []) {
    const json = record(fact.value_json) ?? {};
    const type = clean(fact.fact_type, 60).toUpperCase();
    const confirmed = fact.approval_status === "CONFIRMED";
    const safeForContent = json.safeForContent === true || confirmed;
    const claimLike = /TESTIMONIAL|STATISTIC|CLAIM|PROOF|OFFER|PRICE/.test(
      type,
    );
    const sourceUrl = clean(json.sourceUrl, 500);
    const content = clean(json.content, 700) || clean(fact.value_text, 700);
    const topic = clean(json.topic, 180) || clean(fact.key, 180) || type;
    if (
      !content ||
      !topic ||
      !safeForContent ||
      (claimLike && !confirmed) ||
      (!confirmed && !sourceUrl)
    )
      continue;
    candidates.push({
      id: stableId("fact", `${type}-${topic}`),
      topic,
      subject: topic,
      objective: objectiveFor(type, topic),
      contentPillar: pillarFor(type),
      headline: topic.slice(0, 90),
      captionSeed: content,
      callToAction: cta,
      sourceUrls: sourceUrl ? [sourceUrl] : [],
      source: confirmed ? "CONFIRMED_FACT" : "SAFE_WEBSITE_FACT",
      evidenceType: type,
      confidence: confidence(fact.confidence, confirmed ? 0.9 : 0.55),
      recommendedFormats:
        type === "FAQ" || type === "HOW_TO" || type === "PROCESS"
          ? ["CAROUSEL", "STATIC"]
          : ["STATIC"],
      preferredAssetIds: [],
    });
  }

  for (const offering of input.productsServices ?? []) {
    const name = clean(offering.name, 180);
    if (!name) continue;
    const description = clean(offering.description, 700);
    const type =
      clean(offering.type, 20).toUpperCase() === "SERVICE"
        ? "SERVICE"
        : "PRODUCT";
    candidates.push({
      id: offering.id ? `offering:${offering.id}` : stableId("offering", name),
      topic: name,
      subject: name,
      objective: objectiveFor(type, name),
      contentPillar: pillarFor(type),
      headline: name.slice(0, 90),
      captionSeed:
        description ||
        `${name} is one of ${input.brand.name}'s current offerings.`,
      callToAction: cta,
      sourceUrls: clean(offering.url, 500) ? [clean(offering.url, 500)] : [],
      source: "PRODUCT_SERVICE",
      evidenceType: type,
      confidence: description ? 0.82 : 0.72,
      recommendedFormats: ["STATIC"],
      preferredAssetIds: offering.image_asset_id
        ? [offering.image_asset_id]
        : [],
    });
  }

  const description = clean(input.brand.shortDescription, 700);
  if (description) {
    candidates.push({
      id: "brand-profile:business-story",
      topic: input.brand.name,
      subject: input.brand.name,
      objective: `Introduce ${input.brand.name} using its approved business description`,
      contentPillar: "Brand story",
      headline: input.brand.name.slice(0, 90),
      captionSeed: description,
      callToAction: cta,
      sourceUrls: [],
      source: "BRAND_PROFILE",
      evidenceType: "BRAND_DESCRIPTION",
      confidence: 0.7,
      recommendedFormats: ["STATIC"],
      preferredAssetIds: [],
    });
  }

  const sourceRank: Record<AutopilotEvidenceSource, number> = {
    CONFIRMED_FACT: 5,
    RESEARCH_OPPORTUNITY: 4,
    PRODUCT_SERVICE: 3,
    SAFE_WEBSITE_FACT: 2,
    BRAND_PROFILE: 1,
  };
  const seen = new Set<string>();
  return candidates
    .sort(
      (left, right) =>
        sourceRank[right.source] - sourceRank[left.source] ||
        right.confidence - left.confidence,
    )
    .filter((candidate) => {
      const key = `${candidate.evidenceType}:${candidate.topic}`.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

export function selectAutopilotEvidenceOpportunity(input: {
  opportunities: AutopilotEvidenceOpportunity[];
  index: number;
  preferredPillar?: string | null;
  recentTopics?: string[];
}) {
  if (!input.opportunities.length) return null;
  const preferred = clean(input.preferredPillar, 180).toLowerCase();
  const recent = new Set(
    (input.recentTopics ?? []).map((topic) => clean(topic, 180).toLowerCase()),
  );
  const ranked = input.opportunities
    .map((opportunity, position) => {
      const haystack =
        `${opportunity.contentPillar} ${opportunity.topic} ${opportunity.objective}`.toLowerCase();
      const pillarMatch = preferred
        ? preferred
            .split(/[^a-z0-9]+/)
            .filter((part) => part.length > 3)
            .some((part) => haystack.includes(part))
        : false;
      return {
        opportunity,
        score:
          opportunity.confidence +
          (pillarMatch ? 0.25 : 0) -
          (recent.has(opportunity.topic.toLowerCase()) ? 0.8 : 0) -
          position * 0.002,
      };
    })
    .sort((left, right) => right.score - left.score);
  const unseen = ranked.filter(
    ({ opportunity }) => !recent.has(opportunity.topic.toLowerCase()),
  );
  if (unseen.length) return unseen[0]!.opportunity;
  return (
    ranked[input.index % ranked.length]?.opportunity ?? ranked[0]!.opportunity
  );
}
