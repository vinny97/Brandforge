import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  creativeVisualSettingsSchema,
  defaultCreativeVisualSettings,
  parseCreativeVisualSettingsRow,
  resolveSlideshowGenerationSettings,
} from "@/lib/creatives/settings";

const migration = readFileSync(
  "supabase/migrations/202608010008_slideshow_visual_preferences.sql",
  "utf8",
);
const settingsUi = readFileSync(
  "components/settings/slideshow-visual-settings-form.tsx",
  "utf8",
);
const action = readFileSync("app/actions/creative-settings.ts", "utf8");

describe("slideshow visual settings", () => {
  it("defaults to balanced with stock on and AI off", () => {
    expect(defaultCreativeVisualSettings).toEqual({
      slideshowVisualPreference: "balanced",
      allowStockSupportingImages: true,
      allowAiSupportingImages: false,
    });
    expect(parseCreativeVisualSettingsRow(null)).toEqual(
      defaultCreativeVisualSettings,
    );
    expect(migration).toContain(
      "slideshow_visual_preference text not null default 'balanced'",
    );
    expect(migration).toContain(
      "allow_ai_supporting_images boolean not null default false",
    );
  });

  it("strictly validates the three supported preferences", () => {
    expect(
      creativeVisualSettingsSchema.safeParse({
        slideshowVisualPreference: "real_assets",
        allowStockSupportingImages: false,
        allowAiSupportingImages: false,
      }).success,
    ).toBe(true);
    expect(
      creativeVisualSettingsSchema.safeParse({
        slideshowVisualPreference: "stock_and_ai",
        allowStockSupportingImages: true,
        allowAiSupportingImages: true,
      }).success,
    ).toBe(false);
  });

  it("resolves a per-post override without changing AI or stock permission", () => {
    expect(
      resolveSlideshowGenerationSettings({
        workspace: defaultCreativeVisualSettings,
        override: "general_images",
      }),
    ).toEqual({
      preferenceSource: "post_override",
      requestedPreference: "general_images",
      effectivePreference: "general_images",
      stockAllowed: true,
      aiAllowed: false,
    });
  });

  it("ships the required customer copy, separate permissions and audit event", () => {
    expect(settingsUi).toContain("Slideshow image style");
    expect(settingsUi).toContain("Mostly my real business images");
    expect(settingsUi).toContain("A balanced mix");
    expect(settingsUi).toContain("Recommended");
    expect(settingsUi).toContain("Mostly general supporting images");
    expect(settingsUi).toContain("Use licensed supporting images");
    expect(settingsUi).toContain("Allow AI-generated supporting images");
    expect(action).toContain("slideshow.visual_preference_saved");
    expect(action).toContain("existingPostsRegenerated: false");
  });
});
