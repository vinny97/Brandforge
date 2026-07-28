"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { getBrandForgePageContext } from "@/lib/brandforge/page-context";
import {
  pauseCampaign as pauseCampaignService,
  resumeCampaign as resumeCampaignService,
  setCampaignChannelPaused,
} from "@/lib/campaigns/lifecycle";
import { scheduleCampaignById } from "@/lib/campaigns/scheduler";
import { materializeCampaignGenerationSlot } from "@/lib/campaigns/generation";

const campaignIdSchema = z.string().uuid();
const channelInputSchema = z.object({
  campaignId: z.string().uuid(),
  campaignChannelId: z.string().uuid(),
});

async function campaignContext(campaignId: string) {
  const context = await getBrandForgePageContext();
  await requireWorkspaceAccess(context.user.id, context.workspaceId, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const { data: campaign, error } = await context.database
    .from("campaigns")
    .select("id,brand_id")
    .eq("id", campaignId)
    .eq("workspace_id", context.workspaceId)
    .maybeSingle();
  if (error) throw error;
  if (!campaign) throw new Error("Campaign was not found.");
  if (context.brand && campaign.brand_id !== context.brand.id)
    throw new Error("Choose this Campaign's brand before changing its lifecycle.");
  return context;
}

function refresh(campaignId: string) {
  revalidatePath("/app/campaigns");
  revalidatePath(`/app/campaigns/${campaignId}`);
  revalidatePath("/app/calendar");
  revalidatePath("/app/library");
}

export async function pauseCampaign(campaignId: string) {
  const id = campaignIdSchema.parse(campaignId);
  const context = await campaignContext(id);
  await pauseCampaignService({
    campaignId: id,
    workspaceId: context.workspaceId,
    actorId: context.user.id,
  });
  refresh(id);
}

export async function resumeCampaign(campaignId: string) {
  const id = campaignIdSchema.parse(campaignId);
  const context = await campaignContext(id);
  await resumeCampaignService({
    campaignId: id,
    workspaceId: context.workspaceId,
    actorId: context.user.id,
  });
  refresh(id);
}

export async function pauseCampaignChannel(input: {
  campaignId: string;
  campaignChannelId: string;
}) {
  const parsed = channelInputSchema.parse(input);
  const context = await campaignContext(parsed.campaignId);
  await setCampaignChannelPaused({
    ...parsed,
    workspaceId: context.workspaceId,
    actorId: context.user.id,
    paused: true,
  });
  refresh(parsed.campaignId);
}

export async function resumeCampaignChannel(input: {
  campaignId: string;
  campaignChannelId: string;
}) {
  const parsed = channelInputSchema.parse(input);
  const context = await campaignContext(parsed.campaignId);
  await setCampaignChannelPaused({
    ...parsed,
    workspaceId: context.workspaceId,
    actorId: context.user.id,
    paused: false,
  });
  refresh(parsed.campaignId);
}

/** Claims the earliest open Campaign slot; concurrent calls share the same claim. */
export async function generateCampaignNow(campaignId: string) {
  const id = campaignIdSchema.parse(campaignId);
  const context = await campaignContext(id);
  await scheduleCampaignById(id);
  const { data: slot, error } = await context.database
    .from("campaign_execution_slots")
    .select("id")
    .eq("campaign_id", id)
    .eq("status", "PROPOSED")
    .order("scheduled_for")
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!slot) throw new Error("There is no open Campaign slot to generate.");
  await materializeCampaignGenerationSlot(slot.id);
  refresh(id);
}
