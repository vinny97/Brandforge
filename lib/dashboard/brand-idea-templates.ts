export type BusinessIdeaDraft = {
  title: string;
  hook: string;
  description: string;
  objective: string;
  suggestedFormat: string;
  recipeKey: string;
  sourceReason: string;
  freshnessScore: number;
};

export type DashboardBrandIdea = {
  id: string;
  title: string;
  hook: string;
  description: string;
  objective: string;
  format: string;
  reason: string;
  prompt: string;
};

export function buildBusinessIdeaDrafts(input: {
  brandName: string;
  industry?: string | null;
  description?: string | null;
  audience?: string | null;
  products?: string[];
  pillars?: string[];
}): BusinessIdeaDraft[] {
  const brand = input.brandName.trim();
  const industry = input.industry?.trim() || "your industry";
  const audience = input.audience?.trim() || "your ideal customers";
  const product = input.products?.find(Boolean);
  const secondProduct = input.products?.slice(1).find(Boolean);
  const pillar = input.pillars?.find(Boolean);
  const focus = product || pillar || input.description?.trim() || brand;

  return [
    {
      title: product ? `Show ${product} in action` : `Show how ${brand} helps`,
      hook: `Make the value of ${focus} obvious in the first few seconds.`,
      description: `Create a practical before-and-after or problem-to-solution post for ${audience}.`,
      objective: product ? "Sell a product" : "Promote a service",
      suggestedFormat: "INSTAGRAM_PORTRAIT",
      recipeKey: "product-focus",
      sourceReason: product
        ? `${product} is already confirmed in the Brand Brain.`
        : `Grounded in ${brand}'s confirmed business profile.`,
      freshnessScore: 96,
    },
    {
      title: `Answer a question customers ask ${brand}`,
      hook: `Turn one common hesitation from ${audience} into a clear, useful answer.`,
      description:
        "Lead with the question, give a concise expert answer, and finish with a low-pressure next step.",
      objective: "Educate customers",
      suggestedFormat: "INSTAGRAM_CAROUSEL",
      recipeKey: "educational-tip",
      sourceReason: `Useful education builds trust with ${audience}.`,
      freshnessScore: 93,
    },
    {
      title: `A behind-the-scenes moment at ${brand}`,
      hook: "Show the care, process or people customers normally do not see.",
      description:
        "Use an authentic detail from the business to make the brand feel more human and credible.",
      objective: "Build awareness",
      suggestedFormat: "INSTAGRAM_PORTRAIT",
      recipeKey: "brand-story",
      sourceReason: `Authentic process content is relevant to ${brand}.`,
      freshnessScore: 90,
    },
    {
      title: `${industry}: myth versus reality`,
      hook: `Challenge one assumption that stops ${audience} from taking action.`,
      description:
        "Contrast the common belief with a practical explanation grounded in what the business genuinely offers.",
      objective: "Educate customers",
      suggestedFormat: "INSTAGRAM_CAROUSEL",
      recipeKey: "myth-fact",
      sourceReason: `Uses the confirmed industry context: ${industry}.`,
      freshnessScore: 88,
    },
    {
      title: secondProduct
        ? `Help customers choose between ${product} and ${secondProduct}`
        : `Three reasons customers choose ${brand}`,
      hook: secondProduct
        ? "Make the choice simple by matching each option to the right need."
        : `Focus on useful, supportable reasons that matter to ${audience}.`,
      description: secondProduct
        ? "Create a friendly comparison without inventing features or claims."
        : "Create a concise proof-led post using only confirmed business facts.",
      objective: secondProduct ? "Sell a product" : "Build trust",
      suggestedFormat: "INSTAGRAM_CAROUSEL",
      recipeKey: "comparison",
      sourceReason: secondProduct
        ? "Uses two confirmed products or services."
        : "Grounded in the confirmed brand profile and audience.",
      freshnessScore: 85,
    },
    {
      title: `Start a conversation with ${audience}`,
      hook: `Ask a specific question about the challenge ${brand} helps solve.`,
      description:
        "Use a simple opinion prompt that encourages genuine replies and gives the brand useful customer insight.",
      objective: "Create social engagement",
      suggestedFormat: "INSTAGRAM_SQUARE",
      recipeKey: "conversation-starter",
      sourceReason: `Tailored to the confirmed audience: ${audience}.`,
      freshnessScore: 82,
    },
  ];
}
