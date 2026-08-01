import type { ContextSignal } from "@/lib/context-hub/types";
import type {
  CandidateOpportunity,
  OpportunityCandidateProvider,
  OpportunityCategory,
  OpportunityProviderInput,
} from "../types";
import {
  categoryMatches,
  currentSeasonalProducts,
  offeringMatches,
  topicalKeys,
} from "./provider-utils";

function candidateFromSignal(
  input: OpportunityProviderInput,
  signal: ContextSignal,
  category: OpportunityCategory,
): CandidateOpportunity {
  const keys = topicalKeys(signal.title, signal.facts);
  const offerings = offeringMatches(
    input.knowledge,
    `${signal.title} ${JSON.stringify(signal.facts)}`,
    keys,
  );
  const seasonal = currentSeasonalProducts(
    input.knowledge,
    new Date(signal.startsAt),
  );
  const matches = categoryMatches(input, category, signal.category);
  const localProductOrService =
    signal.type === "LOCAL_EVENT"
      ? [...input.knowledge.products, ...input.knowledge.services].find(
          (item) => String(item.id ?? "") === String(signal.facts.productServiceId ?? ""),
        )
      : null;
  const localCampaign =
    signal.type === "LOCAL_EVENT"
      ? input.campaigns.find(
          (campaign) => campaign.id === signal.facts.campaignId,
        )
      : null;
  matches.websiteOffering = Boolean(
    offerings.products.length || offerings.services.length,
  );
  matches.seasonalProduct = seasonal.some((product) =>
    keys.some((key) => product.productName.toLowerCase().includes(key)),
  );
  const products = [
    ...new Set([
      ...offerings.products,
      ...seasonal
        .filter(() => matches.seasonalProduct)
        .map((product) => product.productName),
      ...(localProductOrService ? [String(localProductOrService.name)] : []),
    ]),
  ];
  const supports = [
    ...offerings.products.map((label) => ({ type: "PRODUCT" as const, label })),
    ...offerings.services.map((label) => ({ type: "SERVICE" as const, label })),
    ...seasonal
      .filter(() => matches.seasonalProduct)
      .map((product) => ({
        type: "SEASONAL_PRODUCT" as const,
        id: product.id,
        label: product.productName,
      })),
    ...(localProductOrService
      ? [{
          type: localProductOrService.type === "SERVICE" ? ("SERVICE" as const) : ("PRODUCT" as const),
          id: String(localProductOrService.id),
          label: String(localProductOrService.name),
        }]
      : []),
    ...(localCampaign
      ? [{ type: "CAMPAIGN" as const, id: localCampaign.id, label: localCampaign.name }]
      : []),
    ...(signal.type === "LOCAL_EVENT"
      ? [{ type: "LOCAL_EVENT" as const, id: String(signal.facts.localEventId), label: signal.title }]
      : []),
  ];
  return {
    candidateKey: signal.id,
    brandId: input.brandId,
    sourceId: signal.id,
    source: signal.source,
    title: signal.title,
    summary:
      category === "SPORTS"
        ? "Use this fixture as a timely reason to reach customers before kickoff."
        : category === "WEATHER"
          ? "Turn the forecast into a timely, useful message for local customers."
          : `Connect ${signal.title} to a relevant product, service, or business goal.`,
    category,
    confidence: signal.freshness.stale ? 0.65 : 0.9,
    startsAt: new Date(signal.startsAt),
    expiresAt: opportunityExpiry(signal),
    mergeKeys: keys,
    subjects: keys,
    recommendedFormats:
      category === "SPORTS"
        ? ["INSTAGRAM_POST", "STORY", "REEL"]
        : ["INSTAGRAM_POST", "STORY", "FACEBOOK"],
    context: {
      title: signal.title,
      type: signal.type,
      category: signal.category,
      startsAt: signal.startsAt,
      timezone: signal.timezone,
      facts: signal.facts,
      matchReasons: signal.matchReasons,
      freshness: signal.freshness,
    },
    audience: input.knowledge.audience.description,
    products,
    services: [
      ...offerings.services,
      ...(localProductOrService?.type === "SERVICE" ? [String(localProductOrService.name)] : []),
    ],
    supports,
    matches,
    reasons: signal.matchReasons.map((label) => ({
      code: `SOURCE_${signal.type}`,
      label,
      points: 0,
      source: signal.source,
      evidence: { signalId: signal.id },
    })),
  };
}

function opportunityExpiry(signal: ContextSignal) {
  const startsAt = new Date(signal.startsAt);
  if (signal.type === "SPORTS") return startsAt;
  if (signal.type === "WEATHER")
    return new Date(startsAt.getTime() + 24 * 60 * 60 * 1000);
  if (signal.endsAt) return new Date(signal.endsAt);
  if (["HOLIDAY", "WEEKEND", "MARKETING_MOMENT"].includes(signal.type))
    return new Date(startsAt.getTime() + 24 * 60 * 60 * 1000);
  return new Date(signal.expiresAt);
}

abstract class SignalProvider implements OpportunityCandidateProvider {
  abstract id: string;
  abstract matches(signal: ContextSignal): boolean;
  abstract category(signal: ContextSignal): OpportunityCategory;

  async collect(input: OpportunityProviderInput) {
    return input.signals
      .filter((signal) => this.matches(signal))
      .map((signal) =>
        candidateFromSignal(input, signal, this.category(signal)),
      );
  }
}

export class WeatherOpportunityProvider extends SignalProvider {
  id = "weather";
  matches(signal: ContextSignal) {
    return signal.type === "WEATHER";
  }
  category() {
    return "WEATHER" as const;
  }
}

export class SportsOpportunityProvider extends SignalProvider {
  id = "sports";
  matches(signal: ContextSignal) {
    return signal.type === "SPORTS";
  }
  category() {
    return "SPORTS" as const;
  }
}

export class HolidayOpportunityProvider extends SignalProvider {
  id = "holiday";
  matches(signal: ContextSignal) {
    return signal.type === "HOLIDAY" || signal.type === "MARKETING_MOMENT";
  }
  category(signal: ContextSignal) {
    return signal.type === "HOLIDAY"
      ? ("HOLIDAY" as const)
      : ("EVENT" as const);
  }
}

export class SeasonOpportunityProvider extends SignalProvider {
  id = "season";
  matches(signal: ContextSignal) {
    return signal.type === "SEASON" || signal.type === "WEEKEND";
  }
  category(signal: ContextSignal) {
    return signal.type === "SEASON"
      ? ("SEASONAL" as const)
      : ("LOCAL" as const);
  }
}

export class LocalEventOpportunityProvider extends SignalProvider {
  id = "local-event";
  matches(signal: ContextSignal) {
    return signal.type === "LOCAL_EVENT";
  }
  category() {
    return "LOCAL" as const;
  }
}
