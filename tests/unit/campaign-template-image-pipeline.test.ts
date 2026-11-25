import { describe, expect, it } from "vitest";

import {
  createCampaignTemplateDraft,
  campaignCategoryForTopic,
} from "@/lib/campaigns/template-image-pipeline";
import { internalTemplateDefinitions } from "@/lib/templates/internal-template-definitions";
import {
  qualifiedDefinitions,
  qualifyTemplateDefinitions,
} from "@/lib/templates/qualification";

const templates = qualifiedDefinitions(
  internalTemplateDefinitions,
  qualifyTemplateDefinitions(internalTemplateDefinitions),
);
const asset = {
  id: "asset-1",
  workspace_id: "workspace-1",
  brand_id: "brand-1",
  source: "UPLOAD",
  type: "IMAGE",
  mime_type: "image/png",
  width: 1200,
  height: 1200,
  approval_status: "APPROVED" as const,
  eligibility_status: "READY_TO_USE" as const,
  is_preferred: true,
  do_not_use: false,
};

describe("campaign template image pipeline", () => {
  it("maps Campaign content into the shared template draft and preserves slot linkage", () => {
    const result = createCampaignTemplateDraft({
      slot: {
        id: "slot-1",
        campaignId: "campaign-1",
        campaignItemId: "item-1",
        projectId: "project-1",
        provider: "INSTAGRAM",
        format: "INSTAGRAM_PORTRAIT",
        effectivePublishingMode: "REVIEW_REQUIRED",
        topic: "Launch our new coffee blend",
        hook: "A brighter morning cup",
      },
      templates,
      selectedAssets: [asset],
    });

    expect(result.slotId).toBe("slot-1");
    expect(result.projectId).toBe("project-1");
    expect(result.approvalRequired).toBe(true);
    // The old internal definitions are deliberately unapproved. Campaigns
    // must preserve linkage while failing closed instead of reviving them.
    expect(result.draft.template).toBeNull();
    expect(result.draft.fallback).toBe("USER_INPUT_REQUIRED");
  });

  it("keeps auto-publish explicit and maps topic categories without AI inference", () => {
    expect(campaignCategoryForTopic("Save on weekday bookings")).toBe("OFFER");
    const result = createCampaignTemplateDraft({
      slot: {
        id: "slot-1",
        campaignId: "campaign-1",
        provider: "INSTAGRAM",
        format: "INSTAGRAM_SQUARE",
        effectivePublishingMode: "AUTO_PUBLISH",
        topic: "Founder story",
      },
      templates,
      selectedAssets: [],
    });
    expect(result.approvalRequired).toBe(true);
    expect(result.draft.fallback).toBe("USER_INPUT_REQUIRED");
  });
});
