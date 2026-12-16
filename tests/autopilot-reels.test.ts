import { describe, expect, it, vi, beforeEach } from "vitest";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const mockRenderReel = vi.fn();
const mockUpload = vi.fn();
const mockCreateSignedUrl = vi.fn();

vi.mock("@/lib/brandforge/video/factory", () => ({
  createVideoCreativeRenderer: () => ({
    renderReel: mockRenderReel,
  }),
}));

vi.mock("@/lib/storage/supabase", () => ({
  SupabaseAssetStorage: class {
    upload = mockUpload;
    createSignedUrl = mockCreateSignedUrl;
  },
}));

import {
  buildAutopilotReelBeats,
  isReelCapableProvider,
  resolveAutopilotReelComposition,
  resolveAutopilotReelsPerWeek,
  runAutopilotReelGeneration,
  selectReelSlotIndices,
} from "@/lib/brandforge/video/autopilot-reel-service";
import { buildReelInputFromScrapedBrand } from "@/lib/brandforge/video/scraped-reel-builder";

function createMockDatabase(overrides?: {
  project?: Record<string, unknown>;
  brand?: Record<string, unknown>;
  version?: Record<string, unknown> | null;
  assets?: Array<Record<string, unknown>>;
}) {
  const updates: Array<{ table: string; payload: unknown }> = [];
  const inserts: Array<{ table: string; payload: unknown }> = [];

  const db = {
    updates,
    inserts,
    from(table: string) {
      return {
        select() {
          const chain = {
            eq() {
              return chain;
            },
            in() {
              return chain;
            },
            like() {
              return chain;
            },
            order() {
              return chain;
            },
            limit() {
              return chain;
            },
            async single() {
              if (table === "creative_projects") {
                return {
                  data: overrides?.project ?? {
                    id: "proj-1",
                    workspace_id: "ws-1",
                    brand_id: "brand-1",
                    title: "Fresh Roast Special · Instagram",
                    objective: "Drive local visits",
                    offer: "Single-origin beans roasted weekly in Leeds.",
                    platform: "INSTAGRAM",
                    output_format: "INSTAGRAM_STORY",
                    creative_type: "SHORT_REEL",
                    current_version_id: "ver-1",
                  },
                  error: null,
                };
              }
              if (table === "brands") {
                return {
                  data: overrides?.brand ?? {
                    id: "brand-1",
                    name: "North Star Roasters",
                    short_description: "Independent coffee roastery in Leeds.",
                    default_call_to_action: "Visit us",
                    primary_colour: "#18181B",
                    secondary_colour: "#52525B",
                    accent_colour: "#EA5837",
                    dark_background_colour: "#18181B",
                    light_background_colour: "#FAF9F7",
                    heading_font: "Instrument Serif",
                    body_font: "Plus Jakarta Sans",
                    logo_asset_id: "logo-1",
                  },
                  error: null,
                };
              }
              return { data: null, error: null };
            },
            async maybeSingle() {
              if (table === "creative_versions") {
                return {
                  data:
                    overrides?.version === undefined
                      ? {
                          id: "ver-1",
                          headline: "Freshly roasted every Tuesday",
                          call_to_action: "Order beans",
                          caption:
                            "Small-batch Ethiopian and Colombian roasts. Ground to order for home espresso or filter. Pop in or order online.",
                          creative_brief: {
                            evidence: {
                              type: "PRODUCT",
                              topic: "Weekly small-batch roasts",
                            },
                            varietyAssignment: {
                              narrativeType: "product_showcase",
                            },
                          },
                          generation_metadata: { autopilotPlanId: "plan-1" },
                        }
                      : overrides.version,
                  error: null,
                };
              }
              if (table === "assets") {
                return {
                  data: { storage_path: "ws-1/brands/brand-1/logo.png" },
                  error: null,
                };
              }
              return { data: null, error: null };
            },
            then(resolve: (value: { data: unknown; error: null }) => void) {
              if (table === "assets") {
                resolve({
                  data: overrides?.assets ?? [
                    {
                      id: "asset-1",
                      storage_path: "ws-1/brands/brand-1/photo-1.jpg",
                      source: "WEBSITE_ASSET",
                      approval_status: "APPROVED",
                      eligibility_status: "READY_TO_USE",
                      is_preferred: true,
                      mime_type: "image/jpeg",
                    },
                    {
                      id: "asset-2",
                      storage_path: "ws-1/brands/brand-1/photo-2.jpg",
                      source: "WEBSITE",
                      approval_status: "PENDING",
                      eligibility_status: "NEEDS_REVIEW",
                      is_preferred: false,
                      mime_type: "image/jpeg",
                    },
                  ],
                  error: null,
                });
              } else {
                resolve({ data: [], error: null });
              }
            },
          };
          return chain;
        },
        async insert(payload: unknown) {
          inserts.push({ table, payload });
          return { error: null };
        },
        update(payload: unknown) {
          updates.push({ table, payload });
          return {
            async eq() {
              return { error: null };
            },
          };
        },
      };
    },
  };

  return db;
}

