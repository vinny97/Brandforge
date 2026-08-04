import { randomUUID } from "node:crypto";

import { shouldGenerateAiMedia } from "./media-policy";
import type { AiMediaRequest, ContentConcept } from "./types";

/**
 * Build a deferred AI media request only after concept selection.
 * Does not call image APIs.
 */
export function buildDeferredAiMediaRequest(input: {
  concept: ContentConcept;
  brandId: string;
  aiMediaAllowed: boolean;
  creditsAvailable: boolean;
  brandConstraints?: string[];
}): AiMediaRequest {
  const allowed = shouldGenerateAiMedia({
    mediaStrategy: input.concept.mediaStrategy,
    conceptSelected: input.concept.status === "SELECTED",
    aiMediaAllowed: input.aiMediaAllowed,
    creditsAvailable: input.creditsAvailable,
  });

  const stillNeedsAi =
    allowed &&
    (input.concept.visualBrief.requiresAiGeneration ||
      input.concept.assetAssignments?.some(
        (item) => item.assignmentStatus === "REQUIRES_GENERATION",
      ));

  return {
    id: randomUUID(),
    conceptId: input.concept.id,
    brandId: input.brandId,
    mediaType: "SUPPORTING_VISUAL",
    visualBrief: [
      input.concept.visualBrief.visualIdea,
      input.concept.visualDirection,
      input.concept.visualBrief.composition,
      input.concept.visualBrief.mood,
    ]
      .filter(Boolean)
      .join(". "),
    brandConstraints: [
      "No logos, prices, testimonials or text in the image.",
      "Do not invent products or interfaces as factual proof.",
      ...(input.brandConstraints ?? []),
    ],
    subjectConstraints: [
      input.concept.visualBrief.subject,
      "Keep subject abstract and brand-safe.",
    ].filter(Boolean),
    prohibitedElements: [
      "competitor brands",
      "watermarks",
      "readable UI text",
      "fabricated awards",
    ],
    estimatedCost: stillNeedsAi ? input.concept.visualBrief.estimatedCost ?? 2 : 0,
    creditCost: stillNeedsAi ? 2 : 0,
    status: stillNeedsAi ? "PENDING" : "SKIPPED",
  };
}
