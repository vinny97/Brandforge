import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Canonical conversion-funnel event names for onboarding analytics.
 * Failures must never break the customer path.
 */
export const conversionFunnelEvents = {
  ANONYMOUS_QUICK_SCAN_STARTED: "conversion.anonymous_quick_scan_started",
  ANONYMOUS_QUICK_SCAN_COMPLETED: "conversion.anonymous_quick_scan_completed",
  ANONYMOUS_QUICK_SCAN_FAILED: "conversion.anonymous_quick_scan_failed",
  SESSION_CLAIMED: "conversion.session_claimed",
  CORE_CONFIRMED: "conversion.core_confirmed",
  PREFERENCES_SAVED: "conversion.preferences_saved",
  DEEP_SCAN_QUEUED: "conversion.deep_scan_queued",
  CONTENT_PLAN_CREATED: "conversion.content_plan_created",
  PREVIEW_GENERATION_STARTED: "conversion.preview_generation_started",
  PREVIEW_READY: "conversion.preview_ready",
  PREVIEW_REPLACEMENT_QUEUED: "conversion.preview_replacement_queued",
  UPGRADE_CTA_CLICKED: "conversion.upgrade_cta_clicked",
  AWAITING_UPGRADE: "conversion.awaiting_upgrade",
  CHANNELS_VIEWED: "conversion.channels_viewed",
  ACTIVATION_CALENDAR_SEEDED: "conversion.activation_calendar_seeded",
  CONTENT_UNLOCKED: "conversion.content_unlocked",
  COMPETITORS_CONFIRMED: "conversion.competitors_confirmed",
  COMPETITORS_SKIPPED: "conversion.competitors_skipped",
} as const;

export type ConversionFunnelEvent =
  (typeof conversionFunnelEvents)[keyof typeof conversionFunnelEvents];

export async function recordConversionFunnelEvent(
  database: SupabaseClient,
  input: {
    workspaceId?: string | null;
    brandId?: string | null;
    eventName: ConversionFunnelEvent | string;
    metadata?: Record<string, unknown>;
  },
) {
  try {
    // workspace_id may be required by schema — skip if missing for pre-signup.
    if (!input.workspaceId) return;
    await database.from("onboarding_analytics_events").insert({
      workspace_id: input.workspaceId,
      brand_id: input.brandId ?? null,
      event_name: input.eventName,
      metadata: input.metadata ?? {},
    });
  } catch {
    // never break generation / onboarding
  }
}
