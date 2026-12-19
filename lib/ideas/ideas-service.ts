import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { BusinessClassificationService } from "@/lib/content-intelligence/classification-service";
import { getOutcomeLearning } from "@/lib/content-intelligence/outcome-feedback";
import { ContextService } from "@/lib/context-hub/context-service";
import { buildAdaptiveIdeasContext, type AdaptiveIdeasContext } from "./adaptive-context";
import { dissectBusiness } from "./business-dissection";

/** Expands an inclusive month range (1-12) into a month list, handling year wrap. */
export function activeMonthsForRange(
  startMonth: number | null,
  endMonth: number | null,
): number[] {
  if (
    startMonth === null ||
    endMonth === null ||
    !Number.isInteger(startMonth) ||
    !Number.isInteger(endMonth) ||
    startMonth < 1 ||
    startMonth > 12 ||
    endMonth < 1 ||
    endMonth > 12
  ) {
    return [];
  }
  const months: number[] = [];
  let month = startMonth;
  for (let guard = 0; guard <= 12; guard += 1) {
    months.push(month);
    if (month === endMonth) break;
    month = month === 12 ? 1 : month + 1;
  }
  return months;
}

export async function loadAdaptiveIdeasContext(input: {
  database: SupabaseClient;
  workspaceId: string;
  brandId: string;
  now?: Date;
}): Promise<AdaptiveIdeasContext> {
  const now = input.now ?? new Date();
  const horizon = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const [
    brandResult,
    productsResult,
    seasonalResult,
    factsResult,
    locationResult,
    sportsInterestsResult,
    classification,
    contextResult,
    outcomeLearning,
    ideaHistoryResult,
    opportunitiesResult,
  ] = await Promise.all([
    input.database
      .from("brands")
      .select(
        "id,name,industry,short_description,detailed_description,website_url",
      )
      .eq("id", input.brandId)
      .maybeSingle(),
    input.database
      .from("products_services")
      .select("name,description,type,category")
      .eq("brand_id", input.brandId)
      .eq("is_active", true)
      .limit(40),
    input.database
      .from("brand_seasonal_products")
      .select("product_name,start_month,end_month,description")
      .eq("brand_id", input.brandId)
      .eq("active", true)
      .limit(20),
    input.database
      .from("brand_facts")
      .select("fact_key,fact_value")
      .eq("brand_id", input.brandId)
      .neq("approval_status", "REJECTED")
      .limit(30),
    input.database
      .from("context_locations")
      .select("country_code")
      .eq("brand_id", input.brandId)
      .limit(1)
      .maybeSingle(),
    input.database
      .from("brand_sports_interests")
      .select("id")
      .eq("brand_id", input.brandId)
      .eq("enabled", true)
      .limit(1),
    new BusinessClassificationService(input.database)
      .get(input.brandId)
      .catch(() => null),
    new ContextService(input.database)
      .getContext(input.brandId, { from: now, to: horizon, limit: 40 })
      .catch(() => ({ signals: [] })),
    getOutcomeLearning({
      database: input.database,
      workspaceId: input.workspaceId,
      brandId: input.brandId,
    }).catch(() => null),
    input.database
      .from("content_ideas")
      .select("status,recipe_key,suggested_format,source_reason")
      .eq("workspace_id", input.workspaceId)
      .eq("brand_id", input.brandId)
      .in("status", ["USED", "SELECTED", "DISMISSED"])
      .order("updated_at", { ascending: false })
      .limit(40),
    input.database
      .from("brand_opportunities")
      .select("title,summary,category")
      .eq("brand_id", input.brandId)
      .in("status", ["ACTIVE", "SUGGESTED"])
      .order("score", { ascending: false })
      .limit(5),
  ]);

  const locationRecord = locationResult.data as {
    country_code?: string | null;
  } | null;

  const brand = brandResult.data;
  const dissection = dissectBusiness({
    brand: {
      name: brand?.name ?? "Brand",
      industry: brand?.industry ?? null,
      shortDescription: brand?.short_description ?? null,
      detailedDescription: brand?.detailed_description ?? null,
      websiteUrl: brand?.website_url ?? null,
      countryCode: locationRecord?.country_code ?? null,
    },
    products: (productsResult.data ?? []).map((item) => ({
      name: item.name,
      description: item.description,
      type: item.type,
      category: item.category,
    })),
    seasonalProducts: (seasonalResult.data ?? []).map((item) => ({
      productName: item.product_name,
      seasonOrEvent: item.description ?? null,
      activeMonths: activeMonthsForRange(item.start_month, item.end_month),
    })),
    facts: (factsResult.data ?? []).map((fact) => ({
      key: fact.fact_key,
      value: fact.fact_value,
    })),
    classification,
  });

  // Auto-seed geo-appropriate sports leagues when a sports bar has none configured yet.
  if (
    dissection.isSportsVenue &&
    !(sportsInterestsResult.data?.length) &&
    dissection.recommendedSportsLeagues.length
  ) {
    try {
      await input.database.from("brand_sports_interests").upsert(
        dissection.recommendedSportsLeagues.map((league) => ({
          brand_id: input.brandId,
          sport: league.sport,
          entity_type: league.entityType,
          provider: league.provider,
          provider_entity_id: league.providerEntityId,
          name: league.name,
          enabled: true,
          priority: league.priority,
        })),
        { onConflict: "brand_id,provider,provider_entity_id" },
      );
    } catch {
      // Non-fatal if sports enum migration or permissions are not applied yet.
    }
  }

  const opportunitySummaries = (opportunitiesResult.data ?? []).map(
    (item) => `${item.category}: ${item.title} — ${item.summary}`,
  );

  return buildAdaptiveIdeasContext({
    dissection,
    signals: contextResult.signals,
    opportunitySummaries,
    outcomeLearning,
    ideaHistory: ideaHistoryResult.data ?? [],
    now,
  });
}
