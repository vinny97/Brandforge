/**
 * External web-scale search monitoring (Phase 6).
 * EXTERNAL source only → Opportunity Engine. Never customer Brand Knowledge claims.
 */

import "server-only";

import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getFirecrawlCompetitorApiKey,
  isFirecrawlExternalMonitorEnabled,
} from "@/lib/config/features";
import { createFirecrawlSearchMonitor } from "@/lib/business-research/website-monitor/firecrawl-monitor-client";
import { validateMonitorWebhookAuth } from "@/lib/business-research/website-monitor/service";
import { eventDedupeKey } from "@/lib/business-research/website-monitor/change-classifier";
import type { FirecrawlMonitorWebhookPayload } from "@/lib/business-research/website-monitor/types";
import {
  buildExternalSearchMonitorPlan,
  type ExternalMonitorBrandInput,
} from "./query-builder";
import {
  opportunityPriorityFromScore,
  scoreExternalSearchResult,
} from "./relevance";

function monitorApiKey() {
  return (
    process.env.FIRECRAWL_API_KEY?.trim() || getFirecrawlCompetitorApiKey()
  );
}

export type SetupExternalSearchMonitorInput = {
  database: SupabaseClient;
  workspaceId: string;
  brandId: string;
  brand: ExternalMonitorBrandInput;
  webhookBaseUrl: string;
  forceRecreate?: boolean;
};

