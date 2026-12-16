"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { loadAdaptiveIdeasContext } from "@/lib/ideas/ideas-service";
import { z } from "zod";
import { getCreativeIntelligenceProvider } from "@/lib/brandforge/provider-registry";
import { getBrandForgePageContext } from "@/lib/brandforge/page-context";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import {
  finalizeCredits,
  reserveCredits,
  reverseCredits,
} from "@/lib/billing/credits";
import type { CreditAction } from "@/lib/billing/credit-costs";
import {
  BrandService,
  serializeBrandKnowledgeForPrompt,
} from "@/lib/brand-knowledge/brand-service";
import { isBrandKnowledgeV2Enabled } from "@/lib/config/features";
import {
  transitionCampaign,
  transitionCampaignItem,
} from "@/lib/campaigns/transitions";

const campaignInputSchema = z.object({
  name: z.string().min(2).max(160),
  objective: z.string().min(2).max(300),
  offer: z.string().max(1_000),
  startDate: z.string().date(),
  endDate: z.string().date(),
  platforms: z
    .array(z.enum(["instagram", "facebook", "linkedin", "tiktok"]))
    .min(1),
  size: z.coerce.number().int().min(1).max(30),
  instructions: z.string().max(2_000),
});

async function withGenerationCredits<T>(input: {
  workspaceId: string;
  userId: string;
  action: CreditAction;
  idempotencyKey: string;
  contentItemId?: string | null;
  operation: () => Promise<T>;
}) {
  await reserveCredits({
    workspaceId: input.workspaceId,
    userId: input.userId,
    action: input.action,
    idempotencyKey: input.idempotencyKey,
    contentItemId: input.contentItemId,
  });
  try {
    const result = await input.operation();
    await finalizeCredits(input.idempotencyKey);
    return result;
  } catch (error) {
    await reverseCredits(input.idempotencyKey, "Generation failed.");
    throw error;
  }
}

export async function brandContext(
  database: Awaited<ReturnType<typeof getBrandForgePageContext>>["database"],
  brandId: string,
) {
  if (isBrandKnowledgeV2Enabled()) {
    return serializeBrandKnowledgeForPrompt(
      await new BrandService(database).getBrandKnowledge(brandId),
    );
  }
  const [brand, facts, audiences, products, pillars, guidelines, preferences] =
    await Promise.all([
      database.from("brands").select("*").eq("id", brandId).single(),
      database
        .from("brand_facts")
        .select("*")
        .eq("brand_id", brandId)
        .neq("approval_status", "REJECTED"),
      database
        .from("brand_audiences")
        .select("*")
        .eq("brand_id", brandId)
        .eq("is_active", true),
      database
        .from("products_services")
        .select("*")
        .eq("brand_id", brandId)
        .eq("is_active", true),
      database
        .from("brand_content_pillars")
        .select("*")
        .eq("brand_id", brandId)
        .eq("is_active", true),
      database
        .from("brand_guidelines")
        .select("*")
        .eq("brand_id", brandId)
        .eq("is_active", true),
      database
        .from("brand_preferences")
        .select("*")
        .eq("brand_id", brandId)
        .neq("status", "REJECTED"),
    ]);
  if (brand.error) throw brand.error;
  return JSON.stringify({
    identity: brand.data,
    facts: facts.data ?? [],
    audiences: audiences.data ?? [],
    offerings: products.data ?? [],
    contentPillars: pillars.data ?? [],
    guidelines: guidelines.data ?? [],
    preferences: preferences.data ?? [],
  });
}

