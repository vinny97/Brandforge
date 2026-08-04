import { randomUUID } from "node:crypto";

import { buildBriefAndSelectConcepts } from "../concept-generator";
import type {
  CampaignContentStage,
  CampaignItemStrategy,
  CampaignVisualKit,
  ContentConcept,
  ContentGenerationRequest,
} from "../types";

export type CampaignGoalKind =
  | "PRODUCT_LAUNCH"
  | "SERVICE_PROMOTION"
  | "SEASONAL_OFFER"
  | "LEAD_GEN"
  | "AWARENESS"
  | "CASE_STUDY";

const SEQUENCES: Record<CampaignGoalKind, CampaignItemStrategy[]> = {
  PRODUCT_LAUNCH: [
    {
      stage: "PROBLEM",
      objective: "Make the customer pain clear",
      keyMessage: "Name the problem your product solves",
      audienceState: "problem_aware",
      recommendedFormat: "IMAGE",
      recommendedPatternIds: [],
    },
    {
      stage: "AWARENESS",
      objective: "Tease the solution",
      keyMessage: "Introduce that a better way exists",
      audienceState: "solution_aware",
      recommendedFormat: "IMAGE",
      recommendedPatternIds: [],
    },
    {
      stage: "INTRODUCTION",
      objective: "Introduce the product",
      keyMessage: "Show the product and primary benefit",
      audienceState: "product_aware",
      recommendedFormat: "IMAGE",
      recommendedPatternIds: [],
    },
    {
      stage: "FEATURE",
      objective: "Educate on a key feature",
      keyMessage: "Explain one concrete feature",
      audienceState: "product_aware",
      recommendedFormat: "CAROUSEL",
      recommendedPatternIds: [],
    },
    {
      stage: "PROOF",
      objective: "Build trust",
      keyMessage: "Share proof or a use case",
      audienceState: "most_aware",
      recommendedFormat: "IMAGE",
      recommendedPatternIds: [],
      requiredProof: "testimonial_or_result",
    },
    {
      stage: "OFFER",
      objective: "Convert interest",
      keyMessage: "Present the offer or next step",
      audienceState: "most_aware",
      recommendedFormat: "IMAGE",
      recommendedPatternIds: [],
    },
    {
      stage: "REMINDER",
      objective: "Re-engage undecided viewers",
      keyMessage: "Remind without repeating earlier posts",
      audienceState: "most_aware",
      recommendedFormat: "IMAGE",
      recommendedPatternIds: [],
    },
  ],
  SERVICE_PROMOTION: [
    {
      stage: "PROBLEM",
      objective: "Surface the customer pain",
      keyMessage: "Describe the frustration you solve",
      audienceState: "problem_aware",
      recommendedFormat: "IMAGE",
      recommendedPatternIds: [],
    },
    {
      stage: "EDUCATION",
      objective: "Explain the service",
      keyMessage: "What the service is and who it helps",
      audienceState: "solution_aware",
      recommendedFormat: "CAROUSEL",
      recommendedPatternIds: [],
    },
    {
      stage: "FEATURE",
      objective: "Show the process",
      keyMessage: "Simple steps to get started",
      audienceState: "product_aware",
      recommendedFormat: "CAROUSEL",
      recommendedPatternIds: [],
    },
    {
      stage: "PROOF",
      objective: "Share social proof",
      keyMessage: "Testimonial or result",
      audienceState: "most_aware",
      recommendedFormat: "IMAGE",
      recommendedPatternIds: [],
      requiredProof: "testimonial",
    },
    {
      stage: "OFFER",
      objective: "Drive bookings",
      keyMessage: "Clear booking or enquiry CTA",
      audienceState: "most_aware",
      recommendedFormat: "IMAGE",
      recommendedPatternIds: [],
    },
  ],
  SEASONAL_OFFER: [
    {
      stage: "AWARENESS",
      objective: "Announce the season",
      keyMessage: "Seasonal context without the full offer yet",
      audienceState: "unaware",
      recommendedFormat: "IMAGE",
      recommendedPatternIds: [],
    },
    {
      stage: "OFFER",
      objective: "Present the offer",
      keyMessage: "Clear offer details",
      audienceState: "most_aware",
      recommendedFormat: "IMAGE",
      recommendedPatternIds: [],
    },
    {
      stage: "PROOF",
      objective: "Support the offer",
      keyMessage: "Why the offer is worthwhile",
      audienceState: "most_aware",
      recommendedFormat: "IMAGE",
      recommendedPatternIds: [],
    },
    {
      stage: "REMINDER",
      objective: "Deadline reminder",
      keyMessage: "Remind without repeating the same hook",
      audienceState: "most_aware",
      recommendedFormat: "IMAGE",
      recommendedPatternIds: [],
    },
  ],
  LEAD_GEN: [
    {
      stage: "PROBLEM",
      objective: "Open with pain",
      keyMessage: "Problem the lead magnet solves",
      audienceState: "problem_aware",
      recommendedFormat: "IMAGE",
      recommendedPatternIds: [],
    },
    {
      stage: "EDUCATION",
      objective: "Teach something useful",
      keyMessage: "Helpful insight before the ask",
      audienceState: "solution_aware",
      recommendedFormat: "CAROUSEL",
      recommendedPatternIds: [],
    },
    {
      stage: "OFFER",
      objective: "Invite the lead action",
      keyMessage: "Clear lead CTA",
      audienceState: "most_aware",
      recommendedFormat: "IMAGE",
      recommendedPatternIds: [],
    },
    {
      stage: "FOLLOW_UP",
      objective: "Re-engage",
      keyMessage: "Follow up without repeating education",
      audienceState: "most_aware",
      recommendedFormat: "IMAGE",
      recommendedPatternIds: [],
    },
  ],
  AWARENESS: [
    {
      stage: "AWARENESS",
      objective: "Introduce the brand",
      keyMessage: "Who you help and how",
      audienceState: "unaware",
      recommendedFormat: "IMAGE",
      recommendedPatternIds: [],
    },
    {
      stage: "EDUCATION",
      objective: "Share a useful idea",
      keyMessage: "Educational value",
      audienceState: "problem_aware",
      recommendedFormat: "CAROUSEL",
      recommendedPatternIds: [],
    },
    {
      stage: "PROOF",
      objective: "Show trust",
      keyMessage: "Proof or example",
      audienceState: "solution_aware",
      recommendedFormat: "IMAGE",
      recommendedPatternIds: [],
    },
  ],
  CASE_STUDY: [
    {
      stage: "INTRODUCTION",
      objective: "Introduce the customer story",
      keyMessage: "Who the story is about",
      audienceState: "solution_aware",
      recommendedFormat: "IMAGE",
      recommendedPatternIds: [],
    },
    {
      stage: "PROBLEM",
      objective: "State the starting challenge",
      keyMessage: "Customer problem before",
      audienceState: "problem_aware",
      recommendedFormat: "IMAGE",
      recommendedPatternIds: [],
    },
    {
      stage: "FEATURE",
      objective: "Show what changed",
      keyMessage: "Approach or product used",
      audienceState: "product_aware",
      recommendedFormat: "CAROUSEL",
      recommendedPatternIds: [],
    },
    {
      stage: "PROOF",
      objective: "Share the result",
      keyMessage: "Outcome with care for claims",
      audienceState: "most_aware",
      recommendedFormat: "IMAGE",
      recommendedPatternIds: [],
      requiredProof: "result",
    },
  ],
};

