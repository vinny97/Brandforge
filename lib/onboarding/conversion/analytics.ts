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

/**
 * Allowed `onboarding_analytics_events.event_name` values from the original
 * check constraint. Newer funnel names are mapped onto these so inserts never
 * fail with Postgres 23514 while still preserving the original in metadata.
 */
const allowedOnboardingAnalyticsEvents = new Set([
  "onboarding_started",
  "website_scan_started",
  "website_metadata_found",
  "logo_found",
  "brand_profile_created",
  "asset_candidates_found",
  "content_plan_created",
  "preview_generation_started",
  "preview_ready",
  "preview_post_viewed",
  "preview_post_approved",
  "preview_post_rejected",
  "locked_post_viewed",
  "upgrade_cta_viewed",
  "upgrade_cta_clicked",
  "checkout_started",
  "checkout_completed",
  "content_unlocked",
  "deep_scan_completed",
  "brand_profile_confirmed",
  "first_post_scheduled",
]);

const eventNameAliases: Record<string, string> = {
  preview_replacement_queued: "preview_generation_started",
  preview_patterns_attached: "preview_generation_started",
  activation_calendar_seeded: "content_unlocked",
  "conversion.anonymous_quick_scan_started": "website_scan_started",
  "conversion.anonymous_quick_scan_completed": "website_metadata_found",
  "conversion.anonymous_quick_scan_failed": "website_scan_started",
  "conversion.session_claimed": "onboarding_started",
  "conversion.core_confirmed": "brand_profile_confirmed",
  "conversion.preferences_saved": "brand_profile_confirmed",
  "conversion.deep_scan_queued": "website_scan_started",
  "conversion.content_plan_created": "content_plan_created",
  "conversion.preview_generation_started": "preview_generation_started",
  "conversion.preview_ready": "preview_ready",
  "conversion.preview_replacement_queued": "preview_generation_started",
  "conversion.upgrade_cta_clicked": "upgrade_cta_clicked",
  "conversion.awaiting_upgrade": "upgrade_cta_viewed",
  "conversion.channels_viewed": "onboarding_started",
  "conversion.activation_calendar_seeded": "content_unlocked",
  "conversion.content_unlocked": "content_unlocked",
  "conversion.competitors_confirmed": "brand_profile_confirmed",
  "conversion.competitors_skipped": "brand_profile_confirmed",
};

export function mapOnboardingAnalyticsEventName(
  eventName: string,
): string | null {
  if (allowedOnboardingAnalyticsEvents.has(eventName)) return eventName;
  if (eventNameAliases[eventName]) return eventNameAliases[eventName];
  // Strip conversion. prefix and try again.
  if (eventName.startsWith("conversion.")) {
    const bare = eventName.slice("conversion.".length);
    if (allowedOnboardingAnalyticsEvents.has(bare)) return bare;
    if (eventNameAliases[bare]) return eventNameAliases[bare];
  }
  return null;
}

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
    const eventName = mapOnboardingAnalyticsEventName(input.eventName);
    if (!eventName) return;
    await database.from("onboarding_analytics_events").insert({
      workspace_id: input.workspaceId,
      brand_id: input.brandId ?? null,
      event_name: eventName,
      metadata: {
        ...(input.metadata ?? {}),
        original_event_name: input.eventName,
      },
    });
  } catch {
    // never break generation / onboarding
  }
}
