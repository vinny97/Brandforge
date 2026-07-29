import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { buildBusinessIdeaDrafts } from "@/lib/dashboard/brand-idea-templates";

const dashboardPage = readFileSync("app/app/page.tsx", "utf8");
const createPage = readFileSync("app/app/create/page.tsx", "utf8");
const promptComposer = readFileSync(
  "components/mission-control/dashboard-prompt-composer.tsx",
  "utf8",
);
const missionComponents = readFileSync(
  "components/mission-control/mission-control.tsx",
  "utf8",
);
const missionData = readFileSync("lib/dashboard/mission-control.ts", "utf8");
const brandIdeas = readFileSync("lib/dashboard/brand-ideas.ts", "utf8");
const autopilotCron = readFileSync("app/api/cron/autopilot/route.ts", "utf8");

describe("Home dashboard brand ideas", () => {
  it("builds six distinct ideas grounded in confirmed business inputs", () => {
    const ideas = buildBusinessIdeaDrafts({
      brandName: "ScreenFizz",
      industry: "creative software",
      audience: "small business owners",
      products: ["Social Post Builder", "Campaign Planner"],
      pillars: ["Practical marketing"],
    });
    expect(ideas).toHaveLength(6);
    expect(new Set(ideas.map((idea) => idea.title)).size).toBe(6);
    expect(JSON.stringify(ideas)).toContain("Social Post Builder");
    expect(JSON.stringify(ideas)).toContain("Campaign Planner");
    expect(JSON.stringify(ideas)).toContain("small business owners");
    expect(JSON.stringify(ideas)).toContain("creative software");
  });

  it("places a Create-style prompt composer on Home", () => {
    expect(dashboardPage).toContain("<DashboardCreatePrompt");
    expect(promptComposer).toContain("What would you like to create?");
    expect(promptComposer).toContain('action="/app/create"');
    expect(promptComposer).toContain('name="prompt"');
    expect(promptComposer).toContain("Continue to Create");
  });

  it("rotates relevant ideas and lets the user place one in the prompt", () => {
    expect(promptComposer).toContain("window.setInterval");
    expect(promptComposer).toContain("setVisible(false)");
    expect(promptComposer).toContain("setVisible(true)");
    expect(promptComposer).toContain("setPrompt(idea.prompt)");
    expect(promptComposer).toContain("Use");
  });

  it("preloads a dashboard prompt into the existing Create workflow", () => {
    expect(createPage).toContain("prompt?: string");
    expect(createPage).toContain('String(query.prompt ?? "").slice(0, 500)');
  });

  it("shows proactive brand ideas directly below the calendar", () => {
    const calendarPosition = dashboardPage.indexOf("<PublishingTimeline");
    const ideasPosition = dashboardPage.indexOf("<BrandIdeas");
    expect(calendarPosition).toBeGreaterThan(-1);
    expect(ideasPosition).toBeGreaterThan(calendarPosition);
    expect(missionComponents).toContain("Do you like any of these ideas?");
    expect(missionComponents).toContain("Use this idea");
  });

  it("refreshes persisted suggestions in the existing protected daily background run", () => {
    expect(autopilotCron).toContain("refreshDashboardBrandIdeas()");
    expect(brandIdeas).toContain('.from("content_ideas")');
    expect(brandIdeas).toContain('.eq("workspace_id", brand.workspace_id)');
    expect(brandIdeas).toContain('.eq("brand_id", brand.id)');
    expect(brandIdeas).not.toContain("reserveCredits");
    expect(brandIdeas).not.toContain("finalizeCredits");
  });

  it("treats any active social account as connected", () => {
    expect(missionData).toContain("getActiveSocialConnections");
    expect(missionData).toContain('.eq("status", "ACTIVE")');
    expect(missionData).not.toContain('.eq("provider", "INSTAGRAM")');
    expect(missionComponents).toContain(
      "hasConnectedSocialAccount: socialConnections.length > 0",
    );
    expect(missionComponents).not.toContain("Connect Instagram");
    expect(missionComponents).not.toContain("Instagram disconnected");
  });
});