export async function generateContentIdeas() {
  const context = await getBrandForgePageContext();
  await requireWorkspaceAccess(context.user.id, context.workspaceId, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const [recent, resolvedBrandContext, adaptiveContext] = await Promise.all([
    context.database
      .from("creative_versions")
      .select(
        "headline, caption, creative_projects!creative_versions_project_id_fkey!inner(workspace_id)",
      )
      .eq("creative_projects.workspace_id", context.workspaceId)
      .order("created_at", { ascending: false })
      .limit(20),
    brandContext(context.database, context.brand.id),
    loadAdaptiveIdeasContext({
      database: context.database,
      workspaceId: context.workspaceId,
      brandId: context.brand.id,
    }),
  ]);
  const result = await withGenerationCredits({
    workspaceId: context.workspaceId,
    userId: context.user.id,
    action: "CONTENT_IDEA",
    idempotencyKey: `content-ideas:${context.workspaceId}:${randomUUID()}`,
    operation: async () =>
      getCreativeIntelligenceProvider().generateContentIdeas({
        brandContext: resolvedBrandContext,
        recentContent: (recent.data ?? []).map(
          (item) => `${item.headline}\n${item.caption}`,
        ),
        count: 8,
        adaptiveContext,
      }),
  });
  await context.database
    .from("content_ideas")
    .delete()
    .eq("workspace_id", context.workspaceId)
    .eq("brand_id", context.brand.id)
    .eq("status", "SUGGESTED");
  const { error } = await context.database.from("content_ideas").insert(
    result.data.ideas.map((idea) => ({
      workspace_id: context.workspaceId,
      brand_id: context.brand.id,
      title: idea.title,
      hook: idea.hook,
      description: idea.description,
      objective: idea.objective,
      suggested_format: idea.suggestedFormat.toUpperCase(),
      recipe_key: idea.recipeKey,
      source_reason: idea.rationale,
      expected_assets: idea.expectedAssets,
      freshness_score: idea.freshnessScore,
    })),
  );
  if (error) throw error;
  revalidatePath("/app/ideas");
}

export async function dismissContentIdea(formData: FormData) {
  const ideaId = String(formData.get("ideaId") ?? "").trim();
  if (!ideaId) return;
  const context = await getBrandForgePageContext();
  await requireWorkspaceAccess(context.user.id, context.workspaceId, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const { error } = await context.database
    .from("content_ideas")
    .update({ status: "DISMISSED" })
    .eq("id", ideaId)
    .eq("workspace_id", context.workspaceId)
    .eq("brand_id", context.brand.id);
  if (error) throw error;
  revalidatePath("/app/ideas");
}

export async function createCampaign(formData: FormData) {
  const context = await getBrandForgePageContext();
  await requireWorkspaceAccess(context.user.id, context.workspaceId, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const parsed = campaignInputSchema.parse({
    name: formData.get("name"),
    objective: formData.get("objective"),
    offer: formData.get("offer") ?? "",
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    platforms: formData.getAll("platform"),
    size: formData.get("size"),
    instructions: formData.get("instructions") ?? "",
  });
  const { data: campaign, error } = await context.database
    .from("campaigns")
    .insert({
      workspace_id: context.workspaceId,
      brand_id: context.brand.id,
      name: parsed.name,
      objective: parsed.objective,
      offer: parsed.offer,
      start_date: parsed.startDate,
      end_date: parsed.endDate,
      platforms: parsed.platforms.map((platform) => platform.toUpperCase()),
      status: transitionCampaign("DRAFT", "PLANNING"),
      created_by_user_id: context.user.id,
    })
    .select("id")
    .single();
  if (error) throw error;

  try {
    const plan = await withGenerationCredits({
      workspaceId: context.workspaceId,
      userId: context.user.id,
      action: "CONTENT_PLAN",
      idempotencyKey: `campaign-plan:${campaign.id}`,
      contentItemId: campaign.id,
      operation: async () =>
        getCreativeIntelligenceProvider().generateCampaignStrategy({
          brandContext: await brandContext(context.database, context.brand.id),
          brief: [
            parsed.objective,
            parsed.offer,
            parsed.instructions,
            `Dates: ${parsed.startDate} to ${parsed.endDate}`,
          ]
            .filter(Boolean)
            .join("\n"),
          platforms: parsed.platforms,
          size: parsed.size,
        }),
    });
    const start = new Date(`${parsed.startDate}T12:00:00Z`);
    await context.database.from("campaign_items").insert(
      plan.data.items.map((item) => ({
        campaign_id: campaign.id,
        sequence_number: item.sequenceNumber,
        planned_date: new Date(
          start.getTime() + item.plannedOffsetDays * 86_400_000,
        )
          .toISOString()
          .slice(0, 10),
        platform: item.platform.toUpperCase(),
        creative_type: item.creativeType.toUpperCase(),
        recipe_key: item.recipeKey,
        objective: item.objective,
        brief: item.brief,
        status: "PLANNED",
      })),
    );
    await context.database
      .from("campaigns")
      .update({
        strategy: plan.data,
        status: transitionCampaign("PLANNING", "REVIEW"),
      })
      .eq("id", campaign.id);
  } catch (planningError) {
    await context.database
      .from("campaigns")
      .update({ status: transitionCampaign("PLANNING", "FAILED") })
      .eq("id", campaign.id);
    throw planningError;
  }
  redirect(`/app/campaigns/${campaign.id}`);
}

export async function generateCampaignItem(itemId: string) {
  const context = await getBrandForgePageContext();
  const { data: item, error } = await context.database
    .from("campaign_items")
    .select("*, campaigns!inner(*)")
    .eq("id", itemId)
    .single();
  if (error) throw error;
  const campaign = item.campaigns as unknown as {
    id: string;
    workspace_id: string;
    brand_id: string;
    name: string;
  };
  await requireWorkspaceAccess(context.user.id, campaign.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  if (item.project_id) redirect(`/app/projects/${item.project_id}`);
  const outputFormat =
    item.creative_type === "STORY" || item.creative_type === "SHORT_REEL"
      ? "INSTAGRAM_STORY"
      : item.platform === "LINKEDIN"
        ? "LINKEDIN_SQUARE"
        : "INSTAGRAM_PORTRAIT";
  const { data: project, error: projectError } = await context.database
    .from("creative_projects")
    .insert({
      workspace_id: campaign.workspace_id,
      brand_id: campaign.brand_id,
      campaign_id: campaign.id,
      title: `${campaign.name}: ${item.brief}`.slice(0, 160),
      objective: item.objective || "Campaign",
      offer: item.brief,
      output_format: outputFormat,
      creative_type: item.creative_type,
      platform: item.platform,
      status: "QUEUED",
      created_by_user_id: context.user.id,
    })
    .select("id")
    .single();
  if (projectError) throw projectError;
  const idempotencyKey = `campaign:${item.id}:${randomUUID()}`;
  const creditAction: CreditAction =
    item.creative_type === "SHORT_REEL"
      ? "SHORT_VIDEO"
      : item.creative_type === "CAROUSEL"
        ? "CAROUSEL_GENERATION"
        : "SINGLE_IMAGE_POST";
  try {
    await reserveCredits({
      workspaceId: campaign.workspace_id,
      userId: context.user.id,
      action: creditAction,
      idempotencyKey,
      contentItemId: project.id,
      metadata: { campaignId: campaign.id, campaignItemId: item.id },
    });
  } catch (creditError) {
    await context.database
      .from("creative_projects")
      .delete()
      .eq("id", project.id);
    throw creditError;
  }
  const { error: jobError } = await context.database
    .from("generation_jobs")
    .insert({
      workspace_id: campaign.workspace_id,
      brand_id: campaign.brand_id,
      campaign_id: campaign.id,
      project_id: project.id,
      job_type: "CREATIVE_PLANNING",
      status: "QUEUED",
      idempotency_key: idempotencyKey,
      input_payload: { userId: context.user.id, mode: "INITIAL" },
    });
  if (jobError) {
    await reverseCredits(idempotencyKey, "Generation was not queued.");
    await context.database
      .from("creative_projects")
      .delete()
      .eq("id", project.id);
    throw jobError;
  }
  await context.database
    .from("campaign_items")
    .update({
      project_id: project.id,
      status: transitionCampaignItem("PLANNED", "GENERATING"),
    })
    .eq("id", item.id);
  redirect(`/app/projects/${project.id}`);
}

export async function setBrandFactStatus(
  factId: string,
  status: "CONFIRMED" | "REJECTED",
) {
  const context = await getBrandForgePageContext();
  await requireWorkspaceAccess(context.user.id, context.workspaceId, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const { error } = await context.database
    .from("brand_facts")
    .update({ approval_status: status, origin: "CONFIRMED" })
    .eq("id", factId)
    .eq("brand_id", context.brand.id);
  if (error) throw error;
  revalidatePath("/app/brand/brain");
}

export async function setBrandPreferenceStatus(
  preferenceId: string,
  status: "CONFIRMED" | "REJECTED",
) {
  const context = await getBrandForgePageContext();
  const { error } = await context.database
    .from("brand_preferences")
    .update({ status, confidence: status === "CONFIRMED" ? 1 : 0 })
    .eq("id", preferenceId)
    .eq("brand_id", context.brand.id);
  if (error) throw error;
  revalidatePath("/app/brand/learning");
}
