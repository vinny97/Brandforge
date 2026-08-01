import type { BrandKnowledge, GoalType } from "@/lib/brand-knowledge/types";
import type {
  CandidateMatches,
  OpportunityCategory,
  OpportunityProviderInput,
} from "../types";

export function normalizeKey(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
}

export function currentSeasonalProducts(knowledge: BrandKnowledge, at: Date) {
  const month = at.getUTCMonth() + 1;
  return knowledge.seasonalProducts.filter((product) => {
    if (!product.active) return false;
    return product.startMonth <= product.endMonth
      ? month >= product.startMonth && month <= product.endMonth
      : month >= product.startMonth || month <= product.endMonth;
  });
}

const categoryGoals: Record<OpportunityCategory, GoalType[]> = {
  SPORTS: ["INCREASE_WALK_INS", "PROMOTE_EVENTS", "INCREASE_FOLLOWERS"],
  WEATHER: ["INCREASE_WALK_INS", "SELL_PRODUCTS"],
  SEASONAL: ["SELL_PRODUCTS", "INCREASE_WALK_INS"],
  HOLIDAY: ["SELL_PRODUCTS", "INCREASE_WALK_INS", "PROMOTE_EVENTS"],
  PRODUCT: ["SELL_PRODUCTS", "WEBSITE_TRAFFIC"],
  SERVICE: ["INCREASE_BOOKINGS", "LEAD_GENERATION"],
  EVENT: ["PROMOTE_EVENTS", "INCREASE_BOOKINGS", "INCREASE_WALK_INS"],
  ANNOUNCEMENT: ["INCREASE_FOLLOWERS", "WEBSITE_TRAFFIC"],
  LOCAL: ["INCREASE_WALK_INS", "INCREASE_FOLLOWERS"],
  PROMOTION: ["SELL_PRODUCTS", "INCREASE_BOOKINGS", "INCREASE_WALK_INS"],
  GENERAL: ["INCREASE_FOLLOWERS", "WEBSITE_TRAFFIC"],
};

const businessCategoryMatches: Partial<
  Record<
    NonNullable<BrandKnowledge["businessProfile"]["businessType"]>,
    OpportunityCategory[]
  >
> = {
  SPORTS_BAR: ["SPORTS", "EVENT", "PROMOTION", "LOCAL"],
  RESTAURANT: ["WEATHER", "SEASONAL", "HOLIDAY", "PRODUCT", "EVENT", "LOCAL"],
  CAFE: ["WEATHER", "SEASONAL", "HOLIDAY", "PRODUCT", "LOCAL"],
  GYM: ["SEASONAL", "SERVICE", "EVENT", "PROMOTION"],
  SALON: ["SEASONAL", "HOLIDAY", "SERVICE", "PROMOTION"],
  DENTIST: ["SERVICE", "SEASONAL", "GENERAL"],
  HOTEL: ["WEATHER", "SEASONAL", "HOLIDAY", "SERVICE", "EVENT", "LOCAL"],
  RETAIL: ["WEATHER", "SEASONAL", "HOLIDAY", "PRODUCT", "PROMOTION"],
  OTHER: ["GENERAL", "ANNOUNCEMENT", "PROMOTION"],
};

export function categoryMatches(
  input: OpportunityProviderInput,
  category: OpportunityCategory,
  contextCategory?: string,
): CandidateMatches {
  const businessType = input.knowledge.businessProfile.businessType;
  const enabledPreference = input.knowledge.contextPreferences.some(
    (preference) =>
      preference.enabled &&
      (!contextCategory || preference.category === contextCategory),
  );
  return {
    businessCategory: Boolean(
      businessType && businessCategoryMatches[businessType]?.includes(category),
    ),
    businessGoal: input.knowledge.goals.some((goal) =>
      categoryGoals[category].includes(goal.goalType),
    ),
    contextPreference: Boolean(contextCategory && enabledPreference),
  };
}

export function offeringMatches(
  knowledge: BrandKnowledge,
  text: string,
  extraKeys: string[] = [],
) {
  const haystack = normalizeKey(text);
  const offerings = [...knowledge.products, ...knowledge.services].filter(
    (item) => {
      // Website extraction remains provisional until a customer confirms it.
      // A manually entered offering is already customer-supplied business data.
      if (
        item.provenance !== "CONFIRMED" &&
        item.provenance !== "MANUAL"
      )
        return false;
      const name = String(item.name ?? "");
      const key = normalizeKey(name);
      return (
        (key.length >= 3 && haystack.includes(key)) ||
        extraKeys.some((extra) => key.includes(extra) || extra.includes(key))
      );
    },
  );
  return {
    products: offerings
      .filter((item) => item.type === "PRODUCT")
      .map((item) => String(item.name)),
    services: offerings
      .filter((item) => item.type === "SERVICE")
      .map((item) => String(item.name)),
  };
}

export function topicalKeys(title: string, facts: Record<string, unknown>) {
  const keys = new Set([normalizeKey(title)]);
  const condition = String(facts.condition ?? "").toLowerCase();
  if (/clear|sun/.test(condition) || /summer|weekend/i.test(title))
    keys.add("outdoor");
  if (/rain|snow|storm/.test(condition)) keys.add("indoor");
  for (const participant of Array.isArray(facts.participants)
    ? facts.participants
    : [])
    keys.add(normalizeKey(String(participant)));
  return [...keys].filter(Boolean);
}
