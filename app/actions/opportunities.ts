"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOpportunityContext } from "@/lib/opportunities/api-context";
import { OpportunityStore } from "@/lib/opportunities/store";
import { isOpportunityEngineV1Enabled } from "@/lib/config/features";
import { recommendedConnectedChannels } from "@/lib/opportunities/presentation";
import { isBusinessIntelligenceAvailableForWorkspace } from "@/lib/opportunities/rollout";

async function ownedOpportunity(id: string) {
  if (!isOpportunityEngineV1Enabled())
    throw new Error("Opportunity Engine is not enabled.");
  const context = await requireOpportunityContext(null, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  if (!context) throw new Error("Brand not found.");
  if (
    !(await isBusinessIntelligenceAvailableForWorkspace(
      context.database,
      context.workspaceId,
    ))
  )
    throw new Error("Business Intelligence is not enabled for this workspace.");
  const opportunity = await new OpportunityStore(context.database).findById(
    context.brand.id,
    id,
  );
  if (!opportunity) throw new Error("Opportunity not found.");
  return { ...context, opportunity };
}

async function logAction(
  context: Awaited<ReturnType<typeof ownedOpportunity>>,
  eventType: string,
) {
  const { error } = await context.database.from("usage_events").insert({
    workspace_id: context.workspaceId,
    user_id: context.user.id,
    event_type: eventType,
    quantity: 1,
    metadata: {
      brand_id: context.brand.id,
      opportunity_id: context.opportunity.id,
      category: context.opportunity.category,
    },
  });
  if (error) throw error;
}

export async function markOpportunityViewed(id: string) {
  const context = await ownedOpportunity(id);
  if (context.opportunity.status !== "NEW") return;
  const { error } = await context.database
    .from("opportunities")
    .update({ status: "VIEWED" })
    .eq("id", id)
    .eq("brand_id", context.brand.id)
    .eq("status", "NEW");
  if (error) throw error;
  await logAction(context, "OPPORTUNITY_VIEWED");
}

export async function recordOpportunityClick(id: string) {
  const context = await ownedOpportunity(id);
  await logAction(context, "OPPORTUNITY_CREATE_CONTENT_CLICKED");
}

export async function beginOpportunityContent(id: string) {
  const context = await ownedOpportunity(id);
  await logAction(context, "OPPORTUNITY_CREATE_CONTENT_CLICKED");
  const { data: connections, error } = await context.database
    .from("social_connections")
    .select("provider")
    .eq("workspace_id", context.workspaceId)
    .eq("status", "ACTIVE");
  if (error) throw error;
  const channels = recommendedConnectedChannels(
    context.opportunity,
    (connections ?? []).map((connection) => connection.provider),
  );
  if (!channels.length)
    throw new Error("Connect a recommended social channel before creating this post.");
  if (channels.includes("INSTAGRAM"))
    redirect(`/app/create?opportunityId=${id}`);
  redirect(`/app/campaigns/new?opportunityId=${encodeURIComponent(id)}`);
}

/** Opens the Campaign planner with an Opportunity's evidence as a suggestion. */
export async function beginOpportunityCampaign(id: string) {
  const context = await ownedOpportunity(id);
  await logAction(context, "OPPORTUNITY_CAMPAIGN_SUGGESTION_ACCEPTED");
  redirect(`/app/campaigns/new?opportunityId=${encodeURIComponent(id)}`);
}

export async function dismissOpportunity(id: string, mode: "ONCE" | "FOREVER") {
  const context = await ownedOpportunity(id);
  if (!["NEW", "VIEWED"].includes(context.opportunity.status)) return;
  if (mode === "FOREVER") {
    const { error } = await context.database
      .from("opportunity_suppressions")
      .upsert(
        {
          brand_id: context.brand.id,
          fingerprint: context.opportunity.fingerprint,
          suppressed_until: null,
        },
        { onConflict: "brand_id,fingerprint" },
      );
    if (error) throw error;
  }
  const { error } = await context.database
    .from("opportunities")
    .update({ status: "DISMISSED" })
    .eq("id", id)
    .eq("brand_id", context.brand.id)
    .in("status", ["NEW", "VIEWED"]);
  if (error) throw error;
  await logAction(
    context,
    mode === "FOREVER"
      ? "OPPORTUNITY_DISMISS_FOREVER"
      : "OPPORTUNITY_DISMISSED",
  );
  revalidateOpportunityPages(id);
}

export async function remindOpportunityTomorrow(id: string) {
  const context = await ownedOpportunity(id);
  if (!["NEW", "VIEWED"].includes(context.opportunity.status)) return;
  const remindAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const suppression = await context.database
    .from("opportunity_suppressions")
    .upsert(
      {
        brand_id: context.brand.id,
        fingerprint: context.opportunity.fingerprint,
        suppressed_until: remindAt.toISOString(),
      },
      { onConflict: "brand_id,fingerprint" },
    );
  if (suppression.error) throw suppression.error;
  const { error } = await context.database
    .from("opportunities")
    .update({ status: "NEW", snoozed_until: remindAt.toISOString() })
    .eq("id", id)
    .eq("brand_id", context.brand.id);
  if (error) throw error;
  await logAction(context, "OPPORTUNITY_REMIND_LATER");
  revalidateOpportunityPages(id);
}

export async function muteOpportunityCategory(id: string) {
  const context = await ownedOpportunity(id);
  const preference = await context.database
    .from("opportunity_category_preferences")
    .upsert(
      {
        brand_id: context.brand.id,
        category: context.opportunity.category,
        muted: true,
      },
      { onConflict: "brand_id,category" },
    );
  if (preference.error) throw preference.error;
  const { error } = await context.database
    .from("opportunities")
    .update({ status: "DISMISSED" })
    .eq("brand_id", context.brand.id)
    .eq("category", context.opportunity.category)
    .in("status", ["NEW", "VIEWED"]);
  if (error) throw error;
  await logAction(context, "OPPORTUNITY_MUTE_CATEGORY");
  revalidateOpportunityPages(id);
}

function revalidateOpportunityPages(id: string) {
  revalidatePath("/app");
  revalidatePath(`/app/opportunities/${id}`);
}
