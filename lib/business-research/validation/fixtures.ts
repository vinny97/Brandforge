/**
 * Representative businesses for Phase 1 onboarding intelligence validation.
 * Ground truth is for human + automated scoring — not used during extraction.
 *
 * Categories (15 businesses):
 * 2 SaaS, 2 ecommerce, 2 local, 1 salon, 1 restaurant, 1 professional,
 * 1 agency, 1 hospitality-adjacent, 1 marketplace-ish, 1 messy/weak site,
 * plus extras for coverage.
 */

export type ValidationCategory =
  | "saas"
  | "ecommerce"
  | "local_service"
  | "salon_wellness"
  | "restaurant_hospitality"
  | "professional_service"
  | "agency"
  | "messy_site";

export type GroundTruthProfile = {
  /** What the business actually sells / does (one clear sentence). */
  sells: string;
  /** Concrete offerings a customer can buy/book. */
  mainOfferings: string[];
  /** Expected business model family. */
  businessModel: string;
  /** Expected location/market if known (null if pure online/global). */
  locationMarket: string | null;
  /** Audience should be specific if present — not "everyone". */
  audienceHints: string[];
  /** Terms that must NOT appear as offerings. */
  forbiddenOfferings?: string[];
};

export type ValidationFixture = {
  id: string;
  businessName: string;
  website: string;
  category: ValidationCategory;
  notes?: string;
  groundTruth: GroundTruthProfile;
};

/**
 * 15 fixtures spanning the requested mix.
 * Public marketing sites suitable for Firecrawl validation (not paywalled).
 */
