import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  processMonitorWebhook,
  validateMonitorWebhookAuth,
  type FirecrawlMonitorWebhookPayload,
} from "@/lib/business-research/website-monitor";
import { isFirecrawlWebsiteMonitorEnabled } from "@/lib/config/features";

export const runtime = "nodejs";

/**
 * Firecrawl monitor webhook.
 * Auth: Authorization Bearer <per-monitor webhook_secret>
 * Never exposes Firecrawl jargon to customers — processing only.
 */
export async function POST(request: NextRequest) {
  if (!isFirecrawlWebsiteMonitorEnabled()) {
    return NextResponse.json({ ok: false, error: "disabled" }, { status: 404 });
  }

  let payload: FirecrawlMonitorWebhookPayload;
  try {
    payload = (await request.json()) as FirecrawlMonitorWebhookPayload;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const dataItems = Array.isArray(payload.data) ? payload.data : [];
  const firecrawlMonitorId =
    (dataItems[0] as { monitorId?: string } | undefined)?.monitorId ||
    (typeof payload.metadata?.monitorId === "string"
      ? payload.metadata.monitorId
      : null);

  // Resolve monitor via Firecrawl id or brandId metadata.
  const admin = createSupabaseAdminClient();
  let monitorQuery = admin.from("website_monitors").select("*").limit(1);

  if (firecrawlMonitorId) {
    monitorQuery = admin
      .from("website_monitors")
      .select("*")
      .eq("firecrawl_monitor_id", firecrawlMonitorId)
      .limit(1);
  } else if (typeof payload.metadata?.brandId === "string") {
    monitorQuery = admin
      .from("website_monitors")
      .select("*")
      .eq("brand_id", payload.metadata.brandId)
      .limit(1);
  }

  const { data: monitors, error: monitorError } = await monitorQuery;
  if (monitorError) {
    console.error("website_monitor_lookup_failed", monitorError.message);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  const monitor = monitors?.[0];
  if (!monitor) {
    return NextResponse.json({ ok: false, error: "unknown_monitor" }, { status: 404 });
  }

  const authorized = validateMonitorWebhookAuth({
    authorizationHeader: request.headers.get("authorization"),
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
