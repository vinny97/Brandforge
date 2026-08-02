"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { regenerateTikTokSlideshowSlideSource } from "@/lib/creatives/tiktok-slideshow/produce-slide-sources";
import { rerenderTikTokSlideshowSlide } from "@/lib/creatives/tiktok-slideshow/production";
import { tikTokSlideshowStrategySchema } from "@/lib/creatives/tiktok-slideshow/schema";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const replaceSlideSourceSchema = z.object({
  projectId: z.string().uuid(),
  creativeVersionId: z.string().uuid(),
  slideId: z.string().uuid(),
  sourcePreference: z.enum([
    "automatic",
    "real_asset",
    "website",
    "screenshot",
    "stock",
    "structured",
    "ai",
  ]),
});

const visualPreferenceOverrideSchema = z.enum([
  "workspace_default",
  "real_assets",
  "balanced",
  "general_images",
]);

export async function replaceSlideshowSlideSource(
  projectId: string,
  creativeVersionId: string,
  slideId: string,
  formData: FormData,
) {
  const input = replaceSlideSourceSchema.parse({
    projectId,
    creativeVersionId,
    slideId,
    sourcePreference: formData.get("sourcePreference"),
  });
  const user = await requireUser();
  const database = createSupabaseAdminClient();
  const [
    { data: project, error: projectError },
    { data: version, error: versionError },
  ] = await Promise.all([
    database
      .from("creative_projects")
      .select(
        "id,workspace_id,brand_id,creative_type,slideshow_visual_override",
      )
      .eq("id", input.projectId)
      .maybeSingle(),
    database
      .from("creative_versions")
      .select("id,project_id,multi_slide_config")
      .eq("id", input.creativeVersionId)
      .eq("project_id", input.projectId)
      .maybeSingle(),
  ]);
  if (projectError) throw projectError;
  if (versionError) throw versionError;
  if (!project || !version || project.creative_type !== "TIKTOK_SLIDESHOW")
    throw new Error("This slideshow is no longer available.");
  await requireWorkspaceAccess(user.id, project.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const config = version.multi_slide_config as Record<string, unknown>;
  const strategy = tikTokSlideshowStrategySchema.parse(config.strategy);
  const [
    { data: slide, error: slideError },
    { data: creativeStrategy, error: strategyError },
  ] = await Promise.all([
    database
      .from("carousel_slides")
      .select("id,slide_number")
      .eq("id", input.slideId)
      .eq("creative_version_id", version.id)
      .maybeSingle(),
    database
      .from("creative_strategies")
      .select("id")
      .eq("project_id", project.id)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (slideError) throw slideError;
  if (strategyError) throw strategyError;
  if (!slide || !creativeStrategy)
    throw new Error("BrandForge could not find this slide's source plan.");
  const update = await database
    .from("carousel_slides")
    .update({
      source_preference_override: input.sourcePreference,
      status: "source_pending",
    })
    .eq("id", slide.id)
    .eq("creative_version_id", version.id);
  if (update.error) throw update.error;
  await regenerateTikTokSlideshowSlideSource({
    workspaceId: project.workspace_id,
    brandId: project.brand_id,
    projectId: project.id,
    creativeVersionId: version.id,
    creativeStrategyId: creativeStrategy.id,
    strategy,
    userId: user.id,
    idempotencyKey: `slide-source-replacement:${slide.id}:${randomUUID()}`,
    slideIndex: slide.slide_number - 1,
    visualPreferenceOverride: visualPreferenceOverrideSchema.parse(
      project.slideshow_visual_override ?? "workspace_default",
    ),
    slideSourcePreference: input.sourcePreference,
  });
  await rerenderTikTokSlideshowSlide({
    workspaceId: project.workspace_id,
    brandId: project.brand_id,
    projectId: project.id,
    creativeVersionId: version.id,
    slideNumber: slide.slide_number,
  });
  const event = await database.from("usage_events").insert({
    workspace_id: project.workspace_id,
    user_id: user.id,
    project_id: project.id,
    event_type: "slideshow.source_replaced",
    quantity: 1,
    metadata: {
      creative_version_id: version.id,
      slide_id: slide.id,
      slide_number: slide.slide_number,
      requested_source: input.sourcePreference,
    },
  });
  if (event.error) throw event.error;
  revalidatePath(`/app/projects/${project.id}`);
}
