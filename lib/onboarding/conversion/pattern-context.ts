import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

export type OnboardingPatternCue = {
  id: string;
  name: string;
  family: string | null;
  format: string | null;
  objective: string | null;
  hookFormula: string | null;
  source: "BRAND_MATCH" | "APPROVED_LIBRARY";
  matchScore?: number | null;
};

/**
 * Load abstract creative patterns for onboarding previews.
 * Prefer brand matches; fall back to approved library patterns.
 * Never returns ad copy to clone — only structural cues.
 */
export async function loadOnboardingPatternCues(
  database: SupabaseClient,
  brandId: string,
  limit = 3,
): Promise<OnboardingPatternCue[]> {
  const { data: matches } = await database
    .from("pattern_matches")
    .select(
      "match_score,creative_pattern_id,creative_patterns(id,name,family,format,objective,hook_formula,status)",
    )
    .eq("brand_id", brandId)
    .gt("match_score", 0)
    .order("match_score", { ascending: false })
    .limit(limit * 2);

  const fromMatches: OnboardingPatternCue[] = [];
  for (const row of matches ?? []) {
    const pattern = Array.isArray(row.creative_patterns)
      ? row.creative_patterns[0]
      : row.creative_patterns;
    if (!pattern || typeof pattern !== "object") continue;
    const record = pattern as Record<string, unknown>;
    if (record.status && record.status !== "APPROVED" && record.status !== "PROPOSED")
      continue;
    if (typeof record.id !== "string" || typeof record.name !== "string")
      continue;
    fromMatches.push({
      id: record.id,
      name: record.name,
      family: typeof record.family === "string" ? record.family : null,
      format: typeof record.format === "string" ? record.format : null,
      objective:
        typeof record.objective === "string" ? record.objective : null,
      hookFormula:
        typeof record.hook_formula === "string" ? record.hook_formula : null,
      source: "BRAND_MATCH",
      matchScore:
        typeof row.match_score === "number" ? row.match_score : null,
    });
  }
  if (fromMatches.length >= limit) return fromMatches.slice(0, limit);

  const { data: library } = await database
    .from("creative_patterns")
    .select("id,name,family,format,objective,hook_formula,status")
    .eq("status", "APPROVED")
    .order("quality_score", { ascending: false })
    .limit(limit);

  const used = new Set(fromMatches.map((item) => item.id));
  for (const pattern of library ?? []) {
    if (used.has(pattern.id)) continue;
    fromMatches.push({
      id: pattern.id,
      name: pattern.name,
      family: pattern.family ?? null,
      format: pattern.format ?? null,
      objective: pattern.objective ?? null,
      hookFormula: pattern.hook_formula ?? null,
      source: "APPROVED_LIBRARY",
    });
    if (fromMatches.length >= limit) break;
  }
  return fromMatches.slice(0, limit);
}

export function patternCuesToInstructions(cues: OnboardingPatternCue[]): string {
  if (!cues.length) {
    return "No competitor creative patterns available. Rely on website-backed business facts only. Do not invent social proof.";
  }
  const lines = cues.map((cue, index) => {
    const bits = [
      `${index + 1}. Pattern “${cue.name}”`,
      cue.family ? `family=${cue.family}` : null,
      cue.format ? `format=${cue.format}` : null,
      cue.objective ? `objective=${cue.objective}` : null,
      cue.hookFormula ? `hook structure=${cue.hookFormula}` : null,
      `source=${cue.source}`,
    ].filter(Boolean);
    return bits.join("; ");
  });
  return [
    "Adapt abstract creative strategy from these approved patterns only:",
    ...lines,
    "Create original copy and visuals for THIS business. Do not copy competitor ads, headlines, claims, or creative assets.",
  ].join(" ");
}
