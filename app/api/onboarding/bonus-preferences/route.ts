import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bonusSchema = z.object({
  brandId: z.string().uuid(),
  brandVoice: z.string().trim().max(120).optional(),
  postingFrequency: z.string().trim().max(60).optional(),
  contentPriorities: z.array(z.string().trim().max(60)).max(6).optional(),
  prohibitedWords: z.array(z.string().trim().max(60)).max(15).optional(),
  defaultCta: z.string().trim().max(80).optional(),
});

/**
 * Persists additional onboarding context (voice, posting cadence, platform/content
 * priorities, guardrails, default CTA) while posts are generated in the background.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const raw = await request.json().catch(() => null);
    const parsed = bonusSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid preference payload." },
        { status: 400 },
      );
    }

    const {
      brandId,
      brandVoice,
      postingFrequency,
      contentPriorities,
      prohibitedWords,
      defaultCta,
    } = parsed.data;

    const admin = createSupabaseAdminClient();
    const { data: brand, error } = await admin
      .from("brands")
      .select("id,workspace_id")
      .eq("id", brandId)
      .maybeSingle();
    if (error || !brand) {
      return NextResponse.json(
        { ok: false, error: "Brand not found." },
        { status: 404 },
      );
    }

    await requireWorkspaceAccess(user.id, brand.workspace_id, [
      "OWNER",
      "ADMIN",
      "EDITOR",
    ]);

    const brandPatch: Record<string, unknown> = {};
    if (brandVoice) brandPatch.brand_voice = brandVoice;
    if (defaultCta) brandPatch.default_call_to_action = defaultCta;
    if (prohibitedWords) {
      brandPatch.prohibited_words = prohibitedWords.filter(Boolean);
    }

    if (Object.keys(brandPatch).length > 0) {
      await admin.from("brands").update(brandPatch).eq("id", brandId);
    }

    const onboardingPatch: Record<string, unknown> = {};
    if (postingFrequency) {
      onboardingPatch.posting_frequency_preference = postingFrequency;
    }
    if (contentPriorities && contentPriorities.length > 0) {
      onboardingPatch.content_priority_preferences = contentPriorities;
    }

    if (Object.keys(onboardingPatch).length > 0) {
      await admin
        .from("workspace_onboarding")
        .update(onboardingPatch)
        .eq("workspace_id", brand.workspace_id);
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.warn("Bonus preferences route error", {
      reason: error instanceof Error ? error.message : "UNKNOWN",
    });
    return NextResponse.json(
      { ok: false, error: "Could not save preferences." },
      { status: 500 },
    );
  }
}
