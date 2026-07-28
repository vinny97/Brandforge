import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

function source(path: string) {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

describe("autopilot marketing hero", () => {
  it("presents Autopilot as the marketing engine", () => {
    const page = source("../../app/page.tsx");

    expect(page).toContain("Your full content week.");
    expect(page).toContain("AUTOPILOT KEEPS IT MOVING");
    expect(page).toContain("Four channels. One content engine.");
  });

  it("shows all four connected social destinations", () => {
    const page = source("../../app/page.tsx");

    for (const icon of ["SiInstagram", "SiTiktok", "SiX", "SiYoutube"]) {
      expect(page).toContain(icon);
    }
  });
});

describe("X and YouTube Composio connections", () => {
  it("registers the verified auth configs and database providers", () => {
    const environment = source("../../lib/config/env.ts");
    const render = source("../../render.yaml");
    const migration = source(
      "../../supabase/migrations/202607270001_twitter_youtube_social_connections.sql",
    );

    expect(environment).toContain("COMPOSIO_TWITTER_AUTH_CONFIG_ID");
    expect(environment).toContain("COMPOSIO_YOUTUBE_AUTH_CONFIG_ID");
    expect(render).toContain("ac_UQG8-VznDD0B");
    expect(render).toContain("ac_yAkyUjh3O7uX");
    expect(migration).toContain("'TWITTER'");
    expect(migration).toContain("'YOUTUBE'");
  });

  it("provides OAuth start and callback routes for both platforms", () => {
    const twitterStart = source(
      "../../app/app/settings/connections/twitter/start/route.ts",
    );
    const twitterCallback = source(
      "../../app/app/settings/connections/twitter/callback/route.ts",
    );
    const youtubeStart = source(
      "../../app/app/settings/connections/youtube/start/route.ts",
    );
    const youtubeCallback = source(
      "../../app/app/settings/connections/youtube/callback/route.ts",
    );

    expect(twitterStart).toContain("createTwitterConnectionLink");
    expect(twitterCallback).toContain("verifyTwitterConnection");
    expect(youtubeStart).toContain("createYouTubeConnectionLink");
    expect(youtubeCallback).toContain("verifyYouTubeConnection");
  });
});
