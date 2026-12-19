import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { isContentSeasonalIntelligenceEnabled } from "@/lib/config/features";
import { loadAdaptiveIdeasContext } from "@/lib/ideas/ideas-service";
import type { AdaptiveIdeasContext } from "@/lib/ideas/adaptive-context";

/**
 * Pure composition of the backend business-intelligence triggers into a single
 * generation-prompt instruction. Kept separate from the loader so it can be
 * unit-tested and reused by other planners.
 */
export function buildTimelyContextInstruction(
  context: AdaptiveIdeasContext,
): string | null {
  const seasonal = context.seasonalTriggers.slice(0, 2);
  const sports = context.sportsTriggers.slice(0, 2);
  const weather = context.weatherTriggers.slice(0, 1);
  const triggers = [...seasonal, ...sports, ...weather];
  const grounding = context.groundingRules.slice(0, 5);
  const learning = context.learningGuidance.slice(0, 2);
  if (!triggers.length && !grounding.length && !learning.length) return null;

  const parts: string[] = [];
  if (triggers.length) {
    parts.push(
      `Timely angles from BrandForge business intelligence (use only where they genuinely fit the verified evidence): ${triggers.join(" ")}`,
    );
  }
  if (grounding.length) {
    parts.push(`Business grounding rules: ${grounding.join(" ")}`);
  }
  if (learning.length) {
    parts.push(`Owner preference learning: ${learning.join(" ")}`);
  }
  parts.push(
    "Never present a timely angle as a confirmed menu item, price, offer, fixture, or event unless the supplied evidence confirms it; frame unverified seasonal ideas as ideas.",
  );
  return parts.join(" ");
}

/**
 * Loads the adaptive business-intelligence context for a brand and renders it
 * as a prompt instruction. Fails safe: when the feature flag is off, the
 * context cannot be loaded, or nothing meaningful is available, returns null
 * and the caller proceeds with its normal evidence-only prompt.
 */
export async function loadTimelyContextInstruction(input: {
  database: SupabaseClient;
  workspaceId: string;
  brandId: string;
  now?: Date;
}): Promise<string | null> {
  if (!isContentSeasonalIntelligenceEnabled()) return null;
  try {
    const context = await loadAdaptiveIdeasContext({
      database: input.database,
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      now: input.now,
    });
    return buildTimelyContextInstruction(context);
  } catch (error) {
    console.warn("Timely context unavailable; planning without it", {
      brandId: input.brandId,
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}