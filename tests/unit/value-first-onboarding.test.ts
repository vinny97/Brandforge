import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

function source(path: string) {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

describe("value-first onboarding", () => {
  it("uses the six-step Brand Brain to automation journey", () => {
    const page = source("../../app/app/onboarding/page.tsx");

    for (const step of [
      "Business",
      "Brand Brain",
      "Review",
      "First content",
      "Channels",
      "Automation",
    ]) {
      expect(page).toContain(`"${step}"`);
    }
    expect(page).toContain("Build my Brand Brain");
    expect(page).toContain("Approve and create my first posts");
    expect(page).toContain("Review first");
    expect(page).toContain("Autopilot");
  });

  it("generates starter previews before the connection choice", () => {
    const action = source("../../app/actions/onboarding.ts");
    const progress = source(
      "../../components/onboarding/starter-content-progress.tsx",
    );

    expect(action).toContain('step=generate');
    expect(action).toContain("connection?.id ?? null");
    expect(progress).toContain("of 3 previews ready");
    expect(progress).toContain("Connect my channels");
  });

  it("offers Instagram, TikTok, X, YouTube and LinkedIn", () => {
    const page = source("../../app/app/onboarding/page.tsx");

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
