"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { StudioCategoryId, StudioTemplateKind } from "@/lib/studio/templates";

function slugify(value: string): string {
  const base = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || "custom-format";
}

function inferKindFromFormat(format: string | null | undefined): {
  kind: StudioTemplateKind;
  category: Exclude<StudioCategoryId, "all">;
} {
  const upper = (format ?? "").toUpperCase();
  if (upper.includes("REEL") || upper.includes("VIDEO")) {
    return { kind: "VIDEO_OVERLAY", category: "video_hooks" };
  }
  if (upper.includes("CAROUSEL") || upper.includes("SLIDE")) {
    return { kind: "SLIDESHOW", category: "photo_story" };
  }
  return { kind: "STATIC_AD", category: "static_ads" };
}

/**
 * Promotes a winning pattern from Instagram Inspiration directly into the
 * workspace's Studio template catalog so users can open and customize it
 * anytime at /app/studio/[slug].
 */
export async function savePatternToStudioTemplate(
  workspaceId: string,
  pattern: {
    id: string;
    title: string;
    summary: string;
    hookFormula?: string | null;
    format?: string | null;
    sourceUrl?: string | null;
  },
): Promise<{ success?: string; error?: string; slug?: string }> {
  try {
    const user = await requireUser();
    await requireWorkspaceAccess(user.id, workspaceId, [
      "OWNER",
      "ADMIN",
      "EDITOR",
    ]);

    const { kind, category } = inferKindFromFormat(pattern.format);
    const slug = `saved-${slugify(pattern.title)}-${pattern.id.slice(0, 6)}`;
    const database = createSupabaseAdminClient();

    const { error } = await database.from("studio_templates").upsert(
      {
        workspace_id: workspaceId,
        created_by_user_id: user.id,
        slug,
        kind,
        category,
        name: pattern.title.trim().slice(0, 80),
        short_label: pattern.title.trim().slice(0, 22),
        tagline:
          pattern.summary.trim().slice(0, 180) ||
          "Saved from Instagram Inspiration.",
        hook_formula:
          pattern.hookFormula?.trim().slice(0, 240) ||
          pattern.title.trim().slice(0, 160),
        default_platform: kind === "STATIC_AD" ? "INSTAGRAM" : "TIKTOK",
        source_reference_url: pattern.sourceUrl ?? null,
        is_featured: false,
        is_active: true,
        sort_order: 5,
        config_json: {
          sourcePatternId: pattern.id,
          sampleOverlayText:
            pattern.hookFormula?.trim() || pattern.title.trim(),
        },
        updated_at: new Date().toISOString(),
      },
      { onConflict: "workspace_id,slug" },
    );

    if (error) {
      return {
        error:
          "Could not save to Studio yet. Apply the latest database migration first.",
      };
    }

    revalidatePath("/app/studio");
    revalidatePath("/app/inspiration");
    return {
      success: "Saved to Studio — open it anytime from your Studio tab.",
      slug,
    };
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? error.message
          : "Unable to save format to Studio.",
    };
  }
}
