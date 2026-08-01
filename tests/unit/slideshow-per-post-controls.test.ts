import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");

describe("slideshow per-post controls", () => {
  it("stores a validated per-slideshow override", () => {
    const migration = read(
      "supabase/migrations/202608010014_slideshow_per_post_controls.sql",
    );
    expect(migration).toContain("visual_preference_override");
    expect(migration).toContain("slideshow_visual_override");
    expect(migration).toContain("source_preference_override");
    expect(migration).toContain(
      "'workspace_default','real_assets','balanced','general_images'",
    );
  });

  it("exposes customer-friendly source choices and slide source badges", () => {
    const dialog = read("components/quick-create/quick-create-dialog.tsx");
    expect(dialog).toContain("Image source");
    expect(dialog).toContain("Follow workspace preference");
    expect(dialog).toContain("Real business images only");
    expect(dialog).toContain("General supporting images");
    expect(dialog).toContain("Slide sources");
    expect(dialog).toContain("Replace a source");
  });

  it("copies the proposal override to the generated project", () => {
    const generation = read("lib/quick-create/generation-service.ts");
    expect(generation).toContain("proposal.visual_preference_override");
    expect(generation).toContain("slideshow_visual_override");
  });

  it("lets a customer rerun one slide through the evidence-aware resolver", () => {
    const action = read("app/actions/slideshow-sources.ts");
    const production = read(
      "lib/creatives/tiktok-slideshow/produce-slide-sources.ts",
    );
    const controls = read("components/projects/slideshow-source-controls.tsx");
    expect(action).toContain("regenerateTikTokSlideshowSlideSource");
    expect(action).toContain("slideshow.source_replaced");
    expect(production).toContain("slideSourcePreference");
    expect(controls).toContain("Choose the source for each slide");
    expect(controls).toContain("Product proof still requires");
  });
});
