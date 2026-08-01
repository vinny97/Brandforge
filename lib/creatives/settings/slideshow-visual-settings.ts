import { z } from "zod";

export const slideshowVisualPreferences = [
  "real_assets",
  "balanced",
  "general_images",
] as const;
export type SlideshowVisualPreference =
  (typeof slideshowVisualPreferences)[number];

export const slideshowVisualPreferenceOverrides = [
  "workspace_default",
  ...slideshowVisualPreferences,
] as const;
export type SlideshowVisualPreferenceOverride =
  (typeof slideshowVisualPreferenceOverrides)[number];

export const creativeVisualSettingsSchema = z.strictObject({
  slideshowVisualPreference: z.enum(slideshowVisualPreferences),
  allowStockSupportingImages: z.boolean(),
  allowAiSupportingImages: z.boolean(),
});

export type CreativeVisualSettings = z.infer<
  typeof creativeVisualSettingsSchema
>;

export const defaultCreativeVisualSettings: CreativeVisualSettings = {
  slideshowVisualPreference: "balanced",
  allowStockSupportingImages: true,
  allowAiSupportingImages: false,
};

export type SlideshowGenerationSettings = {
  preferenceSource: "workspace" | "post_override";
  requestedPreference: SlideshowVisualPreference;
  effectivePreference: SlideshowVisualPreference;
  stockAllowed: boolean;
  aiAllowed: boolean;
};

export function parseCreativeVisualSettingsRow(
  row:
    | {
        slideshow_visual_preference?: unknown;
        allow_stock_supporting_images?: unknown;
        allow_ai_supporting_images?: unknown;
      }
    | null
    | undefined,
) {
  return creativeVisualSettingsSchema.parse({
    slideshowVisualPreference:
      row?.slideshow_visual_preference ??
      defaultCreativeVisualSettings.slideshowVisualPreference,
    allowStockSupportingImages:
      row?.allow_stock_supporting_images ??
      defaultCreativeVisualSettings.allowStockSupportingImages,
    allowAiSupportingImages:
      row?.allow_ai_supporting_images ??
      defaultCreativeVisualSettings.allowAiSupportingImages,
  });
}

export function resolveSlideshowGenerationSettings(input: {
  workspace: CreativeVisualSettings;
  override?: SlideshowVisualPreferenceOverride;
}): SlideshowGenerationSettings {
  const override = input.override ?? "workspace_default";
  const effectivePreference =
    override === "workspace_default"
      ? input.workspace.slideshowVisualPreference
      : override;
  return {
    preferenceSource:
      override === "workspace_default" ? "workspace" : "post_override",
    requestedPreference: effectivePreference,
    effectivePreference,
    stockAllowed: input.workspace.allowStockSupportingImages,
    aiAllowed: input.workspace.allowAiSupportingImages,
  };
}
