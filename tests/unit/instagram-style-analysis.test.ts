import { afterEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import { resetServerEnvironmentCache } from "@/lib/config/env";
import { executeSocialTool } from "@/lib/social/composio";
import {
  aggregateInstagramStyle,
  analyseOnboardingInstagramVisuals,
  extractAlexandriaNextCursor,
  extractAlexandriaPostItems,
  instagramPostAnalysisSchema,
  instagramVisualCueInstruction,
  normaliseHexColour,
  normaliseInstagramGraphPosts,
  normaliseInstagramPosts,
  parseInstagramProfileHandle,
} from "@/lib/onboarding/instagram-visual-analysis";

vi.mock("@/lib/social/composio", () => ({
  executeSocialTool: vi.fn(),
}));

const imagePost = {
  id: "111",
  code: "IMG1",
  caption: { text: "Fresh pastries every morning. Book a table today." },
  media_type: 1,
  product_type: "feed",
  taken_at: 1_700_000_000,
  display_uri: "https://cdn.example.com/small.jpg",
  image_versions2: {
    candidates: [
      { url: "https://cdn.example.com/small.jpg", width: 320, height: 320 },
      { url: "https://cdn.example.com/large.jpg", width: 1080, height: 1350 },
    ],
  },
  like_count: 42,
  comment_count: 3,
};

const reelPost = {
  id: "222",
  code: "REEL2",
  caption: { text: "Behind the counter with our head chef." },
  media_type: 2,
  product_type: "clips",
  taken_at: 1_700_100_000,
  display_uri: "https://cdn.example.com/poster.jpg",
  video_duration: 18.4,
  play_count: 1200,
  url: "https://www.instagram.com/reel/REEL2/",
};

const graphImagePost = {
  id: "7001",
  caption: "Fresh pastries every morning. Book a table today.",
  media_type: "IMAGE",
  media_product_type: "FEED",
  media_url: "https://cdn.example.com/graph-image.jpg",
  thumbnail_url: null,
  permalink: "https://www.instagram.com/p/GRAPH1/",
  timestamp: "2026-12-01T10:00:00+0000",
  like_count: 10,
  comments_count: 2,
};

const graphReelPost = {
  id: "7002",
  caption: "Behind the counter with our head chef.",
  media_type: "VIDEO",
  media_product_type: "REELS",
  media_url: "https://cdn.example.com/graph-video.mp4",
  thumbnail_url: "https://cdn.example.com/graph-poster.jpg",
  permalink: "https://www.instagram.com/reel/GRAPH2/",
  timestamp: "2026-12-02T10:00:00+0000",
  like_count: 20,
  comments_count: 4,
};

const graphCarouselPost = {
  id: "7003",
  caption: "A look at this week's specials.",
  media_type: "CAROUSEL_ALBUM",
  media_product_type: "FEED",
  permalink: "https://www.instagram.com/p/GRAPH3/",
  timestamp: "2026-12-03T10:00:00+0000",
  children: [
    {
      id: "child-1",
      media_type: "VIDEO",
      media_url: "https://cdn.example.com/child-video.mp4",
      thumbnail_url: "https://cdn.example.com/graph-child-poster.jpg",
    },
    {
      id: "child-2",
      media_type: "IMAGE",
      media_url: "https://cdn.example.com/graph-child-image.jpg",
    },
  ],
};

function buildMockDatabase(options?: {
  socialConnections?: Array<Record<string, unknown>>;
}) {
  const upserts: Array<{ table: string; rows: unknown }> = [];
  const database = {
    from(table: string) {
      const builder = {
        select() {
          return builder;
        },
        eq() {
          return builder;
        },
        ilike() {
          return builder;
        },
        order() {
          return builder;
        },
        limit() {
          return builder;
        },
        maybeSingle() {
          if (table === "business_source_records") {
            return Promise.resolve({
              data: { source_url: "https://www.instagram.com/ha_noi/" },
              error: null,
            });
          }
          return Promise.resolve({ data: null, error: null });
        },
        then(
          onFulfilled?: (value: unknown) => unknown,
          onRejected?: (reason: unknown) => unknown,
        ) {
          const result =
            table === "social_connections"
              ? { data: options?.socialConnections ?? [], error: null }
              : { data: null, error: null };
          return Promise.resolve(result).then(onFulfilled, onRejected);
        },
        upsert(rows: unknown) {
          upserts.push({ table, rows });
          return Promise.resolve({ error: null });
        },
      };
      return builder;
    },
  } as unknown as SupabaseClient;
  return { database, upserts };
}

const parsedAnalysis = {
  dominantColours: ["#6F4E37", "#F4EDE4"],
  imageStyle: "warm editorial food photography",
  subject: "pastries",
  composition: "centered hero",
  lighting: "warm natural light",
  overlay: {
    hasText: true,
    treatment: "solid-panel",
    placement: "bottom",
    typeStyle: "serif",
    headlineStyle: "large title",
    textContrast: "light-on-dark",
  },
  mood: ["warm"],
  captionStyle: "offer-led",
  captionHook: "morning ritual",
  hashtags: ["#brunch"],
  callToAction: "Book a table",
  brandCues: ["cream panel"],
};

function geminiResponse(payload: Record<string, unknown>) {
  return new Response(
    JSON.stringify({
      candidates: [
        {
          content: {
            parts: [{ text: JSON.stringify(payload) }],
          },
        },
      ],
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

function firecrawlResponse(items: unknown[]) {
  return new Response(
    JSON.stringify({
      success: true,
      data: {
        creditsCost: 1,
        alexandria: [
          {
            provider: "scrapecreators",
            capability: "instagram/user-posts",
            creditsCost: 1,
            data: { items, next_max_id: null },
          },
        ],
      },
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

describe("instagram Firecrawl analysis helpers", () => {
  it("extracts handles only from public profile URLs", () => {
    expect(parseInstagramProfileHandle("https://www.instagram.com/HA_NOI_kitchen/")).toBe(
      "ha_noi_kitchen",
    );
    expect(parseInstagramProfileHandle("https://www.instagram.com/p/IMG1/")).toBeNull();
    expect(parseInstagramProfileHandle("https://www.instagram.com/reel/REEL2/")).toBeNull();
    expect(parseInstagramProfileHandle("https://example.com/ha_noi")).toBeNull();
  });

  it("reads Firecrawl Alexandria envelopes", () => {
    expect(extractAlexandriaPostItems({ data: { items: [imagePost] } })).toEqual([
      imagePost,
    ]);
    expect(extractAlexandriaPostItems({ data: [imagePost] })).toEqual([imagePost]);
    expect(extractAlexandriaPostItems({ items: [reelPost] })).toEqual([reelPost]);
    expect(
      extractAlexandriaPostItems({
        data: {
          creditsCost: 1,
          alexandria: [
            {
              provider: "scrapecreators",
              capability: "instagram/user-posts",
              creditsCost: 1,
              data: { items: [imagePost], next_max_id: "sc:abc" },
            },
          ],
        },
      }),
    ).toEqual([imagePost]);
    expect(extractAlexandriaPostItems({})).toEqual([]);
    expect(extractAlexandriaNextCursor({ data: { next_max_id: "cursor-2" } })).toBe(
      "cursor-2",
    );
    expect(
      extractAlexandriaNextCursor({
        data: { alexandria: [{ data: { next_max_id: "sc:next" } }] },
      }),
    ).toBe("sc:next");
    expect(extractAlexandriaNextCursor({})).toBeNull();
  });

  it("normalises photos, reels and carousels newest-first input", () => {
    const posts = normaliseInstagramPosts([imagePost, reelPost, reelPost], 12);
    expect(posts).toHaveLength(2);
    expect(posts[0]).toMatchObject({
      id: "111",
      code: "IMG1",
      mediaType: "IMAGE",
      imageUrl: "https://cdn.example.com/large.jpg",
      likeCount: 42,
      commentCount: 3,
      takenAt: new Date(1_700_000_000 * 1000).toISOString(),
    });
    expect(posts[0]?.url).toBe("https://www.instagram.com/p/IMG1/");
    expect(posts[1]).toMatchObject({
      id: "222",
      code: "REEL2",
      mediaType: "REEL",
      imageUrl: "https://cdn.example.com/poster.jpg",
      videoDurationSeconds: 18.4,
      playCount: 1200,
    });
    expect(posts[1]?.url).toBe("https://www.instagram.com/reel/REEL2/");
    expect(normaliseInstagramPosts([imagePost, reelPost], 1)).toHaveLength(1);
  });

  it("aggregates palette, overlay usage, typography and caption cues", () => {
    const posts = normaliseInstagramPosts([imagePost, reelPost]);
    const [first, second] = posts;
    const itemImage = instagramPostAnalysisSchema.parse({
      dominantColours: ["#6f4e37", "#fffdf9", "not-a-colour"],
      imageStyle: "warm editorial food photography",
      subject: "pastries on a counter",
      composition: "centered hero",
      lighting: "warm natural light",
      overlay: {
        hasText: true,
        treatment: "solid-panel",
        placement: "bottom",
        typeStyle: "serif",
        headlineStyle: "large title case",
        textContrast: "light-on-dark",
      },
      mood: ["Warm", "Inviting"],
      captionStyle: "offer-led",
      captionHook: "morning ritual",
      hashtags: ["#brunch", "#pastries"],
      callToAction: "Book a table",
      brandCues: ["cream panel", "warm brown type"],
    });
    const itemReel = instagramPostAnalysisSchema.parse({
      dominantColours: ["#6F4E37", "#C45A2D"],
      imageStyle: "candid kitchen video still",
      subject: "chef plating",
      composition: "off-center subject",
      lighting: "soft kitchen light",
      overlay: {
        hasText: false,
        treatment: "none",
        placement: "none",
        typeStyle: "none",
        headlineStyle: "",
        textContrast: "none",
      },
      mood: ["energetic"],
      captionStyle: "story-led",
      captionHook: "behind the scenes",
      hashtags: ["#chef"],
      callToAction: null,
      brandCues: [],
    });
    const summary = aggregateInstagramStyle({
      items: [
        { post: first!, analysis: itemImage },
        { post: second!, analysis: itemReel },
      ],
      analysedAt: "2026-12-21T10:00:00.000Z",
      postsRequested: 12,
    });
    expect(summary).toMatchObject({
      postsAnalysed: 2,
      postsRequested: 12,
      visionAnalysed: 2,
      visualMix: "motion-led",
      mediaMix: { IMAGE: 1, REEL: 1 },
      palette: ["#6F4E37", "#C45A2D", "#FFFDF9"],
      overlayUsage: {
        postsWithText: 1,
        share: 0.5,
        treatments: ["solid-panel"],
        placements: ["bottom"],
        typography: ["serif"],
      },
      mood: ["energetic", "inviting", "warm"],
      hashtags: ["#brunch", "#chef", "#pastries"],
      callsToAction: ["Book a table"],
    });
    expect(summary.analysisVersion).toBe("instagram-style-gemini-v3");
    const cue = instagramVisualCueInstruction(summary);
    expect(cue).toContain("motion-led");
    expect(cue).toContain("#6F4E37");
    expect(cue).toContain("50% of posts use text-on-image");
    expect(cue).toContain("never copy");
  });

  it("coerces loose model output into safe analysis enums and strings", () => {
    const parsed = instagramPostAnalysisSchema.parse({
      dominantColours: "#FF0000",
      imageStyle: null,
      overlay: {
        hasText: "true",
        treatment: "High-contrast, bold sans-serif typography with drop shadows",
        placement: "Top and bottom thirds",
        typeStyle: "Bold sans serif",
        headlineStyle: null,
        textContrast: "White on dark",
      },
      mood: "Bold",
      captionStyle: "Short & punchy",
      hashtags: "#brunch",
      callToAction: "",
    });
    expect(parsed.dominantColours).toEqual(["#FF0000"]);
    expect(parsed.imageStyle).toBe("");
    expect(parsed.overlay).toMatchObject({
      hasText: true,
      treatment: "gradient-scrim",
      placement: "multiple",
      typeStyle: "sans",
      textContrast: "light-on-dark",
    });
    expect(parsed.mood).toEqual(["Bold"]);
    expect(parsed.captionStyle).toBe("concise");
    expect(parsed.hashtags).toEqual(["#brunch"]);
    expect(parsed.callToAction).toBeNull();
  });

  it("normalises hex colours and falls back to caption-only cues", () => {
    expect(normaliseHexColour("#abc")).toBe("#AABBCC");
    expect(normaliseHexColour("rgb(0,0,0)")).toBeNull();
    const posts = normaliseInstagramPosts([imagePost]);
    const summary = aggregateInstagramStyle({
      items: [{ post: posts[0]!, analysis: null }],
      analysedAt: "2026-12-21T10:00:00.000Z",
    });
    expect(summary).toMatchObject({
      postsAnalysed: 1,
      visionAnalysed: 0,
      visualMix: "photo-led",
      palette: [],
      captionStyle: "offer-led",
    });
  });

  it("normalises connected Instagram Graph API media rows", () => {
    const posts = normaliseInstagramGraphPosts([
      graphImagePost,
      graphReelPost,
      graphCarouselPost,
    ]);
    expect(posts).toHaveLength(3);
    expect(posts[0]).toMatchObject({
      id: "7001",
      code: "GRAPH1",
      mediaType: "IMAGE",
      imageUrl: "https://cdn.example.com/graph-image.jpg",
      url: "https://www.instagram.com/p/GRAPH1/",
      likeCount: 10,
      commentCount: 2,
      takenAt: "2026-12-01T10:00:00.000Z",
    });
    expect(posts[1]).toMatchObject({
      id: "7002",
      code: "GRAPH2",
      mediaType: "REEL",
      imageUrl: "https://cdn.example.com/graph-poster.jpg",
      url: "https://www.instagram.com/reel/GRAPH2/",
    });
    expect(posts[2]).toMatchObject({
      id: "7003",
      code: "GRAPH3",
      mediaType: "CAROUSEL",
      imageUrl: "https://cdn.example.com/graph-child-poster.jpg",
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.mocked(executeSocialTool).mockReset();
    resetServerEnvironmentCache();
  });

  it("fetches via Firecrawl Alexandria, analyses with Gemini API and stores the profile", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-12345678901234567890");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-12345678901234567890");
    vi.stubEnv("GEMINI_API_KEY", "gemini-key-12345678901234567890");
    vi.stubEnv("GOOGLE_API_KEY", "");
    vi.stubEnv("GOOGLE_CLOUD_PROJECT", "");
    vi.stubEnv("FIRECRAWL_API_KEY", "fc-1234567890");
    vi.stubEnv("FEATURE_ONBOARDING_INSTAGRAM_ANALYSIS", "true");
    resetServerEnvironmentCache();

    const jpeg = await sharp({
      create: {
        width: 24,
        height: 24,
        channels: 3,
        background: "#6F4E37",
      },
    })
      .jpeg()
      .toBuffer();
    const fetchMock = vi.fn(
      async (...args: [string | URL | Request, RequestInit?]) => {
        const [input] = args;
        const url = String(input);
        if (url.includes("api.firecrawl.dev")) {
          return firecrawlResponse([imagePost, reelPost]);
        }
        if (url.includes("generativelanguage.googleapis.com")) {
          return geminiResponse(parsedAnalysis);
        }
        return new Response(jpeg, {
          status: 200,
          headers: { "content-type": "image/jpeg" },
        });
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const { database, upserts } = buildMockDatabase();

    const summary = await analyseOnboardingInstagramVisuals({
      database,
      brandId: "brand-1",
      workspaceId: "workspace-1",
    });

    expect(summary).toMatchObject({
      postsAnalysed: 2,
      visionAnalysed: 2,
      postsRequested: 12,
      palette: expect.arrayContaining(["#6F4E37", "#F4EDE4"]),
      analysisVersion: "instagram-style-gemini-v3",
    });
    const firecrawlCall = fetchMock.mock.calls.find(([url]) =>
      String(url).includes("api.firecrawl.dev"),
    );
    expect(firecrawlCall).toBeTruthy();
    const firecrawlBody = JSON.parse(
      String((firecrawlCall?.[1] as RequestInit | undefined)?.body),
    );
    expect(firecrawlBody.alexandria).toMatchObject({
      provider: "scrapecreators",
      capability: "instagram/user-posts",
      options: { handle: "ha_noi" },
    });
    const visionCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes("generativelanguage.googleapis.com"),
    );
    expect(visionCalls).toHaveLength(2);
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes("openrouter.ai")),
    ).toBe(false);
    expect(String(visionCalls[0]?.[0])).toContain(
      "/models/gemini-3.1-flash-lite:generateContent?key=",
    );
    const geminiBody = JSON.parse(
      String((visionCalls[0]?.[1] as RequestInit | undefined)?.body),
    );
    expect(geminiBody.generationConfig).toMatchObject({
      temperature: 0,
      responseMimeType: "application/json",
    });
    expect(geminiBody.systemInstruction.parts[0].text).toContain(
      "abstract visual style cues",
    );
    expect(geminiBody.contents[0].parts[1].inlineData.mimeType).toBe(
      "image/jpeg",
    );
    expect(geminiBody.contents[0].parts[1].inlineData.data.length).toBeGreaterThan(
      20,
    );
    const postRows = upserts.find((entry) => entry.table === "brand_sources");
    expect(upserts.filter((entry) => entry.table === "brand_sources")).toHaveLength(2);
    expect(Array.isArray(postRows?.rows)).toBe(true);
    const fingerprint = upserts.find(
      (entry) => entry.table === "brand_fingerprints",
    );
    expect(fingerprint).toBeTruthy();
  });

  it("prefers connected Instagram Graph API posts over Firecrawl when the account matches", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-12345678901234567890");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-12345678901234567890");
    vi.stubEnv("GEMINI_API_KEY", "gemini-key-12345678901234567890");
    vi.stubEnv("GOOGLE_API_KEY", "");
    vi.stubEnv("GOOGLE_CLOUD_PROJECT", "");
    vi.stubEnv("FIRECRAWL_API_KEY", "fc-1234567890");
    vi.stubEnv("FEATURE_ONBOARDING_INSTAGRAM_ANALYSIS", "true");
    resetServerEnvironmentCache();

    const jpeg = await sharp({
      create: {
        width: 24,
        height: 24,
        channels: 3,
        background: "#6F4E37",
      },
    })
      .jpeg()
      .toBuffer();
    const fetchMock = vi.fn(
      async (...args: [string | URL | Request, RequestInit?]) => {
        const [input] = args;
        const url = String(input);
        if (url.includes("api.firecrawl.dev")) {
          throw new Error("Firecrawl should not be called for a connected account.");
        }
        if (url.includes("generativelanguage.googleapis.com")) {
          return geminiResponse(parsedAnalysis);
        }
        return new Response(jpeg, {
          status: 200,
          headers: { "content-type": "image/jpeg" },
        });
      },
    );
    vi.stubGlobal("fetch", fetchMock);
    vi.mocked(executeSocialTool).mockResolvedValue({
      data: { data: [graphImagePost, graphReelPost], paging: {} },
      error: null,
      successful: true,
    });

    const { database, upserts } = buildMockDatabase({
      socialConnections: [
        {
          id: "conn-1",
          workspace_id: "workspace-1",
          provider: "INSTAGRAM",
          status: "ACTIVE",
          account_external_id: "17841400000000000",
          account_name: "ha_noi",
          composio_connected_account_id: "ca-1",
        },
      ],
    });

    const summary = await analyseOnboardingInstagramVisuals({
      database,
      brandId: "brand-1",
      workspaceId: "workspace-1",
    });

    expect(summary).toMatchObject({
      postsAnalysed: 2,
      visionAnalysed: 2,
      analysisVersion: "instagram-style-gemini-v3",
    });
    expect(fetchMock.mock.calls.some(([url]) =>
      String(url).includes("api.firecrawl.dev"),
    )).toBe(false);
    const graphCall = vi.mocked(executeSocialTool).mock.calls[0]?.[0];
    expect(graphCall).toMatchObject({
      provider: "instagram",
      workspaceId: "workspace-1",
      connectedAccountId: "ca-1",
      tool: "INSTAGRAM_GET_USER_MEDIA",
      arguments: {
        ig_user_id: "17841400000000000",
        limit: 12,
        graph_api_version: "v21.0",
      },
    });
    const postUpsert = upserts.find(
      (entry) => entry.table === "brand_sources" && Array.isArray(entry.rows),
    );
    expect(postUpsert).toBeTruthy();
    expect(
      (postUpsert?.rows as Array<{ metadata?: Record<string, unknown> }>)[0]
        ?.metadata,
    ).toMatchObject({ source: "instagram_graph" });
    const profileUpsert = upserts.find(
      (entry) => entry.table === "brand_sources" && !Array.isArray(entry.rows),
    );
    expect(
      (profileUpsert?.rows as { metadata?: Record<string, unknown> } | undefined)
        ?.metadata?.analysisProvider,
    ).toMatchObject({ posts: "instagram_graph_api:connected_user_media" });
  });

  it("falls back to Firecrawl when the connected Instagram Graph API fails", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-12345678901234567890");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-12345678901234567890");
    vi.stubEnv("GEMINI_API_KEY", "gemini-key-12345678901234567890");
    vi.stubEnv("GOOGLE_API_KEY", "");
    vi.stubEnv("GOOGLE_CLOUD_PROJECT", "");
    vi.stubEnv("FIRECRAWL_API_KEY", "fc-1234567890");
    vi.stubEnv("FEATURE_ONBOARDING_INSTAGRAM_ANALYSIS", "true");
    resetServerEnvironmentCache();

    const jpeg = await sharp({
      create: {
        width: 24,
        height: 24,
        channels: 3,
        background: "#6F4E37",
      },
    })
      .jpeg()
      .toBuffer();
    const fetchMock = vi.fn(
      async (...args: [string | URL | Request, RequestInit?]) => {
        const [input] = args;
        const url = String(input);
        if (url.includes("api.firecrawl.dev")) {
          return firecrawlResponse([imagePost]);
        }
        if (url.includes("generativelanguage.googleapis.com")) {
          return geminiResponse(parsedAnalysis);
        }
        return new Response(jpeg, {
          status: 200,
          headers: { "content-type": "image/jpeg" },
        });
      },
    );
    vi.stubGlobal("fetch", fetchMock);
    vi.mocked(executeSocialTool).mockRejectedValue(
      new Error("Instagram returned 403: permission denied"),
    );

    const { database, upserts } = buildMockDatabase({
      socialConnections: [
        {
          id: "conn-1",
          workspace_id: "workspace-1",
          provider: "INSTAGRAM",
          status: "ACTIVE",
          account_external_id: "17841400000000000",
          account_name: "ha_noi",
          composio_connected_account_id: "ca-1",
        },
      ],
    });

    const summary = await analyseOnboardingInstagramVisuals({
      database,
      brandId: "brand-1",
      workspaceId: "workspace-1",
    });

    expect(summary).toMatchObject({ postsAnalysed: 1, visionAnalysed: 1 });
    expect(
      fetchMock.mock.calls.some(([url]) =>
        String(url).includes("api.firecrawl.dev"),
      ),
    ).toBe(true);
    const postUpsert = upserts.find(
      (entry) => entry.table === "brand_sources" && Array.isArray(entry.rows),
    );
    expect(
      (postUpsert?.rows as Array<{ metadata?: Record<string, unknown> }>)[0]
        ?.metadata,
    ).toMatchObject({ source: "firecrawl_alexandria" });
    const profileUpsert = upserts.find(
      (entry) => entry.table === "brand_sources" && !Array.isArray(entry.rows),
    );
    expect(
      (profileUpsert?.rows as { metadata?: Record<string, unknown> } | undefined)
        ?.metadata?.analysisProvider,
    ).toMatchObject({
      posts: "firecrawl_alexandria:scrapecreators/instagram/user-posts",
    });
    expect(warnSpy).toHaveBeenCalled();
  });

  it("falls back to Vertex AI when the Gemini API key returns a billing error", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-12345678901234567890");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-12345678901234567890");
    vi.stubEnv("GEMINI_API_KEY", "gemini-key-12345678901234567890");
    vi.stubEnv("GOOGLE_API_KEY", "vertex-key-12345678901234567890");
    vi.stubEnv("GOOGLE_CLOUD_PROJECT", "my-project-123");
    vi.stubEnv("GOOGLE_CLOUD_LOCATION", "global");
    vi.stubEnv("FIRECRAWL_API_KEY", "fc-1234567890");
    vi.stubEnv("FEATURE_ONBOARDING_INSTAGRAM_ANALYSIS", "true");
    resetServerEnvironmentCache();

    const jpeg = await sharp({
      create: {
        width: 24,
        height: 24,
        channels: 3,
        background: "#6F4E37",
      },
    })
      .jpeg()
      .toBuffer();
    const fetchMock = vi.fn(
      async (...args: [string | URL | Request, RequestInit?]) => {
        const [input] = args;
        const url = String(input);
        if (url.includes("api.firecrawl.dev")) {
          return firecrawlResponse([imagePost]);
        }
        if (url.includes("generativelanguage.googleapis.com")) {
          return new Response(
            JSON.stringify({
              error: {
                code: 402,
                status: "RESOURCE_EXHAUSTED",
                message: "Your prepayment credits are depleted.",
              },
            }),
            { status: 402, headers: { "content-type": "application/json" } },
          );
        }
        if (url.includes("aiplatform.googleapis.com")) {
          return geminiResponse(parsedAnalysis);
        }
        return new Response(jpeg, {
          status: 200,
          headers: { "content-type": "image/jpeg" },
        });
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const { database, upserts } = buildMockDatabase();
    const summary = await analyseOnboardingInstagramVisuals({
      database,
      brandId: "brand-1",
      workspaceId: "workspace-1",
    });

    expect(summary).toMatchObject({
      postsAnalysed: 1,
      visionAnalysed: 1,
      palette: expect.arrayContaining(["#6F4E37", "#F4EDE4"]),
    });
    const studioCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes("generativelanguage.googleapis.com"),
    );
    const vertexCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes("aiplatform.googleapis.com"),
    );
    expect(studioCalls).toHaveLength(1);
    expect(vertexCalls).toHaveLength(1);
    expect(String(vertexCalls[0]?.[0])).toContain(
      "/projects/my-project-123/locations/global/publishers/google/models/gemini-3.1-flash-lite:generateContent",
    );
    const vertexHeaders = (
      vertexCalls[0]?.[1] as RequestInit | undefined
    )?.headers as Record<string, string>;
    expect(vertexHeaders["x-goog-api-key"]).toBe(
      "vertex-key-12345678901234567890",
    );
    const profileUpsert = upserts.find(
      (entry) => entry.table === "brand_sources" && !Array.isArray(entry.rows),
    );
    expect(
      (profileUpsert?.rows as { metadata?: Record<string, unknown> } | undefined)
        ?.metadata?.analysisProvider,
    ).toMatchObject({ vision: "gemini_api_with_vertex_fallback" });
    expect(warnSpy).toHaveBeenCalled();
  });
});
