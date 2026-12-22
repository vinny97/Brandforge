import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateTikTokSlideshowStrategy } from "./validate-strategy";
import type { TikTokSlideshowStrategy } from "./types";

function legacySlideType(
  role: TikTokSlideshowStrategy["slides"][number]["role"],
) {
  if (role === "hook") return "HOOK";
  if (role === "proof") return "PROOF";
  if (role === "cta") return "CTA";
  return "CONTENT";
}

export async function persistTikTokSlideshowStrategy(input: {
  creativeVersionId: string;
  strategy: TikTokSlideshowStrategy;
}) {
  const strategy = validateTikTokSlideshowStrategy(input.strategy);
  const admin = createSupabaseAdminClient();
  const { error: versionError } = await admin
    .from("creative_versions")
    .update({
      multi_slide_config: {
        strategy,
        templateId: strategy.templateId ?? null,
        platformOutputFormat: "tiktok_slideshow",
        narrativeType: strategy.narrativeType,
        visualMode: strategy.visualMode,
        slideCount: strategy.slideCount,
        coverSlideIndex: strategy.coverSlideIndex,
        caption: strategy.caption,
        musicMode: strategy.musicMode,
        requiresApproval: strategy.requiresApproval,
        approvalReasons: strategy.approvalReasons,
      },
    })
    .eq("id", input.creativeVersionId);
  if (versionError) throw versionError;

  const { error: deleteError } = await admin
    .from("carousel_slides")
    .delete()
    .eq("creative_version_id", input.creativeVersionId);
  if (deleteError) throw deleteError;
  const { error: slidesError } = await admin.from("carousel_slides").insert(
    strategy.slides.map((slide) => ({
      creative_version_id: input.creativeVersionId,
      slide_number: slide.index + 1,
      slide_type: legacySlideType(slide.role),
      platform_output_format: "tiktok_slideshow",
      role: slide.role,
      headline: slide.message,
      visual_intent: slide.visualIntent,
      requested_source_types: slide.preferredSourceTypes,
      text_position: slide.textPosition,
      status: "draft",
      evidence_json: slide.requiredEvidence,
      layout_config: { copyConstraints: slide.copyConstraints },
      metadata: {
        creativeFormat: slide.creativeFormat,
        kicker: slide.kicker ?? null,
        supportingCopy: slide.supportingCopy ?? null,
        templateId: strategy.templateId ?? null,
        visualMode: strategy.visualMode,
      },
    })),
  );
  if (slidesError) throw slidesError;
}
