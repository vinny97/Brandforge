import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import {
  rollupTemplatePerformance,
  type TemplatePerformanceEventType,
} from "./performance";

export async function recordTemplatePerformanceEvent(input: {
  workspaceId: string;
  brandId: string;
  templateId: string;
  templateVersion: number;
  eventType: TemplatePerformanceEventType;
  creativeVersionId?: string;
  metadata?: Record<string, unknown>;
}) {
  const { error } = await createSupabaseAdminClient().from("template_performance_events").insert({
    workspace_id: input.workspaceId,
    brand_id: input.brandId,
    template_id: input.templateId,
    template_version: input.templateVersion,
    event_type: input.eventType,
    creative_version_id: input.creativeVersionId ?? null,
    metadata: input.metadata ?? {},
  });
  if (error) throw error;
}

export async function getTemplatePerformance(workspaceId: string, brandId: string) {
  const { data, error } = await createSupabaseAdminClient()
    .from("template_performance_events")
    .select("template_id,template_version,event_type")
    .eq("workspace_id", workspaceId)
    .eq("brand_id", brandId);
  if (error) throw error;
  return rollupTemplatePerformance((data ?? []).map((event) => ({
    templateId: event.template_id,
    templateVersion: event.template_version,
    eventType: event.event_type as TemplatePerformanceEventType,
  })));
}

export async function setTemplateStatusOverride(input: {
  templateId: string;
  templateVersion: number;
  status: "QUALIFIED" | "DISABLED";
  reason: string;
}) {
  const { error } = await createSupabaseAdminClient().from("template_status_overrides").upsert({
    template_id: input.templateId,
    template_version: input.templateVersion,
    status: input.status,
    reason: input.reason,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}
