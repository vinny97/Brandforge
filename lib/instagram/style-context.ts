import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  instagramContentIdeaHints,
  instagramStylePromptInstruction,
  type InstagramStyleSummary,
} from "@/lib/onboarding/instagram-visual-analysis";

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function isStyleSummary(value: unknown): value is InstagramStyleSummary {
  const summary = record(value);
  return (
    typeof summary.visualMix === "string" &&
    typeof summary.captionStyle === "string" &&
    typeof summary.postsAnalysed === "number"
  );
}

/**
 * Reads the latest Instagram visual style summary for a brand, preferring the
 * VISUAL fingerprint but falling back to the SOCIAL_PROFILE brand source.
 */
export async function loadInstagramStyleSummary(
  database: SupabaseClient,
  brandId: string,
): Promise<InstagramStyleSummary | null> {
  try {
    const { data: fingerprint } = await database
      .from("brand_fingerprints")
      .select("data")
      .eq("brand_id", brandId)
      .eq("fingerprint_type", "VISUAL")
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();
    const candidate = record(record(fingerprint?.data).instagramStyle);
    if (isStyleSummary(candidate)) return candidate;
  } catch {
    // Fall through to brand_sources.
  }
  try {
    const { data: source } = await database
      .from("brand_sources")
      .select("metadata")
      .eq("brand_id", brandId)
      .eq("source_type", "SOCIAL_PROFILE")
      .ilike("source_url", "%instagram.com%")
      .order("fetched_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const candidate = record(record(source?.metadata).onboardingVisualAnalysis);
    if (isStyleSummary(candidate)) return candidate;
  } catch {
    // Style context is best-effort.
  }
  return null;
}

export async function loadInstagramStyleInstruction(
  database: SupabaseClient,
  brandId: string,
): Promise<string> {
  const summary = await loadInstagramStyleSummary(database, brandId);
  return summary ? instagramStylePromptInstruction(summary) : "";
}

export async function loadInstagramContentIdeas(
  database: SupabaseClient,
  brandId: string,
): Promise<string[]> {
  const summary = await loadInstagramStyleSummary(database, brandId);
  return summary ? instagramContentIdeaHints(summary) : [];
}
