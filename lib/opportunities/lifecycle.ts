import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { OpportunityStatus } from "./types";

export type OpportunityLifecycleEvent =
  | "OPPORTUNITY_APPROVED"
  | "OPPORTUNITY_SCHEDULED"
  | "OPPORTUNITY_PUBLISHED";

/** Records post outcomes against the opportunity that created the project. */
export async function recordOpportunityProjectOutcome(input: {
  database: SupabaseClient;
  projectId: string;
  eventType: OpportunityLifecycleEvent;
  actorId?: string;
  status?: OpportunityStatus;
  metadata?: Record<string, unknown>;
}) {
  const { data: project, error: projectError } = await input.database
    .from("creative_projects")
    .select("id,workspace_id,brand_id,opportunity_id,campaign_id,created_by_user_id")
    .eq("id", input.projectId)
    .maybeSingle();
  if (projectError) throw projectError;
  if (!project) return false;
  let opportunityId = project.opportunity_id;
  if (!opportunityId && project.campaign_id) {
    const { data: campaign, error } = await input.database
      .from("campaigns")
      .select("source_opportunity_id")
      .eq("id", project.campaign_id)
      .eq("workspace_id", project.workspace_id)
      .maybeSingle();
    if (error) throw error;
    opportunityId = campaign?.source_opportunity_id ?? null;
  }
  if (!opportunityId) return false;
  if (input.status) {
    const { error } = await input.database
      .from("opportunities")
      .update({ status: input.status })
      .eq("id", opportunityId)
      .eq("brand_id", project.brand_id);
    if (error) throw error;
  }
  const { error: eventError } = await input.database.from("usage_events").insert({
    workspace_id: project.workspace_id,
    user_id: input.actorId ?? project.created_by_user_id,
    project_id: project.id,
    event_type: input.eventType,
    quantity: 1,
    metadata: {
      brand_id: project.brand_id,
      opportunity_id: opportunityId,
      ...input.metadata,
    },
  });
  if (eventError) throw eventError;
  return true;
}
