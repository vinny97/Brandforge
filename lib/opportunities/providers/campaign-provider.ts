import type {
  CandidateOpportunity,
  OpportunityCandidateProvider,
  OpportunityProviderInput,
} from "../types";
import { normalizeKey } from "./provider-utils";

/** Keeps active campaigns visible as concrete internal business opportunities. */
export class CampaignOpportunityProvider implements OpportunityCandidateProvider {
  id = "campaign";

  async collect(input: OpportunityProviderInput) {
    return input.campaigns.map((campaign): CandidateOpportunity => {
      const startsAt = campaign.startDate
        ? new Date(`${campaign.startDate}T09:00:00Z`)
        : input.now;
      const expiresAt = campaign.endDate
        ? new Date(`${campaign.endDate}T23:59:59Z`)
        : new Date(input.now.getTime() + 7 * 86_400_000);
      return {
        candidateKey: `campaign:${campaign.id}`,
        brandId: input.brandId,
        sourceId: `campaign:${campaign.id}`,
        source: "CAMPAIGN",
        title: `Keep ${campaign.name} moving`,
        summary: campaign.offer || campaign.objective,
        category: "ANNOUNCEMENT",
        confidence: 1,
        startsAt,
        expiresAt,
        mergeKeys: [
          normalizeKey(campaign.name),
          normalizeKey(campaign.offer || campaign.objective),
        ].filter(Boolean),
        subjects: [normalizeKey(campaign.name)].filter(Boolean),
        recommendedFormats: [
          "INSTAGRAM_POST",
          "STORY",
          "FACEBOOK",
          "LINKEDIN",
        ],
        context: { campaign },
        audience: input.knowledge.audience.description,
        supports: [
          { type: "CAMPAIGN", id: campaign.id, label: campaign.name },
        ],
        matches: {
          businessGoal: input.knowledge.goals.length > 0,
          campaign: true,
        },
      };
    });
  }
}
