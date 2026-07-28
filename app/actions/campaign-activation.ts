"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { getBrandForgePageContext } from "@/lib/brandforge/page-context";

const activationSchema = z.object({ campaignId: z.string().uuid() });

export type CampaignActivationState =
  | { error?: string; result?: never }
  | {
      error?: never;
      result: {
        campaignId: string;
        status: "ACTIVE";
        slotCount: number;
        alreadyActive: boolean;
      };
    };

/**
 * Calls the database transaction that validates a reviewed preview and creates
 * idempotent execution slots. It never materializes a social post or media.
 */
export async function activateCampaignPreview(
  rawInput: z.input<typeof activationSchema>,
): Promise<CampaignActivationState> {
  try {
    const input = activationSchema.parse(rawInput);
    const context = await getBrandForgePageContext();
    if (!context.brand)
      return { error: "Choose a brand before activating a campaign." };
    await requireWorkspaceAccess(context.user.id, context.workspaceId, [
      "OWNER",
      "ADMIN",
      "EDITOR",
    ]);
    const { data, error } = await context.database.rpc(
      "activate_campaign_preview",
      {
        p_campaign_id: input.campaignId,
        p_workspace_id: context.workspaceId,
        p_brand_id: context.brand.id,
        p_actor_id: context.user.id,
      },
    );
    if (error) throw error;
    const result = z
      .object({
        campaignId: z.string().uuid(),
        status: z.literal("ACTIVE"),
        slotCount: z.number().int().nonnegative(),
        alreadyActive: z.boolean(),
      })
      .parse(data);
    revalidatePath("/app/campaigns");
    revalidatePath(`/app/campaigns/${result.campaignId}`);
    return { result };
  } catch (error) {
    console.error("Campaign activation failed", error);
    return {
      error:
        error instanceof Error && error.message
          ? error.message
          : "We could not activate this campaign.",
    };
  }
}