export async function setupExternalSearchMonitor(
  input: SetupExternalSearchMonitorInput,
) {
  if (!isFirecrawlExternalMonitorEnabled()) {
    return { skipped: true as const, reason: "feature_disabled" };
  }
  const apiKey = monitorApiKey();
  if (!apiKey) {
    return { skipped: true as const, reason: "missing_api_key" };
  }

  const plan = buildExternalSearchMonitorPlan(input.brand);
  if (!plan.queries.length) {
    return { skipped: true as const, reason: "no_queries" };
  }

  const { data: existing } = await input.database
    .from("external_search_monitors")
    .select("*")
    .eq("brand_id", input.brandId)
    .maybeSingle();

  if (
    existing?.status === "ACTIVE" &&
    existing.firecrawl_monitor_id &&
    !input.forceRecreate
  ) {
    return {
      skipped: false as const,
      reused: true as const,
      monitorRowId: existing.id as string,
      firecrawlMonitorId: existing.firecrawl_monitor_id as string,
    };
  }

  const webhookSecret =
    (existing?.webhook_secret as string | undefined) ||
    randomBytes(24).toString("hex");
  const webhookUrl = `${input.webhookBaseUrl.replace(/\/$/, "")}/api/webhooks/firecrawl/monitor`;
  const rowId = (existing?.id as string | undefined) ?? randomUUID();

  if (!existing) {
    const { error } = await input.database.from("external_search_monitors").insert({
      id: rowId,
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      status: "PENDING",
      queries: plan.queries,
      goal: plan.goal,
      schedule_text: plan.scheduleText,
      search_window: plan.searchWindow,
      max_results: plan.maxResults,
      webhook_secret: webhookSecret,
      metadata: { scope: plan.scope },
    });
    if (error) throw error;
  } else {
    await input.database
      .from("external_search_monitors")
      .update({
        queries: plan.queries,
        goal: plan.goal,
        schedule_text: plan.scheduleText,
        search_window: plan.searchWindow,
        max_results: plan.maxResults,
        webhook_secret: webhookSecret,
        status: "PENDING",
        last_error: null,
        metadata: { scope: plan.scope },
      })
      .eq("id", existing.id);
  }

  try {
    const created = await createFirecrawlSearchMonitor({
      name: `BrandForge external · ${input.brand.businessName}`.slice(0, 100),
      queries: plan.queries,
      goal: plan.goal,
      scheduleText: plan.scheduleText,
      searchWindow: plan.searchWindow,
      maxResults: plan.maxResults,
      webhookUrl,
      webhookSecret,
      metadata: {
        brandId: input.brandId,
        workspaceId: input.workspaceId,
        monitorKind: "external_search",
      },
      apiKey,
    });

    await input.database
      .from("external_search_monitors")
      .update({
        firecrawl_monitor_id: created.id,
        status: "ACTIVE",
        estimated_credits_per_month: created.estimatedCreditsPerMonth,
        last_error: null,
        metadata: {
          scope: plan.scope,
          nextRunAt: created.nextRunAt,
        },
      })
      .eq("id", rowId);

    return {
      skipped: false as const,
      reused: false as const,
      monitorRowId: rowId,
      firecrawlMonitorId: created.id,
      queries: plan.queries,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "External monitor setup failed";
    await input.database
      .from("external_search_monitors")
      .update({ status: "FAILED", last_error: message.slice(0, 500) })
      .eq("id", rowId);
    throw error;
  }
}

export async function processExternalSearchWebhook(input: {
  database: SupabaseClient;
  monitorRow: {
    id: string;
    workspace_id: string;
    brand_id: string;
    webhook_secret: string;
    firecrawl_monitor_id?: string | null;
  };
  brand?: {
    name?: string | null;
    industry?: string | null;
  } | null;
  offerings?: string[];
  payload: FirecrawlMonitorWebhookPayload;
  externalEventId?: string | null;
}) {
  const eventType = input.payload.type ?? "unknown";
  const dataItems = Array.isArray(input.payload.data)
    ? input.payload.data
    : [];

  if (eventType === "monitor.check.completed") {
    await input.database
      .from("external_search_monitors")
      .update({ last_check_at: new Date().toISOString() })
      .eq("id", input.monitorRow.id);
    return { eventType, opportunities: 0, ignored: true as const };
  }

  if (eventType !== "monitor.page") {
    return { eventType, opportunities: 0, ignored: true as const };
  }

  let opportunities = 0;
  const seenUrls = new Set<string>();

  for (const raw of dataItems) {
    const page = raw as {
      monitorId?: string;
      checkId?: string;
      url?: string;
      status?: string;
      isMeaningful?: boolean | null;
      judgment?: {
        meaningful?: boolean;
        confidence?: string;
        reason?: string;
      } | null;
      metadata?: { title?: string; searchStatus?: string };
      error?: string | null;
    };

    const url = page.url?.trim();
    if (!url) continue;

    const dedupe = eventDedupeKey({
      eventType: "external_search",
      monitorId: page.monitorId ?? input.monitorRow.firecrawl_monitor_id,
      checkId: page.checkId ?? input.payload.id,
      url,
      status: page.status,
      externalId: input.externalEventId
        ? `${input.externalEventId}:${url}`
        : null,
    });

    const { data: existing } = await input.database
      .from("external_search_events")
      .select("id,processing_status")
      .eq("dedupe_key", dedupe)
      .maybeSingle();
    if (
      existing &&
      ["PROCESSED", "IGNORED", "DUPLICATE"].includes(
        String(existing.processing_status),
      )
    ) {
      continue;
    }

    const title =
      (typeof page.metadata?.title === "string" && page.metadata.title) ||
      page.judgment?.reason?.slice(0, 120) ||
      url;

    const scored = scoreExternalSearchResult({
      url,
      title,
      judgmentReason: page.judgment?.reason,
      judgmentConfidence: page.judgment?.confidence,
      isMeaningful: page.isMeaningful ?? page.judgment?.meaningful,
      status: page.status,
      brandName: input.brand?.name,
      industry: input.brand?.industry,
      offerings: input.offerings,
      seenUrls,
    });
    seenUrls.add(url.replace(/\/$/, "").toLowerCase());

    let eventId = existing?.id as string | undefined;
    if (!eventId) {
      const { data: inserted, error } = await input.database
        .from("external_search_events")
        .insert({
          workspace_id: input.monitorRow.workspace_id,
          brand_id: input.monitorRow.brand_id,
          monitor_id: input.monitorRow.id,
          event_type: eventType,
          external_event_id: input.externalEventId ?? input.payload.id ?? null,
          result_url: url,
          result_title: title.slice(0, 240),
          result_status: page.status ?? null,
          is_meaningful: page.isMeaningful ?? page.judgment?.meaningful ?? null,
          relevance_score: scored.relevanceScore,
          raw_payload: page,
          dedupe_key: dedupe,
          processing_status: "RECEIVED",
        })
        .select("id")
        .maybeSingle();
      if (error) {
        if (error.code === "23505") continue;
        throw error;
      }
      eventId = inserted?.id;
    }
    if (!eventId) continue;

    if (scored.band === "discard" || !scored.brandSafe) {
      await input.database
        .from("external_search_events")
        .update({
          processing_status: "IGNORED",
          relevance_score: scored.relevanceScore,
          processed_at: new Date().toISOString(),
        })
        .eq("id", eventId);
      continue;
    }

    // EXTERNAL opportunity only — never brand_facts as customer claims.
    const fingerprint = `external_search:${createHash("sha256")
      .update(url)
      .digest("hex")
      .slice(0, 16)}`;
    const priority = opportunityPriorityFromScore(scored.relevanceScore);
    const score = Math.round(scored.relevanceScore);
    const summary = (
      page.judgment?.reason ||
      `A public development related to your industry was detected. Review before using in content.`
    ).slice(0, 1000);

    const { data: opportunity, error: oppError } = await input.database
      .from("opportunities")
      .upsert(
        {
          brand_id: input.monitorRow.brand_id,
          title: `Market signal: ${title}`.slice(0, 240),
          summary,
          category: "ANNOUNCEMENT",
          priority,
          score,
          confidence: Number((scored.relevanceScore / 100).toFixed(3)),
          status: "NEW",
          expires_at: new Date(Date.now() + 14 * 86_400_000).toISOString(),
          fingerprint,
          last_seen_at: new Date().toISOString(),
          metadata: {
            reasons: scored.reasons.map((code) => ({
              code,
              label: code.replace(/_/g, " "),
              points: Math.round(scored.relevanceScore / scored.reasons.length || 1),
              source: "EXTERNAL_SEARCH",
              evidence: { url, sourceScope: "EXTERNAL" },
            })),
            recommendedFormats: ["INSTAGRAM_POST", "LINKEDIN", "CAROUSEL"],
            context: {
              sourceUrl: url,
              sourceScope: "EXTERNAL",
              relevanceScore: scored.relevanceScore,
              band: scored.band,
              judgment: page.judgment ?? null,
              // Hard rule for generation.
              mustNotClaimAsCustomerFact: true,
            },
            sourceIds: [eventId],
            subjects: ["external_market_signal"],
          },
        },
        { onConflict: "brand_id,fingerprint" },
      )
      .select("id")
      .maybeSingle();

    if (oppError) {
      await input.database
        .from("external_search_events")
        .update({
          processing_status: "FAILED",
          processing_error: oppError.message.slice(0, 400),
          processed_at: new Date().toISOString(),
        })
        .eq("id", eventId);
      continue;
    }

    await input.database
      .from("external_search_events")
      .update({
        processing_status: "PROCESSED",
        relevance_score: scored.relevanceScore,
        opportunity_id: opportunity?.id ?? null,
        processed_at: new Date().toISOString(),
      })
      .eq("id", eventId);

    opportunities += 1;
  }

  await input.database
    .from("external_search_monitors")
    .update({
      last_check_at: new Date().toISOString(),
      ...(opportunities > 0
        ? { last_alert_at: new Date().toISOString() }
        : {}),
    })
    .eq("id", input.monitorRow.id);

  return { eventType, opportunities, ignored: false as const };
}

export { validateMonitorWebhookAuth };
