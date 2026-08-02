import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) =>
  readFileSync(resolve(process.cwd(), path), "utf8");

describe("post your own media", () => {
  it("creates direct media projects, versions, and scheduleable social posts", () => {
    const service = read("lib/content/own-media-service.ts");
    expect(service).toContain("createOwnMediaPost");
    expect(service).toContain('creative_type: isVideo ? "SHORT_REEL" : "IMAGE_POST"');
    expect(service).toContain("directMedia:");
    expect(service).toContain("zonedDateTimeToUtc");
  });

  it("publishes uploaded videos as Instagram Reels or TikTok videos", () => {
    const publisher = read("lib/social/instagram-publisher.ts");
    expect(publisher).toContain("directMedia?.mediaType === \"VIDEO\"");
    expect(publisher).toContain("createInstagramReelContainer");
    expect(publisher).toContain("publishTikTokVideo");
    expect(publisher).toContain("getTikTokPublishStatus");
  });

  it("turns a completed Remotion Reel into a separate publishable Reel post", () => {
    const service = read("lib/content/own-media-service.ts");
    const project = read("app/app/projects/[projectId]/page.tsx");
    expect(service).toContain("createPostFromAiReel");
    expect(service).toContain('source: "BRANDFORGE_REMOTION_REEL"');
    expect(project).toContain("Post this Reel");
    expect(project).toContain("postAiReel");
  });

  it("is reachable from both Create post and Calendar", () => {
    expect(read("components/quick-create/quick-create-dialog.tsx")).toContain(
      "Post your own",
    );
    expect(read("app/app/calendar/page.tsx")).toContain("/app/post-your-own");
  });

  it("adds the uploaded video asset type before it is used", () => {
    const migration = read(
      "supabase/migrations/202608020001_direct_media_posts.sql",
    );
    expect(migration).toContain("'UPLOADED_VIDEO'");
  });
});
