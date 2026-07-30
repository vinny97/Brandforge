import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

function source(path: string) {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

describe("value-first onboarding", () => {
  it("hands verified brand profiles to the five-step Autopilot plan", () => {
    const onboarding = source("../../app/app/onboarding/page.tsx");
    const setup = source("../../app/app/autopilot/setup/page.tsx");
    const activation = source(
      "../../components/autopilot/activate-autopilot-form.tsx",
    );
    const action = source("../../app/actions/onboarding.ts");

    expect(onboarding).toContain("Brand profile ready");
    expect(action).toContain("/app/autopilot?brand=");
    expect(setup).toContain("Step {step} of 5");
    expect(setup).toContain("Review your Weekly Plan");
    expect(activation).toContain("Start Autopilot");
  });

  it("persists a draft and returns OAuth users to platform selection", () => {
    const action = source("../../app/actions/autopilot.ts");
    const start = source(
      "../../app/app/settings/connections/instagram/start/route.ts",
    );
    const callback = source(
      "../../app/app/settings/connections/instagram/callback/route.ts",
    );

    expect(action).toContain("createAutopilotDraft");
    expect(action).toContain("autopilot_plan_platforms");
    expect(start).toContain('returnTo") === "autopilot"');
    expect(callback).toContain("/app/autopilot/setup?plan=");
  });

  it("offers Instagram, TikTok, X, YouTube and LinkedIn", () => {
    const page = source("../../app/app/autopilot/setup/page.tsx");

    for (const provider of [
      "INSTAGRAM",
      "TIKTOK",
      "TWITTER",
      "YOUTUBE",
      "LINKEDIN",
    ]) {
      expect(page).toContain(`provider: "${provider}"`);
    }
  });
});

describe("LinkedIn Composio connection", () => {
  it("has configuration, service methods, routes and provider migration", () => {
    const env = source("../../lib/config/env.ts");
    const service = source("../../lib/social/composio.ts");
    const migration = source(
      "../../supabase/migrations/202607270002_linkedin_social_connection.sql",
    );
    const start = source(
      "../../app/app/settings/connections/linkedin/start/route.ts",
    );
    const callback = source(
      "../../app/app/settings/connections/linkedin/callback/route.ts",
    );

    expect(env).toContain("COMPOSIO_LINKEDIN_AUTH_CONFIG_ID");
    expect(source("../../render.yaml")).toContain("ac_iFDiVuklXXrE");
    expect(service).toContain("createLinkedInConnectionLink");
    expect(service).toContain("verifyLinkedInConnection");
    expect(migration).toContain("'LINKEDIN'");
    expect(start).toContain('provider: "LINKEDIN"');
    expect(callback).toContain('eq("provider", "LINKEDIN")');
  });
});
