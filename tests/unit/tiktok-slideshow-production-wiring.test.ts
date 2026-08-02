import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");

describe("customer TikTok slideshow production wiring", () => {
  it("offers slideshow as a live master-creator format", () => {
    const types = read("components/quick-create/quick-create-types.ts");
    const dialog = read("components/quick-create/quick-create-dialog.tsx");
    const action = read("app/actions/quick-create.ts");
    expect(types).toContain('"SLIDESHOW"');
    expect(dialog).toContain("A vertical TikTok photo-mode story.");
    expect(action).toContain('requested_format: "SLIDESHOW"');
    expect(action).toContain('platform: "TIKTOK"');
  });

  it("creates a TikTok project and routes its first generation through the resolver", () => {
    const quickCreate = read("lib/quick-create/generation-service.ts");
    const generation = read("lib/creatives/generation-service.ts");
    const production = read("lib/creatives/tiktok-slideshow/production.ts");
    expect(quickCreate).toContain('"TIKTOK_SLIDESHOW"');
    expect(quickCreate).toContain('"tiktok_slideshow"');
    expect(generation).toContain("produceInitialTikTokSlideshow");
    expect(production).toContain("persistTikTokSlideshowStrategy");
    expect(production).toContain("produceTikTokSlideshowSlideSources");
    expect(production).toContain('renderer: "tiktok-slideshow-v1"');
  });

  it("rerenders only the replaced slide and refreshes the version output set", () => {
    const action = read("app/actions/slideshow-sources.ts");
    const production = read("lib/creatives/tiktok-slideshow/production.ts");
    expect(action).toContain("rerenderTikTokSlideshowSlide");
    expect(production).toContain("replacement: true");
    expect(production).toContain("output_asset_ids: outputAssetIds");
    expect(production).toContain('.eq("workspace_id", input.workspaceId)');
    expect(production).toContain('.eq("brand_id", input.brandId)');
  });
});
