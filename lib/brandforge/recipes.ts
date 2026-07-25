import { z, type ZodType } from "zod";
import type { CreativeType } from "./domain";

export type CreativeRecipe = {
  key: string;
  name: string;
  description: string;
  objectives: string[];
  contentPillars: string[];
  allowedCreativeTypes: CreativeType[];
  requiredInputs: string[];
  optionalInputs: string[];
  promptInstructions: string[];
  exclusions: string[];
  copySchema: ZodType;
  templateKeys: string[];
  qaRules: string[];
};

const basicCopy = z.object({
  headline: z.string().min(1).max(120),
  supportingCopy: z.string().max(500),
  callToAction: z.string().max(120),
});

const entries: Array<[string, string, CreativeType[], string[]]> = [
  [
    "bold_announcement",
    "Bold Announcement",
    ["image_post", "story", "animated_story"],
    ["announcement"],
  ],
  [
    "product_spotlight",
    "Product Spotlight",
    ["image_post", "story", "carousel", "short_reel"],
    ["product"],
  ],
  [
    "service_spotlight",
    "Service Spotlight",
    ["image_post", "story", "carousel", "short_reel"],
    ["service"],
  ],
  [
    "limited_time_offer",
    "Limited-Time Offer",
    ["image_post", "story", "carousel", "short_reel"],
    ["offer", "verified deadline"],
  ],
  ["educational_tip", "Educational Tip", ["image_post", "story"], ["topic"]],
  [
    "three_quick_tips",
    "Three Quick Tips",
    ["carousel", "short_reel"],
    ["topic", "three tips"],
  ],
  [
    "customer_testimonial",
    "Customer Testimonial",
    ["image_post", "story", "carousel"],
    ["approved testimonial"],
  ],
  [
    "before_and_after",
    "Before and After",
    ["carousel", "short_reel"],
    ["before asset", "after asset"],
  ],
  [
    "problem_solution",
    "Problem and Solution",
    ["image_post", "carousel", "short_reel"],
    ["problem", "solution"],
  ],
  [
    "feature_breakdown",
    "Feature Breakdown",
    ["carousel", "short_reel"],
    ["product or service", "approved features"],
  ],
  [
    "benefit_led_promotion",
    "Benefit-Led Promotion",
    ["image_post", "story", "carousel"],
    ["approved benefit"],
  ],
  [
    "behind_the_scenes",
    "Behind the Scenes",
    ["story", "carousel", "short_reel"],
    ["real brand asset"],
  ],
  [
    "meet_the_team",
    "Meet the Team",
    ["image_post", "carousel", "short_reel"],
    ["team member asset"],
  ],
  [
    "brand_story",
    "Brand Story",
    ["carousel", "short_reel"],
    ["confirmed brand story"],
  ],
  [
    "faq",
    "Frequently Asked Question",
    ["image_post", "story", "carousel"],
    ["question", "approved answer"],
  ],
  [
    "social_proof",
    "Social Proof",
    ["image_post", "story", "carousel"],
    ["approved proof point"],
  ],
  [
    "event_announcement",
    "Event Announcement",
    ["image_post", "story", "carousel"],
    ["confirmed event details"],
  ],
  [
    "seasonal_promotion",
    "Seasonal Promotion",
    ["image_post", "story", "carousel"],
    ["seasonal context"],
  ],
  ["comparison", "Comparison", ["carousel"], ["comparison criteria"]],
  ["listicle_carousel", "Listicle Carousel", ["carousel"], ["list items"]],
  [
    "how_it_works_carousel",
    "How It Works Carousel",
    ["carousel"],
    ["approved process steps"],
  ],
  [
    "website_feature_reel",
    "Website Feature Reel",
    ["short_reel"],
    ["website screenshots"],
  ],
  [
    "animated_offer_reel",
    "Animated Offer Reel",
    ["short_reel"],
    ["confirmed offer"],
  ],
  [
    "testimonial_reel",
    "Testimonial Reel",
    ["short_reel"],
    ["approved testimonial"],
  ],
  ["product_reel", "Product Reel", ["short_reel"], ["product assets"]],
  ["service_reel", "Service Reel", ["short_reel"], ["service assets"]],
  [
    "carousel_to_reel",
    "Carousel-to-Reel",
    ["short_reel"],
    ["approved carousel"],
  ],
];

export const creativeRecipes: CreativeRecipe[] = entries.map(
  ([key, name, allowedCreativeTypes, requiredInputs]) => ({
    key,
    name,
    description: `A guided ${name.toLowerCase()} concept with platform-safe copy and deterministic branding.`,
    objectives: ["awareness", "engagement", "leads", "sales", "education"],
    contentPillars: ["product", "service", "education", "proof", "brand"],
    allowedCreativeTypes,
    requiredInputs,
    optionalInputs: ["brand assets", "supporting proof", "campaign context"],
    promptInstructions: [
      "Lead with one clear idea.",
      "Use only approved claims and supplied commercial details.",
      "Leave essential final text to the deterministic renderer.",
    ],
    exclusions: [
      "invented claims",
      "generated logos",
      "unverified prices",
      "irrelevant objects",
    ],
    copySchema: basicCopy,
    templateKeys: allowedCreativeTypes.map((type) => `${type}_${key}`),
    qaRules: [
      "headline clarity",
      "brand alignment",
      "claim traceability",
      "safe margins",
    ],
  }),
);

const recipeMap = new Map(
  creativeRecipes.map((recipe) => [recipe.key, recipe]),
);

export function getCreativeRecipe(key: string) {
  const recipe = recipeMap.get(key);
  if (!recipe) throw new Error(`Unknown creative recipe: ${key}`);
  return recipe;
}

export function selectCreativeRecipe(input: {
  creativeType: CreativeType;
  objective?: string;
  hasProduct?: boolean;
  hasService?: boolean;
}) {
  const preferred = input.hasProduct
    ? "product_spotlight"
    : input.hasService
      ? "service_spotlight"
      : input.creativeType === "carousel"
        ? "listicle_carousel"
        : input.creativeType === "short_reel"
          ? "three_quick_tips"
          : "bold_announcement";
  const recipe = getCreativeRecipe(preferred);
  if (recipe.allowedCreativeTypes.includes(input.creativeType)) return recipe;
  return (
    creativeRecipes.find((candidate) =>
      candidate.allowedCreativeTypes.includes(input.creativeType),
    ) ?? getCreativeRecipe("bold_announcement")
  );
}