export function detectCampaignGoalKind(goal: string): CampaignGoalKind {
  const value = goal.toLowerCase();
  if (/(launch|new product|product release)/.test(value))
    return "PRODUCT_LAUNCH";
  if (/(service|booking|treatment|consult)/.test(value))
    return "SERVICE_PROMOTION";
  if (/(sale|offer|discount|season|promo)/.test(value)) return "SEASONAL_OFFER";
  if (/(lead|demo|trial|waitlist)/.test(value)) return "LEAD_GEN";
  if (/(case study|customer story|testimonial)/.test(value))
    return "CASE_STUDY";
  return "AWARENESS";
}

/** Build a connected campaign sequence from a business goal. */
export function buildCampaignSequence(input: {
  goal: string;
  productOrService?: string;
  maxItems?: number;
}): CampaignItemStrategy[] {
  const kind = detectCampaignGoalKind(input.goal);
  const sequence = SEQUENCES[kind];
  const maxItems = input.maxItems ?? sequence.length;
  return sequence.slice(0, maxItems).map((item) => ({
    ...item,
    keyMessage: input.productOrService
      ? `${item.keyMessage} (${input.productOrService})`
      : item.keyMessage,
  }));
}

export function buildCampaignVisualKit(input: {
  campaignId: string;
  brandPrimary?: string;
  brandAccent?: string;
}): CampaignVisualKit {
  return {
    campaignId: input.campaignId,
    primaryTemplateFamilies: ["bold-headline", "product-spotlight", "educational-tip"],
    allowedAccentColours: [
      input.brandPrimary ?? "#201f29",
      input.brandAccent ?? "#ff5c35",
    ],
    imageTreatment: "consistent crop and brand colour overlay",
    typographyTreatment: "shared heading hierarchy",
    logoPlacement: "consistent corner placement",
    variationRules: [
      "Do not reuse the same template on consecutive stages",
      "Vary hooks and CTAs across the sequence",
      "Keep colour accents within the campaign kit",
    ],
  };
}

