import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");
const trigger = read("components/quick-create/quick-create-trigger.tsx");
const legacyRoute = read("app/app/create/page.tsx");
const routeLauncher = read(
  "components/quick-create/quick-create-route-launcher.tsx",
);
const shell = read("components/brandforge/app-shell.tsx");
const calendar = read("app/app/calendar/page.tsx");
const posts = read("app/app/library/page.tsx");
const ideas = read("app/app/ideas/page.tsx");
const campaign = read("app/app/campaigns/[campaignId]/page.tsx");
const home = [
  read("app/app/page.tsx"),
  read("components/mission-control/dashboard-prompt-composer.tsx"),
  read("components/mission-control/mission-control.tsx"),
].join("\n");

describe("Quick Create Q6 entry-point migration", () => {
  it("keeps the legacy route as the fallback when Quick Create is disabled", () => {
    expect(trigger).toContain("if (!quickCreate.enabled)");
    expect(trigger).toContain("<Link href={fallbackHref}");
    expect(trigger).toContain('fallbackHref = "/app/create"');
  });

  it("uses the legacy create URL only as a modal compatibility launcher", () => {
    expect(legacyRoute).toContain("<QuickCreateRouteLauncher");
    expect(legacyRoute).toContain('replacePath="/app"');
    expect(legacyRoute).not.toContain("CreatePostComposer");
    expect(routeLauncher).toContain("quickCreate.openQuickCreate(context)");
    expect(routeLauncher).toContain("router.replace(replacePath)");
    expect(routeLauncher).toContain("if (!quickCreate.enabled");
  });

  it.each([
    ["header", shell, 'source: "HEADER"'],
    ["Calendar", calendar, 'source: "CALENDAR"'],
    ["Posts", posts, 'source: "POSTS"'],
    ["Ideas", ideas, 'source: "IDEAS"'],
    ["Campaigns", campaign, 'source: "CAMPAIGN"'],
    ["Home", home, 'source: "HOME"'],
  ])(
    "connects the %s entry point to its launch context",
    (_, source, token) => {
      expect(source).toContain("QuickCreate");
      expect(source).toContain(token);
    },
  );

  it("carries contextual identifiers instead of flattening launches", () => {
    expect(calendar).toContain("suggestedDate");
    expect(ideas).toContain("ideaId: idea.id");
    expect(campaign).toContain("campaignId: campaign.id");
    expect(campaign).toContain("campaignItemId: item.id");
    expect(home).toContain("initialPrompt");
  });
});
