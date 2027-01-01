import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function getCampaignAutopilotForBrand(brandId: string) {
  const admin = createSupabaseAdminClient();
  const { data: campaign, error } = await admin
    .from("campaigns")
    .select("id,name,status,workspace_id,brand_id,campaign_channels!campaign_channels_campaign_scope_fk(id,provider,status,effective_publishing_mode),campaign_activity_events(id,message,created_at)")
    .eq("brand_id", brandId)
    .in("status", ["ACTIVE", "PAUSED"])
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!campaign) return null;
  const [{ data: slots }, { data: posts }] = await Promise.all([
    admin.from("campaign_execution_slots").select("id,status,scheduled_for").eq("campaign_id", campaign.id).order("scheduled_for").limit(30),
    admin.from("social_posts").select("id,status,scheduled_for").eq("campaign_id", campaign.id).order("scheduled_for").limit(30),
  ]);
  const now = new Date().toISOString();
  const channels = (campaign.campaign_channels ?? []) as Array<{ id: string; provider: string; status: string; effective_publishing_mode: string }>;
  return {
    ...campaign,
    channels,
    approvals: (posts ?? []).filter((post) => post.status === "NEEDS_APPROVAL").length,
    nextGeneration: (slots ?? []).find((slot) => ["PROPOSED", "QUEUED", "GENERATING"].includes(slot.status) && slot.scheduled_for >= now) ?? null,
    nextPublish: (posts ?? []).find((post) => post.status === "SCHEDULED" && post.scheduled_for && post.scheduled_for >= now) ?? null,
    health: channels.some((channel) => channel.status === "BLOCKED") ? "Needs attention" : campaign.status === "PAUSED" ? "Paused" : "Healthy",
  };
}

export async function getActiveCampaignAutopilotForWorkspace(workspaceId: string) {
  const { data, error } = await createSupabaseAdminClient().from("campaigns").select("id,brand_id,status").eq("workspace_id", workspaceId).eq("status", "ACTIVE").limit(1).maybeSingle();
  if (error) throw error;
  return data;
}