export type CampaignItemConceptPlan = {
  request: ContentGenerationRequest;
  stage: CampaignContentStage;
  selected: ContentConcept;
  considered: ContentConcept[];
  selectionReason: string;
  previousMessage?: string;
  nextMessage?: string;
};

/**
 * Campaign item strategy: one selected concept per stage.
 * Continuity context prevents repeated messaging.
 */
export function planCampaignItemConcept(input: {
  workspaceId: string;
  brandId: string;
  campaignId: string;
  campaignItemId?: string;
  stage: CampaignItemStrategy;
  goal: string;
  platform?: string;
  productOrService?: string;
  previousMessage?: string;
  nextMessage?: string;
  approvedAssetCount?: number;
  websiteAssetCount?: number;
  aiMediaAllowed?: boolean;
  recentHooks?: string[];
}): CampaignItemConceptPlan {
  const now = new Date().toISOString();
  const requestId = randomUUID();
  const selection = buildBriefAndSelectConcepts({
    requestId,
    mode: "CAMPAIGN",
    brandId: input.brandId,
    platform: input.platform ?? "INSTAGRAM",
    format: input.stage.recommendedFormat,
    objective: input.stage.objective,
    prompt: [
      input.goal,
      input.stage.keyMessage,
      input.previousMessage
        ? `Previous post already covered: ${input.previousMessage}. Do not repeat it.`
        : "",
      input.nextMessage
        ? `Next post will cover: ${input.nextMessage}. Leave room for it.`
        : "",
    ]
      .filter(Boolean)
      .join("\n"),
    productOrService: input.productOrService,
    approvedAssetCount: input.approvedAssetCount,
    websiteAssetCount: input.websiteAssetCount,
    aiMediaAllowed: input.aiMediaAllowed ?? false,
    conceptCount: 3,
    recentHooks: input.recentHooks,
    campaignContext: {
      campaignGoal: input.goal,
      stage: input.stage.stage,
      previousMessage: input.previousMessage,
      nextMessage: input.nextMessage,
    },
  });

  return {
    request: {
      id: requestId,
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      mode: "CAMPAIGN",
      platform: input.platform ?? "INSTAGRAM",
      format: input.stage.recommendedFormat,
      objective: input.stage.objective,
      campaignId: input.campaignId,
      campaignItemId: input.campaignItemId,
      requestedConceptCount: 3,
      requestedRenderCount: 1,
      approvalRequired: true,
      status: "READY",
      createdAt: now,
      updatedAt: now,
    },
    stage: input.stage.stage,
    selected: selection.selected,
    considered: selection.concepts,
    selectionReason: selection.selectionReason,
    previousMessage: input.previousMessage,
    nextMessage: input.nextMessage,
  };
}
