import type { Brand } from "@/lib/domain/types";
import type { ContextLocation, SportsInterest } from "@/lib/context-hub/types";

export const businessTypes = [
  "SPORTS_BAR",
  "RESTAURANT",
  "CAFE",
  "GYM",
  "SALON",
  "DENTIST",
  "HOTEL",
  "RETAIL",
  "OTHER",
] as const;
export type BusinessType = (typeof businessTypes)[number];

export const goalTypes = [
  "INCREASE_BOOKINGS",
  "INCREASE_WALK_INS",
  "SELL_PRODUCTS",
  "INCREASE_FOLLOWERS",
  "PROMOTE_EVENTS",
  "WEBSITE_TRAFFIC",
  "LEAD_GENERATION",
] as const;
export type GoalType = (typeof goalTypes)[number];

export const daysOfWeek = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
] as const;
export type DayOfWeek = (typeof daysOfWeek)[number];

export type BusinessProfile = {
  businessType: BusinessType | null;
  industryTags: string[];
  name: string;
  industry: string | null;
  shortDescription: string | null;
  detailedDescription: string | null;
  websiteUrl: string | null;
};

export type BusinessGoal = {
  id?: string;
  goalType: GoalType;
  priority: number;
};

export type ContextPreference = {
  id?: string;
  category: string;
  enabled: boolean;
  priority: number;
};

export type SeasonalProduct = {
  id?: string;
  productName: string;
  startMonth: number;
  endMonth: number;
  description: string | null;
  active: boolean;
};

export type OperatingHoursEntry = {
  id?: string;
  dayOfWeek: DayOfWeek;
  opensAt: string | null;
  closesAt: string | null;
  closed: boolean;
  servicePeriods: Array<
    "BREAKFAST" | "LUNCH" | "DINNER" | "LATE_NIGHT" | "HAPPY_HOUR"
  >;
};

export type LocalBusinessEvent = {
  id?: string;
  name: string;
  description: string | null;
  startsAt: string;
  endsAt: string | null;
  productOrServiceId: string | null;
  campaignId: string | null;
  active: boolean;
};

export interface BrandKnowledge {
  businessProfile: BusinessProfile;
  voice: {
    summary: string | null;
    guidelines: string | null;
    requiredPhrases: string[];
    prohibitedWords: string[];
  };
  audience: { description: string | null };
  goals: BusinessGoal[];
  contextPreferences: ContextPreference[];
  primaryLocation: ContextLocation | null;
  sportsInterests: SportsInterest[];
  seasonalProducts: SeasonalProduct[];
  operatingHours: OperatingHoursEntry[];
  localEvents: LocalBusinessEvent[];
  currentUpdates?: Array<{
    text: string;
    urgency: "NORMAL" | "TIME_SENSITIVE";
    effectiveDate: string | null;
  }>;
  assets: {
    logoAssetId: string | null;
    primaryColour: string;
    secondaryColour: string;
    accentColour: string;
    visualStyle: string | null;
  };
  products: Array<Record<string, unknown>>;
  services: Array<Record<string, unknown>>;
}

export type BrandWithKnowledge = {
  brand: Brand;
  knowledge: BrandKnowledge;
};
