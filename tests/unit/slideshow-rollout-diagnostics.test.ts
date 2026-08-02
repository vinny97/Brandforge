import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");

describe("slideshow diagnostics and rollout", () => {
  it("enables customer preferences and per-post overrides by default", () => {
    const features = read("lib/config/features.ts");
    const environment = read(".env.example");
    expect(features).toContain(
      'process.env.SLIDESHOW_VISUAL_PREFERENCES_ENABLED !== "false"',
    );
    expect(features).toContain(
      'process.env.SLIDESHOW_PER_POST_VISUAL_OVERRIDE_ENABLED !== "false"',
    );
    expect(environment).toContain("SLIDESHOW_VISUAL_PREFERENCES_ENABLED=true");
    expect(environment).toContain(
      "SLIDESHOW_PER_POST_VISUAL_OVERRIDE_ENABLED=true",
    );
  });

  it("provides isolated admin simulation controls", () => {
    const action = read("app/actions/slideshow-testing.ts");
    const page = read("app/admin/testing/[testWorkspaceId]/page.tsx");
    const migration = read(
      "supabase/migrations/202608010015_slideshow_diagnostics_rollout.sql",
    );
    expect(action).toContain("requireInternalTestWorkspaceAccess");
    expect(action).toContain("slideshow_test_controls");
    expect(page).toContain("Simulate source conditions");
    expect(page).toContain("Source diagnostics");
    expect(migration).toContain("usage_events_slideshow_metrics_idx");
  });

  it("records the required plan, source, replacement and asset-request events", () => {
    const production = read(
      "lib/creatives/tiktok-slideshow/produce-slide-sources.ts",
    );
    const replacement = read("app/actions/slideshow-sources.ts");
    for (const event of [
      "slideshow.source_plan_created",
      "slideshow.real_asset_selected",
      "slideshow.website_asset_selected",
      "slideshow.stock_asset_selected",
      "slideshow.ai_asset_selected",
      "slideshow.structured_visual_selected",
      "slideshow.asset_request_shown",
    ])
      expect(production).toContain(event);
    expect(replacement).toContain("slideshow.source_replaced");
  });

  it("uses the shared carousel tables for licensed stock usage", () => {
    const migration = read(
      "supabase/migrations/202608010012_licensed_stock_assets.sql",
    );
    expect(migration).toContain("references public.creative_versions(id)");
    expect(migration).toContain("references public.carousel_slides(id)");
    expect(migration).not.toContain("public.tiktok_slideshows");
  });
});
