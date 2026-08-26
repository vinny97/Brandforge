export type ReferenceCreativePromptInput = {
  businessName: string;
  businessDescription: string;
  contentPurpose: string;
  headline: string;
  supportingCopy?: string;
  brandColours: string[];
  visualDirection: string;
  hasCustomerAsset: boolean;
  mode: "AI_REFERENCE_VISUAL_ONLY" | "AI_REFERENCE_COMPLETE_CREATIVE";
};

/**
 * Keeps reference inspiration separate from facts and tells the image model
 * never to reproduce reference branding or invent business evidence.
 */
export function buildReferenceCreativePrompt(input: ReferenceCreativePromptInput) {
  const textPolicy = input.mode === "AI_REFERENCE_VISUAL_ONLY"
    ? "Do not render any text, logo, price, CTA, watermark or interface copy. BrandForge overlays approved copy separately."
    : `Use only this exact short headline if text is essential: ${JSON.stringify(input.headline)}. Do not add any other text.`;
  return [
    `Create an original organic social visual for ${input.businessName}.`,
    `Business context: ${input.businessDescription}.`,
    `Purpose: ${input.contentPurpose}. Visual direction: ${input.visualDirection}.`,
    "Reference image one is composition and style inspiration only. Do not reproduce its branding, logos, copy, products, watermark, layout pixel-for-pixel, or distinctive copyrighted elements.",
    input.hasCustomerAsset
      ? "A supplied customer asset is factual. Preserve it faithfully; do not redesign, replace or add products."
      : "Do not invent products, customers, testimonials, staff, premises, interfaces, prices, statistics or results.",
    `Use this restrained brand palette where appropriate: ${input.brandColours.join(", ")}.`,
    textPolicy,
    "The result must feel editorial and organic, not like a paid advertisement.",
  ].join("\n");
}
