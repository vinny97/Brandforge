import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  processMonitorWebhook,
  validateMonitorWebhookAuth,
  type FirecrawlMonitorWebhookPayload,
} from "@/lib/business-research/website-monitor";
import { processExternalSearchWebhook } from "@/lib/business-research/external-monitor";
import {
  isFirecrawlExternalMonitorEnabled,
  isFirecrawlWebsiteMonitorEnabled,
} from "@/lib/config/features";

export const runtime = "nodejs";

/**
 * Shared Firecrawl monitor webhook for:
 * - customer website page monitors (Phase 5)
 * - external web-scale search monitors (Phase 6)
 *
 * Auth: Authorization Bearer <per-monitor webhook_secret>
 */
export async function POST(request: NextRequest) {
  const websiteOn = isFirecrawlWebsiteMonitorEnabled();
  const externalOn = isFirecrawlExternalMonitorEnabled();
  if (!websiteOn && !externalOn) {
    return NextResponse.json({ ok: false, error: "disabled" }, { status: 404 });
  }

  let payload: FirecrawlMonitorWebhookPayload;
  try {
    payload = (await request.json()) as FirecrawlMonitorWebhookPayload;
  } catch {
    return NextResponse.json(
      { ok: false, error: "invalid_json" },
      { status: 400 },
    );
  }

  const dataItems = Array.isArray(payload.data) ? payload.data : [];
  const firecrawlMonitorId =
    (dataItems[0] as { monitorId?: string } | undefined)?.monitorId ||
    (typeof payload.metadata?.monitorId === "string"
      ? payload.metadata.monitorId
      : null);
  const brandIdMeta =
    typeof payload.metadata?.brandId === "string"
      ? payload.metadata.brandId
      : null;
  const kind =
    typeof payload.metadata?.monitorKind === "string"
      ? payload.metadata.monitorKind
      : null;

  const admin = createSupabaseAdminClient();
  const authHeader = request.headers.get("authorization");

  // Prefer external_search when metadata says so; otherwise try both tables.
  // Never fall back to an unfiltered row — always require monitor id or brand id.
  if (
    externalOn &&
    (kind === "external_search" || !kind) &&
    (firecrawlMonitorId || brandIdMeta)
  ) {
    let externalQuery = admin.from("external_search_monitors").select("*");
    if (firecrawlMonitorId) {
      externalQuery = externalQuery.eq(
        "firecrawl_monitor_id",
        firecrawlMonitorId,
      );
    } else if (brandIdMeta) {
      externalQuery = externalQuery.eq("brand_id", brandIdMeta);
    }
    const { data: externalRows } = await externalQuery.limit(1);
    const external = externalRows?.[0];
    if (external) {
      const authorized = validateMonitorWebhookAuth({
        authorizationHeader: authHeader,
        expectedSecret: String(external.webhook_secret ?? ""),
      });
      if (!authorized) {
        return NextResponse.json(
          { ok: false, error: "unauthorized" },
          { status: 401 },
        );
      }
      try {
        const { data: brand } = await admin
          .from("brands")
          .select("name,industry")
          .eq("id", external.brand_id)
          .maybeSingle();
        const { data: offerings } = await admin
          .from("products_services")
          .select("name")
          .eq("brand_id", external.brand_id)
          .eq("is_active", true)
          .limit(12);
        const result = await processExternalSearchWebhook({
          database: admin,
          monitorRow: {
            id: external.id,
            workspace_id: external.workspace_id,
            brand_id: external.brand_id,
            webhook_secret: external.webhook_secret,
            firecrawl_monitor_id: external.firecrawl_monitor_id,
          },
          brand,
          offerings: (offerings ?? []).map((row) => row.name),
          payload,
          externalEventId: payload.id ?? payload.webhookId ?? null,
        });
        return NextResponse.json({
          ok: true,
          kind: "external_search",
          eventType: result.eventType,
          opportunities: result.opportunities,
        });
      } catch (error) {
        console.error("external_search_webhook_failed", {
          message: error instanceof Error ? error.message : String(error),
          monitorId: external.id,
        });
        return NextResponse.json({ ok: false }, { status: 500 });
      }
    }
  }

  if (!websiteOn) {
    return NextResponse.json(
      { ok: false, error: "unknown_monitor" },
      { status: 404 },
    );
  }

  if (!firecrawlMonitorId && !brandIdMeta) {
    return NextResponse.json(
      { ok: false, error: "unknown_monitor" },
      { status: 404 },
    );
  }

  let websiteQuery = admin.from("website_monitors").select("*");
  if (firecrawlMonitorId) {
    websiteQuery = websiteQuery.eq("firecrawl_monitor_id", firecrawlMonitorId);
  } else if (brandIdMeta) {
    websiteQuery = websiteQuery.eq("brand_id", brandIdMeta);
  }

  const { data: websiteRows, error: websiteError } = await websiteQuery.limit(1);
  if (websiteError) {
    console.error("website_monitor_lookup_failed", websiteError.message);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  const monitor = websiteRows?.[0];
  if (!monitor) {
    return NextResponse.json(
      { ok: false, error: "unknown_monitor" },
      { status: 404 },
    );
  }

  const authorized = validateMonitorWebhookAuth({
    authorizationHeader: authHeader,
    expectedSecret: String(monitor.webhook_secret ?? ""),
  });
  if (!authorized) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  try {
    const result = await processMonitorWebhook({
      database: admin,
      monitorRow: {
        id: monitor.id,
        workspace_id: monitor.workspace_id,
        brand_id: monitor.brand_id,
        webhook_secret: monitor.webhook_secret,
        firecrawl_monitor_id: monitor.firecrawl_monitor_id,
      },
      payload,
      externalEventId: payload.id ?? payload.webhookId ?? null,
    });
    return NextResponse.json({
      ok: true,
      kind: "website",
      eventType: result.eventType,
      proposals: result.proposals,
      opportunities: result.opportunities,
    });
  } catch (error) {
    console.error("website_monitor_webhook_failed", {
      message: error instanceof Error ? error.message : String(error),
      monitorId: monitor.id,
    });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
