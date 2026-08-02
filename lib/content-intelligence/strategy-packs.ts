import type { CreativeFormat } from "@/lib/creatives/strategy/types";
import type { BusinessModel } from "./types";

export type BusinessStrategyPack = {
  id: string;
  label: string;
  contentPillars: string[];
  formatPriorities: CreativeFormat[];
  guidance: string;
};

const genericPack: BusinessStrategyPack = {
  id: "generic-evidence-first-v1",
  label: "Evidence-first content",
  contentPillars: ["education", "proof", "brand story", "conversion"],
  formatPriorities: ["asset_led", "process", "checklist", "typography"],
  guidance:
    "Use real approved brand evidence where available. Make one useful point per post and keep claims verifiable.",
};

const packs: Partial<Record<BusinessModel, BusinessStrategyPack>> = {
  saas: {
    id: "saas-product-evidence-v1",
    label: "SaaS product evidence",
    contentPillars: [
      "problem insight",
      "feature education",
      "product workflow",
      "customer proof",
    ],
    formatPriorities: [
      "product_screenshot",
      "screenshot_walkthrough",
      "comparison",
      "process",
    ],
    guidance:
      "Prioritise real interface screenshots for feature and workflow claims. Do not use AI to portray a product interface or outcome.",
  },
  ecommerce: {
    id: "ecommerce-product-story-v1",
    label: "E-commerce product story",
    contentPillars: [
      "product value",
      "use case",
      "social proof",
      "offer or launch",
    ],
    formatPriorities: [
      "asset_led",
      "carousel_story",
      "before_after",
      "quote_proof",
    ],
    guidance:
      "Show the real product, its use, or customer proof. Use offer details only when a confirmed source supplies them.",
  },
  local_service: {
    id: "local-service-trust-v1",
    label: "Local service trust",
    contentPillars: [
      "local expertise",
      "service process",
      "customer reassurance",
      "availability or event",
    ],
    formatPriorities: ["asset_led", "process", "quote_proof", "before_after"],
    guidance:
      "Lead with local expertise, the real service process, and customer reassurance. Do not invent availability, locations, or results.",
  },
  professional_service: {
    id: "professional-expertise-v1",
    label: "Professional expertise",
    contentPillars: ["expert insight", "process clarity", "proof", "trust"],
    formatPriorities: ["process", "comparison", "quote_proof", "asset_led"],
    guidance:
      "Make expertise practical and clear. Keep regulated, financial, legal, or outcome claims tied to a confirmed source.",
  },
  hospitality: {
    id: "hospitality-experience-v1",
    label: "Hospitality experience",
    contentPillars: [
      "experience",
      "menu or offering",
      "local moment",
      "booking",
    ],
    formatPriorities: [
      "asset_led",
      "carousel_story",
      "quote_proof",
      "typography",
    ],
    guidance:
      "Use real venue, menu, and atmosphere imagery. Treat date, availability, and booking claims as factual evidence.",
  },
  health_wellness: {
    id: "health-wellness-trust-v1",
    label: "Health and wellness trust",
    contentPillars: [
      "practical education",
      "safe routines",
      "expert trust",
      "service journey",
    ],
    formatPriorities: ["process", "asset_led", "comparison", "quote_proof"],
    guidance:
      "Use real practitioner, service, or product evidence. Keep wellbeing outcomes and regulated claims conservative and sourced.",
  },
  agency: {
    id: "agency-expertise-proof-v1",
    label: "Agency expertise and proof",
    contentPillars: ["expert perspective", "method", "client proof", "offer"],
    formatPriorities: ["process", "comparison", "quote_proof", "asset_led"],
    guidance:
      "Show the thinking and process behind the work. Only use client outcomes, logos, and testimonials that are approved evidence.",
  },
  creator: {
    id: "creator-community-v1",
    label: "Creator and community",
    contentPillars: [
      "point of view",
      "behind the scenes",
      "community",
      "launch",
    ],
    formatPriorities: [
      "asset_led",
      "carousel_story",
      "typography",
      "quote_proof",
    ],
    guidance:
      "Make the creator's perspective and community tangible. Use real media or an intentional text treatment, never invented social proof.",
  },
  retail: {
    id: "retail-discovery-v1",
    label: "Retail discovery",
    contentPillars: [
      "product discovery",
      "seasonal edit",
      "in-store moment",
      "offer",
    ],
    formatPriorities: [
      "asset_led",
      "carousel_story",
      "before_after",
      "quote_proof",
    ],
    guidance:
      "Use real product and store imagery. Ground availability, price, and promotion claims in confirmed source material.",
  },
  marketplace: {
    id: "marketplace-connection-v1",
    label: "Marketplace connection",
    contentPillars: [
      "how it works",
      "supply or demand value",
      "trust",
      "feature",
    ],
    formatPriorities: [
      "product_screenshot",
      "process",
      "comparison",
      "asset_led",
    ],
    guidance:
      "Explain both sides of the marketplace with approved evidence. Product flows must use real interfaces or be described without fabricated screens.",
  },
  subscription: {
    id: "subscription-retention-v1",
    label: "Subscription value",
    contentPillars: [
      "ongoing value",
      "member benefit",
      "how it works",
      "offer",
    ],
    formatPriorities: [
      "asset_led",
      "product_screenshot",
      "comparison",
      "carousel_story",
    ],
    guidance:
      "Make recurring value clear using real product, service, or member evidence. Confirm all plan and price details before publishing.",
  },
  other: {
    id: "other-evidence-first-v1",
    label: "Evidence-first content",
    contentPillars: ["education", "proof", "brand story", "conversion"],
    formatPriorities: ["asset_led", "process", "checklist", "typography"],
    guidance:
      "Use real approved brand evidence where available. Make one useful point per post and keep claims verifiable.",
  },
};

export function resolveBusinessStrategyPack(
  businessModel?: BusinessModel | null,
): BusinessStrategyPack {
  return (businessModel && packs[businessModel]) ?? genericPack;
}
