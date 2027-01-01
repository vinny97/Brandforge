import { describe, expect, it } from "vitest";
import {
  buildInstaloaderArgs,
  parseInstaloaderPostJson,
  parseInstaloaderProfileJson,
} from "@/lib/instagram/instaloader";
import {
  canonicalInstagramProfileUrl,
  extractInstagramHandlesFromHtml,
  normaliseInstagramHandle,
} from "@/lib/instagram/resolve-profile";
import {
  instagramStylePromptInstruction,
  normaliseInstagramPosts,
} from "@/lib/onboarding/instagram-visual-analysis";

describe("Instaloader wrapper helpers", () => {
  it("builds download arguments for the newest posts with optional auth", () => {
    const args = buildInstaloaderArgs({
      handle: "@HA_NOI_kitchen",
      count: 12,
      sessionfile: "/secrets/session",
      username: "brandforge",
    });
    expect(args).toContain("--no-videos");
    expect(args).toContain("--no-compress-json");
    expect(args.slice(args.indexOf("--count"), args.indexOf("--count") + 2)).toEqual([
      "--count",
      "12",
    ]);
    expect(args.slice(args.indexOf("--filename-pattern"), args.indexOf("--filename-pattern") + 2)).toEqual([
      "--filename-pattern",
      "{shortcode}",
    ]);
    expect(args).toContain("--sessionfile");
    expect(args).toContain("/secrets/session");
    expect(args).toContain("--login");
    expect(args).toContain("brandforge");
    expect(args[args.length - 1]).toBe("HA_NOI_kitchen");
  });

  it("parses an Instaloader post node with legacy GraphQL fields", () => {
    const post = parseInstaloaderPostJson(
      {
        instaloader: { version: "4.16.2", node_type: "Post" },
        node: {
          shortcode: "ABC123",
          id: "123456789",
          __typename: "GraphSidecar",
          is_video: false,
          product_type: "feed",
          taken_at_timestamp: 1_700_000_000,
          display_url: "https://cdn.example.com/hero.jpg",
          edge_media_to_caption: {
            edges: [{ node: { text: "Fresh pastries every morning." } }],
          },
          edge_sidecar_to_children: { edges: [{ node: {} }] },
          edge_media_preview_like: { count: 42 },
          edge_media_to_parent_comment: { count: 7 },
          dimensions: { width: 1080, height: 1350 },
        },
      },
      "/tmp/ABC123.json",
    );
    expect(post).toMatchObject({
      shortcode: "ABC123",
      mediaId: "123456789",
      mediaType: "CAROUSEL",
      productType: "FEED",
      caption: "Fresh pastries every morning.",
      imageUrl: "https://cdn.example.com/hero.jpg",
      likeCount: 42,
      commentCount: 7,
      width: 1080,
      height: 1350,
      url: "https://www.instagram.com/p/ABC123/",
    });
    expect(post?.takenAt).toBe(new Date(1_700_000_000_000).toISOString());
  });

  it("parses normalized Polaris post data including reels and caption objects", () => {
    const post = parseInstaloaderPostJson({
      instaloader: { version: "4.16.2", node_type: "Post" },
      node: {
        shortcode: "REEL9",
        id: "999",
        __typename: "GraphVideo",
        is_video: true,
        product_type: "clips",
        taken_at_timestamp: 1_700_100_000,
        caption: { text: "Behind the counter." },
        image_versions2: {
          candidates: [
            { url: "https://cdn.example.com/small.jpg", width: 320, height: 400 },
            { url: "https://cdn.example.com/large.jpg", width: 1080, height: 1350 },
          ],
        },
        video_duration: 18.4,
        video_view_count: 1200,
        edge_media_preview_like: { count: 15 },
        edge_media_to_parent_comment: { count: 2 },
      },
    });
    expect(post).toMatchObject({
      shortcode: "REEL9",
      mediaType: "REEL",
      caption: "Behind the counter.",
      imageUrl: "https://cdn.example.com/large.jpg",
      videoDurationSeconds: 18.4,
      playCount: 1200,
      likeCount: 15,
      commentCount: 2,
      url: "https://www.instagram.com/reel/REEL9/",
    });
  });

  it("ignores non-post sidecars and parses profile snapshots", () => {
    expect(
      parseInstaloaderPostJson({
        instaloader: { node_type: "Profile" },
        node: { username: "ha_noi" },
      }),
    ).toBeNull();
    const profile = parseInstaloaderProfileJson({
      instaloader: { node_type: "Profile" },
      node: {
        username: "ha_noi",
        id: "4242",
        full_name: "Ha Noi Kitchen",
        biography: "Vietnamese kitchen",
        edge_followed_by: { count: 5400 },
        edge_follow: { count: 120 },
        edge_owner_to_timeline_media: { count: 88 },
        is_private: false,
        is_verified: true,
      },
    });
    expect(profile).toEqual({
      username: "ha_noi",
      userId: "4242",
      fullName: "Ha Noi Kitchen",
      biography: "Vietnamese kitchen",
      followers: 5400,
      following: 120,
      postCount: 88,
      isPrivate: false,
      isVerified: true,
      profilePicUrl: null,
    });
  });
});