describe("Autopilot Reels planning & generation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("resolves reelsPerWeek defaults and clamps to postsPerWeek and max 3", () => {
    expect(resolveAutopilotReelsPerWeek({ postsPerWeek: 1 })).toBe(0);
    expect(resolveAutopilotReelsPerWeek({ postsPerWeek: 3 })).toBe(1);
    expect(
      resolveAutopilotReelsPerWeek({
        postsPerWeek: 4,
        contentPreferences: { reelsPerWeek: 2 },
      }),
    ).toBe(2);
    expect(
      resolveAutopilotReelsPerWeek({
        postsPerWeek: 2,
        contentPreferences: { reelsPerWeek: 3 },
      }),
    ).toBe(2);
    expect(
      resolveAutopilotReelsPerWeek({
        postsPerWeek: 5,
        contentPreferences: { reelsPerWeek: 0 },
      }),
    ).toBe(0);
  });

  it("distributes reel slots evenly across weekly slots", () => {
    expect([...selectReelSlotIndices({ totalNewSlots: 3, reelsToSchedule: 1 })]).toEqual([1]);
    expect([...selectReelSlotIndices({ totalNewSlots: 4, reelsToSchedule: 2 })]).toEqual([1, 3]);
    expect([...selectReelSlotIndices({ totalNewSlots: 5, reelsToSchedule: 0 })]).toEqual([]);
  });

  it("identifies reel-capable providers", () => {
    expect(isReelCapableProvider("INSTAGRAM")).toBe(true);
    expect(isReelCapableProvider("TIKTOK")).toBe(true);
    expect(isReelCapableProvider("YOUTUBE")).toBe(true);
    expect(isReelCapableProvider("FACEBOOK")).toBe(true);
    expect(isReelCapableProvider("LINKEDIN")).toBe(false);
    expect(isReelCapableProvider("TWITTER")).toBe(false);
  });

  it("builds valid ReelInput beats from Autopilot copy and scraped photos", () => {
    const { beats, callToAction } = buildAutopilotReelBeats({
      brandName: "North Star Roasters",
      headline: "Freshly roasted every Tuesday",
      caption:
        "Small-batch Ethiopian and Colombian roasts. Ground to order for home espresso or filter. Pop in or order online.",
      topic: "Weekly small-batch roasts",
      callToAction: "Order beans",
    });

    expect(beats).toHaveLength(3);
    expect(callToAction).toBe("Order beans");
    expect(
      resolveAutopilotReelComposition({
        evidenceType: "SERVICE",
        narrativeType: "process",
      }),
    ).toBe("service_spotlight");

    const reelInput = buildReelInputFromScrapedBrand({
      brandName: "North Star Roasters",
      scrapedImageUrls: [
        "https://cdn.example.com/photo-1.jpg",
        "https://cdn.example.com/photo-2.jpg",
      ],
      beats,
      callToAction,
    });
    expect(reelInput.scenes).toHaveLength(3);
    expect(reelInput.scenes[0]?.imageUrl).toBe("https://cdn.example.com/photo-1.jpg");
    expect(reelInput.scenes[1]?.imageUrl).toBe("https://cdn.example.com/photo-2.jpg");
  });

  it("renders a HyperFrames reel in worker, uploads MP4, and marks project READY", async () => {
    const tempMp4 = join(tmpdir(), `autopilot-reel-test-${Date.now()}.mp4`);
    await writeFile(tempMp4, Buffer.from("fake-mp4-bytes"));

    mockCreateSignedUrl.mockImplementation(async ({ path }: { path: string }) =>
      `https://storage.example.com/${path}`,
    );
    mockRenderReel.mockResolvedValue({
      path: tempMp4,
      mimeType: "video/mp4",
      width: 1080,
      height: 1920,
      durationFrames: 315,
      fps: 30,
    });
    mockUpload.mockResolvedValue({
      bucket: "brandforge-assets",
      path: "ws-1/brands/brand-1/projects/proj-1/final.mp4",
    });

    const db = createMockDatabase();
    const result = await runAutopilotReelGeneration({
      database: db as never,
      projectId: "proj-1",
      userId: "user-1",
      jobId: "job-1",
    });

    expect(mockRenderReel).toHaveBeenCalledTimes(1);
    const passedInput = mockRenderReel.mock.calls[0]?.[0];
    expect(passedInput.brand.name).toBe("North Star Roasters");
    expect(passedInput.brand.logoUrl).toBe(
      "https://storage.example.com/ws-1/brands/brand-1/logo.png",
    );
    expect(passedInput.scenes).toHaveLength(3);
    expect(passedInput.scenes[0]?.imageUrl).toBe(
      "https://storage.example.com/ws-1/brands/brand-1/photo-1.jpg",
    );

    expect(mockUpload).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId: "ws-1",
        brandId: "brand-1",
        projectId: "proj-1",
        kind: "final",
        mimeType: "video/mp4",
      }),
    );

    expect(db.inserts.some((i) => i.table === "assets")).toBe(true);
    expect(
      db.updates.some(
        (u) =>
          u.table === "creative_versions" &&
          (u.payload as { generation_provider?: string }).generation_provider === "hyperframes",
      ),
    ).toBe(true);
    expect(
      db.updates.some(
        (u) =>
          u.table === "creative_projects" &&
          (u.payload as { status?: string }).status === "READY",
      ),
    ).toBe(true);
    expect(result.renderEngine).toBe("hyperframes");
    expect(result.scrapedImageCount).toBe(2);
  });
});
