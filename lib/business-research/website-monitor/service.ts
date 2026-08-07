/**
 * Website monitoring service — setup Firecrawl monitors and process webhooks.
 *
 * Firecrawl finds diffs → we classify → proposed Brand Knowledge only.
 * Never overwrites customer-confirmed facts.
 */

import "server-only";

import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getFirecrawlCompetitorApiKey,
  isFirecrawlWebsiteMonitorEnabled,
} from "@/lib/config/features";
import {
  classifyMonitorPageEvent,
  eventDedupeKey,
} from "./change-classifier";
import { createFirecrawlPageMonitor } from "./firecrawl-monitor-client";
import {
  defaultWebsiteMonitorGoal,
  selectMonitoredPageUrls,
} from "./page-selection";
import type {
  ClassifiedWebsiteChange,
  FirecrawlMonitorPageEvent,
  FirecrawlMonitorWebhookPayload,
} from "./types";

function monitorApiKey() {
  return (
    process.env.FIRECRAWL_API_KEY?.trim() || getFirecrawlCompetitorApiKey()
  );
}

/** Validate Authorization: Bearer <webhook_secret> from Firecrawl. */
export function validateMonitorWebhookAuth(input: {
  authorizationHeader?: string | null;
  expectedSecret: string;
}) {
  const header = input.authorizationHeader?.trim() ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim() ?? "";
  if (!token || !input.expectedSecret) return false;
  try {
    const a = Buffer.from(token);
    const b = Buffer.from(input.expectedSecret);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export type SetupWebsiteMonitorInput = {
  database: SupabaseClient;
  workspaceId: string;
  brandId: string;
  homepageUrl: string;
  businessName?: string | null;
  candidateUrls?: string[];
  webhookBaseUrl: string;
  scheduleText?: string;
  forceRecreate?: boolean;
};

/**
 * Register (or reuse) a Firecrawl page monitor for a brand's high-value URLs.
 */
export async function setupWebsiteMonitor(input: SetupWebsiteMonitorInput) {
  if (!isFirecrawlWebsiteMonitorEnabled()) {
    return { skipped: true as const, reason: "feature_disabled" };
  }
  const apiKey = monitorApiKey();
  if (!apiKey) {
    return { skipped: true as const, reason: "missing_api_key" };
  }

  const { data: existing } = await input.database
    .from("website_monitors")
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

  const selection = selectMonitoredPageUrls({
    homepageUrl: input.homepageUrl,
    candidateUrls: input.candidateUrls,
    maxExtra: 6,
  });
  const webhookSecret =
    (existing?.webhook_secret as string | undefined) ||
    randomBytes(24).toString("hex");
  const webhookUrl = `${input.webhookBaseUrl.replace(/\/$/, "")}/api/webhooks/firecrawl/monitor`;

  const rowId = (existing?.id as string | undefined) ?? randomUUID();
  if (!existing) {
    const { error } = await input.database.from("website_monitors").insert({
      id: rowId,
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      status: "PENDING",
      homepage_url: selection.urls[0],
      monitored_urls: selection.urls,
      schedule_text: input.scheduleText ?? "daily",
      goal: defaultWebsiteMonitorGoal(input.businessName),
      webhook_secret: webhookSecret,
      metadata: { selectionReasons: selection.reasons },
    });
    if (error) throw error;
  } else {
    await input.database
      .from("website_monitors")
      .update({
        homepage_url: selection.urls[0],
        monitored_urls: selection.urls,
        schedule_text: input.scheduleText ?? existing.schedule_text ?? "daily",
        goal: defaultWebsiteMonitorGoal(input.businessName),
        webhook_secret: webhookSecret,
        status: "PENDING",
        last_error: null,
        metadata: { selectionReasons: selection.reasons },
      })
      .eq("id", existing.id);
  }

  try {
    const created = await createFirecrawlPageMonitor({
      name: `BrandForge · ${input.businessName || input.brandId}`.slice(0, 100),
      urls: selection.urls,
      scheduleText: input.scheduleText ?? "daily",
      goal: defaultWebsiteMonitorGoal(input.businessName),
      webhookUrl,
      webhookSecret,
      metadata: {
        brandId: input.brandId,
        workspaceId: input.workspaceId,
      },
      apiKey,
    });

    await input.database
      .from("website_monitors")
      .update({
        firecrawl_monitor_id: created.id,
        status: "ACTIVE",
        estimated_credits_per_month: created.estimatedCreditsPerMonth,
        last_error: null,
        metadata: {
          selectionReasons: selection.reasons,
          nextRunAt: created.nextRunAt,
        },
      })
      .eq("id", rowId);

    return {
      skipped: false as const,
      reused: false as const,
      monitorRowId: rowId,
      firecrawlMonitorId: created.id,
      urls: selection.urls,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Monitor setup failed";
    await input.database
      .from("website_monitors")
      .update({ status: "FAILED", last_error: message.slice(0, 500) })
      .eq("id", rowId);
    throw error;
  }
}

/**
 * Process a Firecrawl monitor webhook payload for a known brand monitor.
 */
export async function processMonitorWebhook(input: {
  database: SupabaseClient;
  monitorRow: {
    id: string;
    workspace_id: string;
    brand_id: string;
    webhook_secret: string;
    firecrawl_monitor_id?: string | null;
  };
  payload: FirecrawlMonitorWebhookPayload;
  externalEventId?: string | null;
}) {
  const eventType = input.payload.type ?? "unknown";
  const dataItems = Array.isArray(input.payload.data)
    ? input.payload.data
    : [];

  if (eventType === "monitor.check.completed") {
    await input.database
      .from("website_monitors")
      .update({ last_check_at: new Date().toISOString() })
      .eq("id", input.monitorRow.id);
    const dedupe = eventDedupeKey({
      eventType,
      monitorId: input.monitorRow.firecrawl_monitor_id,
      checkId: String(
        (dataItems[0] as { checkId?: string } | undefined)?.checkId ??
          input.payload.id ??
          "",
      ),
      externalId: input.externalEventId,
    });
    await input.database.from("website_monitor_events").upsert(
      {
        workspace_id: input.monitorRow.workspace_id,
        brand_id: input.monitorRow.brand_id,
        monitor_id: input.monitorRow.id,
        event_type: eventType,
        external_event_id: input.externalEventId ?? input.payload.id ?? null,
        firecrawl_monitor_id: input.monitorRow.firecrawl_monitor_id,
        firecrawl_check_id: String(
          (dataItems[0] as { checkId?: string } | undefined)?.checkId ?? "",
        ) || null,
        raw_payload: input.payload,
        dedupe_key: dedupe,
        processing_status: "PROCESSED",
        processed_at: new Date().toISOString(),
      },
      { onConflict: "dedupe_key", ignoreDuplicates: true },
    );
    return { eventType, proposals: 0, opportunities: 0, ignored: true as const };
  }

  if (eventType !== "monitor.page") {
    return { eventType, proposals: 0, opportunities: 0, ignored: true as const };
  }

  let proposalsCreated = 0;
  let opportunitiesQueued = 0;

  for (const raw of dataItems) {
    const page = raw as FirecrawlMonitorPageEvent;
    const dedupe = eventDedupeKey({
      eventType,
      monitorId: page.monitorId ?? input.monitorRow.firecrawl_monitor_id,
      checkId: page.checkId ?? input.payload.id,
      url: page.url,
      status: page.status,
      externalId: input.externalEventId
        ? `${input.externalEventId}:${page.url ?? ""}`
        : null,
    });

    const { data: existingEvent } = await input.database
      .from("website_monitor_events")
      .select("id,processing_status")
      .eq("dedupe_key", dedupe)
      .maybeSingle();
    if (
      existingEvent &&
      ["PROCESSED", "IGNORED", "DUPLICATE"].includes(
        String(existingEvent.processing_status),
      )
    ) {
      continue;
    }

    let eventId = existingEvent?.id as string | undefined;
    if (!eventId) {
      const { data: inserted, error: insertError } = await input.database
        .from("website_monitor_events")
        .insert({
          workspace_id: input.monitorRow.workspace_id,
          brand_id: input.monitorRow.brand_id,
          monitor_id: input.monitorRow.id,
          event_type: eventType,
          external_event_id: input.externalEventId ?? input.payload.id ?? null,
          firecrawl_monitor_id:
            page.monitorId ?? input.monitorRow.firecrawl_monitor_id,
          firecrawl_check_id: page.checkId ?? null,
          page_url: page.url ?? null,
          page_status: page.status ?? null,
          is_meaningful:
            page.isMeaningful ?? page.judgment?.meaningful ?? null,
          raw_payload: page,
          dedupe_key: dedupe,
          processing_status: "RECEIVED",
        })
        .select("id")
        .maybeSingle();
      if (insertError) {
        if (insertError.code === "23505") continue;
        throw insertError;
      }
      eventId = inserted?.id;
    }
    if (!eventId) continue;

    const classified = classifyMonitorPageEvent(page);
    if (!classified.length) {
      await input.database
        .from("website_monitor_events")
        .update({
          processing_status: "IGNORED",
          processed_at: new Date().toISOString(),
        })
        .eq("id", eventId);
      continue;
    }

    for (const change of classified) {
      await persistProposedKnowledgeChange({
        database: input.database,
        brandId: input.monitorRow.brand_id,
        change,
      });

      const { data: proposal, error: proposalError } = await input.database
        .from("website_change_proposals")
        .insert({
          workspace_id: input.monitorRow.workspace_id,
          brand_id: input.monitorRow.brand_id,
          monitor_id: input.monitorRow.id,
          event_id: eventId,
          change_type: change.changeType,
          field_type: change.fieldType,
          title: change.title,
          summary: change.summary,
          old_value: change.oldValue,
          new_value: change.newValue,
          source_url: change.sourceUrl,
          confidence: Number(change.confidence.toFixed(3)),
          status: "PROPOSED",
          opportunity_created: false,
          metadata: {
            createsOpportunity: change.createsOpportunity,
            opportunityCategory: change.opportunityCategory ?? null,
          },
        })
        .select("id")
        .maybeSingle();
      if (proposalError) throw proposalError;
      proposalsCreated += 1;

      if (change.createsOpportunity && proposal?.id) {
        try {
          await createOpportunityFromWebsiteChange({
            database: input.database,
            brandId: input.monitorRow.brand_id,
            proposalId: proposal.id,
            change,
          });
          await input.database
            .from("website_change_proposals")
            .update({ opportunity_created: true })
            .eq("id", proposal.id);
          opportunitiesQueued += 1;
        } catch {
          // Opportunity insert is best-effort.
        }
      }
    }

    await input.database
      .from("website_monitor_events")
      .update({
        processing_status: "PROCESSED",
        processed_at: new Date().toISOString(),
      })
      .eq("id", eventId);
  }

  const monitorPatch: Record<string, unknown> = {
    last_check_at: new Date().toISOString(),
  };
  if (proposalsCreated > 0) {
    monitorPatch.last_change_at = new Date().toISOString();
  }
  await input.database
    .from("website_monitors")
    .update(monitorPatch)
    .eq("id", input.monitorRow.id);

  return {
    eventType,
    proposals: proposalsCreated,
    opportunities: opportunitiesQueued,
    ignored: false as const,
  };
}

async function persistProposedKnowledgeChange(input: {
  database: SupabaseClient;
  brandId: string;
  change: ClassifiedWebsiteChange;
}) {
  const factKey = createHash("sha256")
    .update(
      [
        input.change.changeType,
        input.change.sourceUrl,
        JSON.stringify(input.change.newValue ?? input.change.summary),
      ].join("|"),
    )
    .digest("hex")
    .slice(0, 20);
  const key = `${input.change.fieldType.toLowerCase()}:monitor:${factKey}`;

  const { data: existingFact } = await input.database
    .from("brand_facts")
    .select("key,approval_status")
    .eq("brand_id", input.brandId)
    .eq("fact_type", input.change.fieldType)
    .eq("key", key)
    .maybeSingle();

  if (
    existingFact &&
    ["CONFIRMED", "REJECTED"].includes(String(existingFact.approval_status ?? ""))
  ) {
    return;
  }

  await input.database.from("brand_facts").upsert(
    {
      brand_id: input.brandId,
      fact_type: input.change.fieldType,
      key,
      value_text: input.change.summary.slice(0, 1000),
      value_json: {
        changeType: input.change.changeType,
        oldValue: input.change.oldValue,
        newValue: input.change.newValue,
        sourceUrl: input.change.sourceUrl,
        sourceScope: "FIRST_PARTY",
        status: "PROPOSED",
        discoveredAt: new Date().toISOString(),
      },
      confidence: Number(input.change.confidence.toFixed(3)),
      approval_status: "INFERRED",
      origin: "INFERRED",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "brand_id,fact_type,key" },
  );
}

async function createOpportunityFromWebsiteChange(input: {
  database: SupabaseClient;
  brandId: string;
  proposalId: string;
  change: ClassifiedWebsiteChange;
}) {
  const category =
    input.change.opportunityCategory === "PRODUCT"
      ? "PRODUCT"
      : input.change.opportunityCategory === "SERVICE"
        ? "SERVICE"
        : input.change.opportunityCategory === "PROMOTION"
          ? "PROMOTION"
          : "ANNOUNCEMENT";

  const fingerprint = `website_monitor:${input.proposalId}`;
  const score = Math.round(Math.min(100, Math.max(40, input.change.confidence * 100)));
  const priority =
    input.change.confidence >= 0.75
      ? "HIGH"
      : input.change.confidence >= 0.5
        ? "MEDIUM"
        : "LOW";

  const { error } = await input.database.from("opportunities").upsert(
    {
      brand_id: input.brandId,
      title: input.change.title.slice(0, 240),
      summary: input.change.summary.slice(0, 1000),
      category,
      priority,
      score,
      confidence: Number(input.change.confidence.toFixed(3)),
      status: "NEW",
      expires_at: new Date(Date.now() + 21 * 86_400_000).toISOString(),
      fingerprint,
      last_seen_at: new Date().toISOString(),
      metadata: {
        reasons: [
          {
            code: "website_monitor_change",
            label: input.change.changeType,
            points: score,
            source: "WEBSITE_INTELLIGENCE",
            evidence: {
              sourceUrl: input.change.sourceUrl,
              proposalId: input.proposalId,
            },
          },
        ],
        recommendedFormats: ["INSTAGRAM_POST", "STORY", "CAROUSEL"],
        context: {
          changeType: input.change.changeType,
          sourceUrl: input.change.sourceUrl,
          proposalId: input.proposalId,
          sourceScope: "FIRST_PARTY",
        },
        sourceIds: [input.proposalId],
        subjects: [input.change.changeType.toLowerCase()],
      },
    },
    { onConflict: "brand_id,fingerprint" },
  );
  if (error) throw error;
}