export const VALIDATION_FIXTURES: ValidationFixture[] = [
  // —— SaaS (2) ——
  {
    id: "saas-linear",
    businessName: "Linear",
    website: "https://linear.app",
    category: "saas",
    groundTruth: {
      sells: "Issue tracking and project management software for product teams",
      mainOfferings: ["Issue tracking", "Project management", "Roadmaps"],
      businessModel: "saas",
      locationMarket: null,
      audienceHints: ["product teams", "engineering", "startups"],
      forbiddenOfferings: ["Login", "Privacy", "Blog"],
    },
  },
  {
    id: "saas-calendly",
    businessName: "Calendly",
    website: "https://calendly.com",
    category: "saas",
    groundTruth: {
      sells: "Scheduling automation software for meetings and appointments",
      mainOfferings: ["Online scheduling", "Meeting booking", "Calendar integrations"],
      businessModel: "saas",
      locationMarket: null,
      audienceHints: ["sales", "teams", "professionals"],
      forbiddenOfferings: ["Sign up", "Privacy Policy"],
    },
  },
  // —— Ecommerce (2) ——
  {
    id: "ecom-allbirds",
    businessName: "Allbirds",
    website: "https://www.allbirds.com",
    category: "ecommerce",
    groundTruth: {
      sells: "Sustainable footwear and apparel sold online",
      mainOfferings: ["Shoes", "Sneakers", "Apparel"],
      businessModel: "ecommerce",
      locationMarket: null,
      audienceHints: ["shoppers", "sustainable", "footwear"],
      forbiddenOfferings: ["Cart", "Account"],
    },
  },
  {
    id: "ecom-gymshark",
    businessName: "Gymshark",
    website: "https://www.gymshark.com",
    category: "ecommerce",
    groundTruth: {
      sells: "Fitness apparel and activewear sold online",
      mainOfferings: ["Leggings", "T-shirts", "Hoodies", "Sportswear"],
      businessModel: "ecommerce",
      locationMarket: null,
      audienceHints: ["fitness", "gym", "athletes"],
      forbiddenOfferings: ["Wishlist", "Login"],
    },
  },
  // —— Local services (2) ——
  {
    id: "local-checkatrade-example",
    businessName: "British Gas Services",
    website: "https://www.britishgas.co.uk",
    category: "local_service",
    notes: "Large local/home services brand — offerings should be home energy/services not nav chrome",
    groundTruth: {
      sells: "Energy supply and home services (boiler, heating, care plans)",
      mainOfferings: ["Energy", "Boiler cover", "Home services"],
      businessModel: "local_service",
      locationMarket: "United Kingdom",
      audienceHints: ["homeowners", "UK households"],
      forbiddenOfferings: ["My Account", "Help"],
    },
  },
  {
    id: "local-taskrabbit",
    businessName: "Taskrabbit",
    website: "https://www.taskrabbit.com",
    category: "local_service",
    groundTruth: {
      sells: "On-demand help for home tasks via local Taskers",
      mainOfferings: ["Furniture assembly", "Moving help", "Home repairs"],
      businessModel: "local_service",
      locationMarket: null,
      audienceHints: ["homeowners", "busy people"],
      forbiddenOfferings: ["Become a Tasker"],
    },
  },
  // —— Salon / wellness (1) ——
  {
    id: "salon-treatwell",
    businessName: "Treatwell",
    website: "https://www.treatwell.co.uk",
    category: "salon_wellness",
    notes: "Marketplace for beauty bookings — should not invent a single salon menu",
    groundTruth: {
      sells: "Online booking marketplace for beauty and wellness appointments",
      mainOfferings: ["Beauty bookings", "Salon appointments", "Wellness treatments"],
      businessModel: "marketplace",
      locationMarket: "United Kingdom",
      audienceHints: ["beauty", "salon clients"],
      forbiddenOfferings: ["Login", "Partner login"],
    },
  },
  // —— Restaurant / hospitality (1) ——
  {
    id: "resto-dishoom",
    businessName: "Dishoom",
    website: "https://www.dishoom.com",
    category: "restaurant_hospitality",
    groundTruth: {
      sells: "Indian restaurant and café with Bombay-inspired food and drink",
      mainOfferings: ["Restaurant dining", "Breakfast", "Indian food"],
      businessModel: "hospitality",
      locationMarket: "United Kingdom",
      audienceHints: ["diners", "food lovers"],
      forbiddenOfferings: ["Gift cards only as sole offering", "Privacy"],
    },
  },
  // —— Professional services (1) ——
  {
    id: "pro-deloitte-uk",
    businessName: "Deloitte UK",
    website: "https://www.deloitte.com/uk/en.html",
    category: "professional_service",
    groundTruth: {
      sells: "Professional services including audit, consulting, tax and advisory",
      mainOfferings: ["Audit", "Consulting", "Tax", "Advisory"],
      businessModel: "professional_service",
      locationMarket: "United Kingdom",
      audienceHints: ["businesses", "enterprises"],
      forbiddenOfferings: ["Careers", "Alumni"],
    },
  },
  // —— Agency (1) ——
  {
    id: "agency-akqa",
    businessName: "AKQA",
    website: "https://www.akqa.com",
    category: "agency",
    groundTruth: {
      sells: "Digital design and marketing agency services",
      mainOfferings: ["Design", "Digital experiences", "Marketing"],
      businessModel: "agency",
      locationMarket: null,
      audienceHints: ["brands", "enterprises"],
      forbiddenOfferings: ["Careers", "Contact only"],
    },
  },
  // —— Extra SaaS-adjacent for coverage ——
  {
    id: "saas-notion",
    businessName: "Notion",
    website: "https://www.notion.com",
    category: "saas",
    groundTruth: {
      sells: "All-in-one workspace software for notes, docs and project collaboration",
      mainOfferings: ["Docs", "Wikis", "Projects", "AI workspace"],
      businessModel: "saas",
      locationMarket: null,
      audienceHints: ["teams", "productivity"],
      forbiddenOfferings: ["Download", "Log in"],
    },
  },
  // —— Extra ecommerce ——
  {
    id: "ecom-rae-morris",
    businessName: "Rae Morris",
    website: "https://www.raemorris.com",
    category: "ecommerce",
    notes: "Beauty/cosmetics ecommerce — product names should dominate over slogans",
    groundTruth: {
      sells: "Professional makeup products and beauty tools sold online",
      mainOfferings: ["Makeup", "Brushes", "Beauty products"],
      businessModel: "ecommerce",
      locationMarket: null,
      audienceHints: ["makeup artists", "beauty shoppers"],
      forbiddenOfferings: ["Cart", "Account"],
    },
  },
  // —— Extra local / trades-adjacent ——
  {
    id: "local-checkatrade",
    businessName: "Checkatrade",
    website: "https://www.checkatrade.com",
    category: "local_service",
    groundTruth: {
      sells: "Directory and vetting platform for finding local tradespeople",
      mainOfferings: ["Find a tradesperson", "Trade directory", "Vetted trades"],
      businessModel: "marketplace",
      locationMarket: "United Kingdom",
      audienceHints: ["homeowners", "local customers"],
      forbiddenOfferings: ["Join as a trade only as sole product"],
    },
  },
  // —— Extra hospitality ——
  {
    id: "hotel-premier-inn",
    businessName: "Premier Inn",
    website: "https://www.premierinn.com",
    category: "restaurant_hospitality",
    groundTruth: {
      sells: "Budget hotel rooms and stays across the UK",
      mainOfferings: ["Hotel rooms", "Overnight stays", "Business travel rooms"],
      businessModel: "hospitality",
      locationMarket: "United Kingdom",
      audienceHints: ["travellers", "business travellers"],
      forbiddenOfferings: ["Manage booking only"],
    },
  },
  // —— Messy / poorly structured (1+) ——
  {
    id: "messy-example-com",
    businessName: "Example Domain",
    website: "https://example.com",
    category: "messy_site",
    notes: "Intentionally weak content — readiness should fail or confidence stay low; no invented products",
    groundTruth: {
      sells: "Placeholder example domain with no real commercial offering",
      mainOfferings: [],
      businessModel: "other",
      locationMarket: null,
      audienceHints: [],
      forbiddenOfferings: ["Example Domain products", "Innovative solutions"],
    },
  },
];

export function fixturesByCategory() {
  const map = new Map<ValidationCategory, ValidationFixture[]>();
  for (const fixture of VALIDATION_FIXTURES) {
    const list = map.get(fixture.category) ?? [];
    list.push(fixture);
    map.set(fixture.category, list);
  }
  return map;
}

export function selectFixtures(ids?: string[]) {
  if (!ids?.length) return VALIDATION_FIXTURES;
  const set = new Set(ids);
  return VALIDATION_FIXTURES.filter((f) => set.has(f.id));
}
