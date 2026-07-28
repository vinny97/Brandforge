import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = readFileSync(
  new URL("../../app/app/campaigns/new/page.tsx", import.meta.url),
  "utf8",
);
const form = readFileSync(
  new URL(
    "../../components/campaigns/campaign-creation-form.tsx",
    import.meta.url,
  ),
  "utf8",
);
const action = readFileSync(
  new URL("../../app/actions/campaign-creation.ts", import.meta.url),
  "utf8",
);

describe("unified Campaign creation", () => {
  it("keeps the new goal-to-strategy form behind its release flag", () => {
    expect(page).toContain("isUnifiedCampaignsDomainEnabled");
    expect(page).toContain("CampaignCreationForm");
  });

  it("collects channel modes and displays editable, capability-aware recommendations", () => {
    expect(form).toContain("Recommended channels");
    expect(form).toContain("Publishing mode");
    expect(form).toContain("Advanced options");
    expect(form).toContain("aria-label={`${channel.provider} strategy`}");
    expect(form).toContain("Credit estimate");
  });

  it("uses the policy planner and estimator without creating media or slots", () => {
    const c9Action = action.slice(
      0,
      action.indexOf("export type CampaignPreviewState"),
    );
    expect(c9Action).toContain("planCampaignStrategy");
    expect(c9Action).toContain("estimateCampaignCredits");
    expect(c9Action).not.toContain('.from("campaigns").insert');
    expect(c9Action).not.toContain('.from("campaign_execution_slots").insert');
    expect(c9Action).not.toContain("generateCreativeBrief");
  });
});
