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
};

export function resolveBusinessStrategyPack(
  businessModel?: BusinessModel | null,
): BusinessStrategyPack {
  return (businessModel && packs[businessModel]) ?? genericPack;
}
