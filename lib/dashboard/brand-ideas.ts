import "server-only";

import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  buildBusinessIdeaDrafts,
  type BusinessIdeaDraft,
  type DashboardBrandIdea,
} from "@/lib/dashboard/brand-idea-templates";

const IDEA_TARGET = 6;
const REFRESH_AFTER_MS = 6 * 24 * 60 * 60 * 1000;

type BrandRow = {
  id: string;
  workspace_id: string;
  name: string;
  industry: string | null;
  short_description: string | null;
  target_audience: string | null;
};

async function brandInputs(database: SupabaseClient, brand: BrandRow) {
  const [{ data: products }, { data: pillars }] = await Promise.all([
    database
      .from("products_services")
      .select("name")
      .eq("brand_id", brand.id)
      .eq("is_active", true)
      .order("updated_at", { ascending: false })
      .limit(4),
    database
      .from("brand_content_pillars")
      .select("name")
      .eq("brand_id", brand.id)
      .eq("is_active", true)
      .order("updated_at", { ascending: false })
      .limit(4),
  ]);
  return {
    brandName: brand.name,
    industry: brand.industry,
    description: brand.short_description,
    audience: brand.target_audience,
    products: (products ?? []).map((item) => item.name),
    pillars: (pillars ?? []).map((item) => item.name),
  };
}

function toDashboardIdea(idea: {
  id: string;
  title: string;
  hook: string | null;
  description: string | null;
  objective: string | null;
  suggested_format: string | null;
  source_reason: string | null;
}): DashboardBrandIdea {
  const hook = idea.hook ?? idea.description ?? "";
  return {
    id: idea.id,
    title: idea.title,
    hook,
    description: idea.description ?? "",
    objective: idea.objective ?? "Build awareness",
    format: idea.suggested_format ?? "INSTAGRAM_PORTRAIT",
    reason: idea.source_reason ?? "Based on the confirmed Brand Brain.",
    prompt: [idea.title, hook].filter(Boolean).join("\n"),
  };
}

function fallbackIdea(
  idea: BusinessIdeaDraft,
  index: number,
): DashboardBrandIdea {
  return toDashboardIdea({
    id: `brand-idea-${index}`,
    title: idea.title,
    hook: idea.hook,
    description: idea.description,
    objective: idea.objective,
    suggested_format: idea.suggestedFormat,
    source_reason: idea.sourceReason,
  });
}

export const getDashboardBrandIdeas = cache(
  async (workspaceId: string): Promise<DashboardBrandIdea[]> => {
    const database = createSupabaseAdminClient();
    const { data: brand, error: brandError } = await database
      .from("brands")
      .select("id,workspace_id,name,industry,short_description,target_audience")
      .eq("workspace_id", workspaceId)
      .in("onboarding_status", ["REVIEW_REQUIRED", "COMPLETE"])
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (brandError) throw brandError;
    if (!brand) return [];
    const { data: ideas, error: ideasError } = await database
      .from("content_ideas")
      .select(
        "id,title,hook,description,objective,suggested_format,source_reason",
      )
      .eq("workspace_id", workspaceId)
      .eq("brand_id", brand.id)
      .eq("status", "SUGGESTED")
      .order("freshness_score", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(8);
    if (ideasError) throw ideasError;
    if (ideas?.length) return ideas.map(toDashboardIdea);
    const drafts = buildBusinessIdeaDrafts(
      await brandInputs(database, brand as BrandRow),
    );
    return drafts.map(fallbackIdea);
  },
);

async function refreshBrandIdeas(
  database: SupabaseClient,
  brand: BrandRow,
  now: Date,
) {
  const { data: current, error: currentError } = await database
    .from("content_ideas")
    .select("id,title,created_at")
    .eq("workspace_id", brand.workspace_id)
    .eq("brand_id", brand.id)
    .eq("status", "SUGGESTED")
    .order("created_at", { ascending: false });
  if (currentError) throw currentError;
  const newest = current?.[0]?.created_at
    ? new Date(current[0].created_at).getTime()
    : 0;
  const fresh = newest > now.getTime() - REFRESH_AFTER_MS;
  if (fresh && (current?.length ?? 0) >= IDEA_TARGET)
    return { brandId: brand.id, status: "SKIPPED" as const, created: 0 };

  if (!fresh && current?.length) {
    const { error } = await database
      .from("content_ideas")
      .update({ status: "ARCHIVED" })
      .eq("workspace_id", brand.workspace_id)
      .eq("brand_id", brand.id)
      .eq("status", "SUGGESTED");
    if (error) throw error;
  }

  const existingTitles = new Set(
    fresh ? (current ?? []).map((idea) => idea.title) : [],
  );
  const remaining = Math.max(
    0,
    IDEA_TARGET - (fresh ? (current?.length ?? 0) : 0),
  );
  const drafts = buildBusinessIdeaDrafts(await brandInputs(database, brand))
    .filter((idea) => !existingTitles.has(idea.title))
    .slice(0, remaining);
  if (!drafts.length)
    return { brandId: brand.id, status: "SKIPPED" as const, created: 0 };
  const { error: insertError } = await database.from("content_ideas").insert(
    drafts.map((idea) => ({
      workspace_id: brand.workspace_id,
      brand_id: brand.id,
      title: idea.title,
      hook: idea.hook,
      description: idea.description,
      objective: idea.objective,
      suggested_format: idea.suggestedFormat,
      recipe_key: idea.recipeKey,
      source_reason: idea.sourceReason,
      freshness_score: idea.freshnessScore,
      status: "SUGGESTED",
    })),
  );
  if (insertError) throw insertError;
  return {
    brandId: brand.id,
    status: "CREATED" as const,
    created: drafts.length,
  };
}

export async function refreshDashboardBrandIdeas(now = new Date()) {
  const database = createSupabaseAdminClient();
  const { data: brands, error } = await database
    .from("brands")
    .select("id,workspace_id,name,industry,short_description,target_audience")
    .in("onboarding_status", ["REVIEW_REQUIRED", "COMPLETE"]);
  if (error) throw error;
  const results = [];
  for (const brand of (brands ?? []) as BrandRow[]) {
    try {
      results.push(await refreshBrandIdeas(database, brand, now));
    } catch (error) {
      results.push({
        brandId: brand.id,
        status: "FAILED" as const,
        created: 0,
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }
  return results;
}
