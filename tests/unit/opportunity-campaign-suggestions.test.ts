import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const actions = readFileSync(new URL("../../app/actions/opportunities.ts", import.meta.url), "utf8");
const component = readFileSync(new URL("../../components/opportunities/opportunity-actions.tsx", import.meta.url), "utf8");
const page = readFileSync(new URL("../../app/app/campaigns/new/page.tsx", import.meta.url), "utf8");

describe("Opportunity to Campaign suggestions", () => {
  it("opens a prefilled Campaign brief without creating content", () => {
    expect(actions).toContain("beginOpportunityCampaign");
    expect(actions).toContain("OPPORTUNITY_CAMPAIGN_SUGGESTION_ACCEPTED");
    expect(actions).toContain("/app/campaigns/new?opportunityId=");
    expect(component).toContain("Plan campaign");
  });

  it("keeps the suggestion brand-scoped and maps supported formats to channels", () => {
    expect(page).toContain('.eq("brand_id", context.brand.id)');
    expect(page).toContain("channelForFormat");
    expect(page).toContain("initialBrief={opportunity");
  });
});