describe("Firecrawl public fallback normalisation", () => {
  it("normalises Alexandria/ScrapeCreators posts with caption objects", () => {
    const posts = normaliseInstagramPosts(
      [
        {
          id: "4057823823800012857_71618190935",
          code: "DhQSUS6t5A5",
          url: "https://www.instagram.com/p/DhQSUS6t5A5/",
          caption: { text: "Festive cocktails and New Year's Eve." },
          media_type: 1,
          product_type: "feed",
          taken_at: 1_797_950_427,
          like_count: 88,
          comment_count: 4,
          image_versions2: {
            candidates: [
              { url: "https://cdn.example.com/small.jpg", width: 320, height: 400 },
              { url: "https://cdn.example.com/large.jpg", width: 1080, height: 1350 },
            ],
          },
        },
        {
          id: "4058124273796097747_21423116996",
          code: "DhRWoayAabT",
          url: "https://www.instagram.com/reel/DhRWoayAabT/",
          caption: null,
          media_type: 2,
          product_type: "clips",
          taken_at: 1_797_986_136,
          video_duration: 17.5,
          play_count: 420,
          display_uri: "https://cdn.example.com/poster.jpg",
        },
      ],
      12,
    );
    expect(posts).toHaveLength(2);
    expect(posts[0]).toMatchObject({
      code: "DhQSUS6t5A5",
      caption: "Festive cocktails and New Year's Eve.",
      mediaType: "IMAGE",
      imageUrl: "https://cdn.example.com/large.jpg",
      likeCount: 88,
      commentCount: 4,
    });
    expect(posts[0]?.takenAt).toBe(new Date(1_797_950_427_000).toISOString());
    expect(posts[1]).toMatchObject({
      code: "DhRWoayAabT",
      caption: "",
      mediaType: "REEL",
      imageUrl: "https://cdn.example.com/poster.jpg",
      videoDurationSeconds: 17.5,
      playCount: 420,
    });
  });
});

describe("Instagram profile resolution helpers", () => {
  it("normalises handles and canonicalises profile URLs", () => {
    expect(normaliseInstagramHandle("@HA_NOI_kitchen")).toBe("ha_noi_kitchen");
    expect(normaliseInstagramHandle("https://instagram.com/ha_noi/?hl=en")).toBe(
      "ha_noi",
    );
    expect(normaliseInstagramHandle("https://www.instagram.com/p/ABC123/")).toBeNull();
    expect(canonicalInstagramProfileUrl("@Ha_Noi")).toBe(
      "https://www.instagram.com/ha_noi/",
    );
  });

  it("extracts account handles from website HTML and skips post URLs", () => {
    const html = `
      <footer>
        <a href="https://www.instagram.com/ha_noi_kitchen/?utm_source=site">IG</a>
        <a href="https://www.instagram.com/p/ABC123/">Post</a>
        <a href="https://instagram.com/ha_noi_kitchen">Duplicate</a>
      </footer>`;
    expect(extractInstagramHandlesFromHtml(html)).toEqual(["ha_noi_kitchen"]);
  });
});

describe("Instagram style steering", () => {
  it("turns a stored style summary into a reusable generation instruction", () => {
    const instruction = instagramStylePromptInstruction({
      postsAnalysed: 5,
      postsRequested: 5,
      visionAnalysed: 5,
      visualMix: "photo-led",
      mediaMix: { IMAGE: 4, REEL: 1 },
      captionStyle: "offer-led",
      averageCaptionWords: 24,
      palette: ["#6F4E37"],
      overlayUsage: {
        postsWithText: 3,
        share: 0.6,
        treatments: ["solid-panel"],
        placements: ["bottom"],
        typography: ["serif"],
      },
      composition: ["centered hero"],
      imageStyles: ["warm editorial food photography"],
      mood: ["warm"],
      hashtags: ["#brunch"],
      callsToAction: ["Book a table"],
      analysedAt: "2026-12-30T10:00:00.000Z",
      analysisVersion: "instagram-style-gemini-v3",
      policy: "abstract style only",
    });
    expect(instruction).toContain("Match the offer-led caption style");
    expect(instruction).toContain("average ~24 words");
    expect(instruction).toContain("Book a table");
    expect(instruction).toContain("#brunch");
    expect(instruction).toContain("image 4");
    expect(instruction).toMatch(/never copy/i);
  });
});
