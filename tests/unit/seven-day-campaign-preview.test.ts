import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildSevenDayCampaignPreview } from "@/lib/campaigns/seven-day-preview";

const action = readFileSync(
  new URL("../../app/actions/campaign-creation.ts", import.meta.url),
  "utf8",
);
const migration = readFileSync(
  new URL(
    "../../supabase/migrations/202607280006_campaign_preview_metadata.sql",
    import.meta.url,
  ),
  "utf8",
);

describe("seven-day Campaign preview", () => {
  it("creates seven local-day planning items without asking for final media", () => {
    const items = buildSevenDayCampaignPreview({
      summary: "Launch plan",
      keyMessage: "Build trust before the offer.",
      goal: "Reach qualified trials",
      timezone: "Europe/London",
      now: new Date("2026-07-28T08:00:00.000Z"),
      channels: [
        {
          provider: "INSTAGRAM",
          strategy: "Show the product in use.",
          format: "IMAGE",
          requestedMode: "AUTOPILOT",
          effectiveMode: "AUTOPILOT",
          generationCreditAction: "SINGLE_IMAGE_POST",
        },
        {
          provider: "LINKEDIN",
          strategy: "Lead with founder insight.",
          format: "TEXT",
          requestedMode: "APPROVAL",
          effectiveMode: "DRAFT",
          generationCreditAction: null,
        },
      ],
    });

    expect(items).toHaveLength(7);
    expect(items.map((item) => item.sequenceNumber)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(items[0]).toMatchObject({
      provider: "INSTAGRAM",
      approvalState: "READY",
      estimatedCredits: 2,
    });
    expect(items[1]).toMatchObject({
      provider: "LINKEDIN",
      approvalState: "DRAFT",
      estimatedCredits: 0,
    });
    expect(new Set(items.map((item) => item.scheduledFor.slice(0, 10))).size).toBe(7);
  });

  it("persists only preview metadata and exposes safe item editing controls", () => {
    expect(migration).toContain("preview_scheduled_for");
    expect(migration).toContain("preview_metadata");
    expect(action).toContain("createSevenDayCampaignPreview");
    expect(action).toContain("updateCampaignPreviewItem");
    expect(action).toContain("removeCampaignPreviewItem");
    expect(action).toContain("regenerateCampaignPreviewItem");
    expect(action).not.toContain("generateCreativeBrief");
    expect(action).not.toContain("generateImage");
    expect(action).not.toContain('.from("campaign_execution_slots").insert');
  });
});
