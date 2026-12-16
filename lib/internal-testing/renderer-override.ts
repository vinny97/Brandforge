import "server-only";

import { z } from "zod";

import { getInternalTestWorkspaceForWorkspace } from "@/lib/internal-testing/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const CREATIVE_RENDERER_OVERRIDE_MODES = [
  "auto",
  "stored_layered",
  "playwright_html",
  "imejis",
  "ai_image",
] as const;

export type CreativeRendererOverrideMode =
  (typeof CREATIVE_RENDERER_OVERRIDE_MODES)[number];

export const creativeRendererOverrideSchema = z.object({
  mode: z.enum(CREATIVE_RENDERER_OVERRIDE_MODES).default("auto"),
  storedTemplateKey: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .optional(),
  imejisDesignId: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .optional(),
});

export type CreativeRendererOverride = z.infer<
  typeof creativeRendererOverrideSchema
>;

export const DEFAULT_CREATIVE_RENDERER_OVERRIDE: CreativeRendererOverride = {
  mode: "auto",
};

export function parseCreativeRendererOverride(
  raw: unknown,
): CreativeRendererOverride {
  if (!raw || typeof raw !== "object") {
    return DEFAULT_CREATIVE_RENDERER_OVERRIDE;
  }
  const parsed = creativeRendererOverrideSchema.safeParse(raw);
  if (!parsed.success) {
    return DEFAULT_CREATIVE_RENDERER_OVERRIDE;
  }
  return parsed.data;
}

/**
 * Strict admin-only lookup for workspace creative renderer overrides.
 * Checks `internal_test_workspaces` first and always returns `{ mode: "auto" }`
 * for all external customer workspaces.
 */
export async function getWorkspaceCreativeRendererOverride(
  workspaceId: string,
): Promise<CreativeRendererOverride> {
  const testWorkspace = await getInternalTestWorkspaceForWorkspace(workspaceId);
  if (
    !testWorkspace ||
    !testWorkspace.publishing_disabled ||
    testWorkspace.billing_mode !== "INTERNAL_TEST"
  ) {
    return DEFAULT_CREATIVE_RENDERER_OVERRIDE;
  }

  const { data, error } = await createSupabaseAdminClient()
    .from("workspace_settings")
    .select("slideshow_test_controls")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (error) throw error;

  const controls =
    data?.slideshow_test_controls &&
    typeof data.slideshow_test_controls === "object"
      ? (data.slideshow_test_controls as Record<string, unknown>)
      : null;

  return parseCreativeRendererOverride(controls?.creativeRendererOverride);
}
