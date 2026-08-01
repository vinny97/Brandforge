import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Brand } from "@/lib/domain/types";
import {
  updateBrandKnowledgeSchema,
  type UpdateBrandKnowledgeDTO,
} from "./schemas";
import type {
  BrandKnowledge,
  BusinessGoal,
  ContextPreference,
  OperatingHoursEntry,
  SeasonalProduct,
} from "./types";
import type { ContextLocation, SportsInterest } from "@/lib/context-hub/types";

const asRows = <T>(value: T[] | null) => value ?? [];

export class BrandService {
  constructor(private readonly database: SupabaseClient) {}

  validateKnowledge(input: unknown): UpdateBrandKnowledgeDTO {
    return updateBrandKnowledgeSchema.parse(input);
  }

  async getBrandKnowledge(brandId: string): Promise<BrandKnowledge> {
    const [
      brandResult,
      tagsResult,
      goalsResult,
      contextResult,
      seasonalResult,
      hoursResult,
      offeringsResult,
      locationResult,
      sportsInterestsResult,
      updatesResult,
      localEventsResult,
    ] = await Promise.all([
      this.database.from("brands").select("*").eq("id", brandId).single(),
      this.database
        .from("brand_industry_tags")
        .select("tag")
        .eq("brand_id", brandId)
        .order("tag"),
      this.database
        .from("brand_goals")
        .select("id, goal_type, priority")
        .eq("brand_id", brandId)
        .order("priority", { ascending: false }),
      this.database
        .from("brand_context_preferences")
        .select("id, category, enabled, priority")
        .eq("brand_id", brandId)
        .order("priority", { ascending: false }),
      this.database
        .from("brand_seasonal_products")
        .select("id, product_name, start_month, end_month, description, active")
        .eq("brand_id", brandId)
        .order("start_month"),
      this.database
        .from("brand_operating_hours")
        .select("id, day_of_week, opens_at, closes_at, closed, service_periods")
        .eq("brand_id", brandId)
        .order("day_number"),
      this.database
        .from("products_services")
        .select("*")
        .eq("brand_id", brandId)
        .eq("is_active", true),
      this.database
        .from("context_locations")
        .select("*")
        .eq("brand_id", brandId)
        .maybeSingle(),
      this.database
        .from("brand_sports_interests")
        .select("*")
        .eq("brand_id", brandId)
        .order("priority", { ascending: false }),
      this.database
        .from("brand_facts")
        .select("value_text,value_json,updated_at")
        .eq("brand_id", brandId)
        .eq("fact_type", "BUSINESS_UPDATE")
        .eq("approval_status", "CONFIRMED")
        .order("updated_at", { ascending: false })
        .limit(12),
      this.database
        .from("brand_local_events")
        .select("id,name,description,starts_at,ends_at,product_service_id,campaign_id,active")
        .eq("brand_id", brandId)
        .order("starts_at"),
    ]);
    if (brandResult.error) throw brandResult.error;
    for (const result of [
      tagsResult,
      goalsResult,
      contextResult,
      seasonalResult,
      hoursResult,
      offeringsResult,
      locationResult,
      sportsInterestsResult,
      updatesResult,
      localEventsResult,
    ]) {
      if (result.error) throw result.error;
    }

    const brand = brandResult.data as Brand & {
      business_type?: BrandKnowledge["businessProfile"]["businessType"];
      brand_voice_summary?: string | null;
    };
    const offerings = asRows(
      offeringsResult.data as Array<Record<string, unknown>> | null,
    );
    return {
      businessProfile: {
        businessType: brand.business_type ?? null,
        industryTags: asRows(tagsResult.data).map((row) => row.tag),
        name: brand.name,
        industry: brand.industry,
        shortDescription: brand.short_description,
        detailedDescription: brand.detailed_description,
        websiteUrl: brand.website_url,
      },
      voice: {
        summary: brand.brand_voice_summary ?? brand.brand_voice,
        guidelines: brand.brand_guidelines,
        requiredPhrases: brand.required_phrases ?? [],
        prohibitedWords: brand.prohibited_words ?? [],
      },
      audience: { description: brand.target_audience },
      goals: asRows(goalsResult.data).map(
        (row) =>
          ({
            id: row.id,
            goalType: row.goal_type,
            priority: row.priority,
          }) as BusinessGoal,
      ),
      contextPreferences: asRows(contextResult.data).map(
        (row) =>
          ({
            id: row.id,
            category: row.category,
            enabled: row.enabled,
            priority: row.priority,
          }) as ContextPreference,
      ),
      primaryLocation: locationResult.data
        ? ({
            id: locationResult.data.id,
            provider: locationResult.data.provider,
            providerLocationId: locationResult.data.provider_location_id,
            locationKey: locationResult.data.location_key,
            displayName: locationResult.data.display_name,
            latitude: Number(locationResult.data.latitude),
            longitude: Number(locationResult.data.longitude),
            countryCode: locationResult.data.country_code,
            subdivisionCode: locationResult.data.subdivision_code,
            timezone: locationResult.data.timezone,
          } as ContextLocation)
        : null,
      sportsInterests: asRows(sportsInterestsResult.data).map(
        (row) =>
          ({
            id: row.id,
            sport: row.sport,
            entityType: row.entity_type,
            provider: row.provider,
            providerEntityId: row.provider_entity_id,
            name: row.name,
            enabled: row.enabled,
            priority: row.priority,
          }) as SportsInterest,
      ),
      seasonalProducts: asRows(seasonalResult.data).map(
        (row) =>
          ({
            id: row.id,
            productName: row.product_name,
            startMonth: row.start_month,
            endMonth: row.end_month,
            description: row.description,
            active: row.active,
          }) as SeasonalProduct,
      ),
      operatingHours: asRows(hoursResult.data).map(
        (row) =>
          ({
            id: row.id,
            dayOfWeek: row.day_of_week,
            opensAt: row.opens_at?.slice(0, 5) ?? null,
            closesAt: row.closes_at?.slice(0, 5) ?? null,
            closed: row.closed,
            servicePeriods: row.service_periods ?? [],
        }) as OperatingHoursEntry,
      ),
      localEvents: asRows(localEventsResult.data).map((event) => ({
        id: event.id,
        name: event.name,
        description: event.description,
        startsAt: event.starts_at,
        endsAt: event.ends_at,
        productOrServiceId: event.product_service_id,
        campaignId: event.campaign_id,
        active: event.active,
      })),
      currentUpdates: asRows(updatesResult.data).flatMap((update) => {
        if (!update.value_text) return [];
        const value = (update.value_json ?? {}) as Record<string, unknown>;
        return [{
          text: update.value_text,
          urgency: value.urgency === "TIME_SENSITIVE" ? "TIME_SENSITIVE" : "NORMAL",
          effectiveDate: typeof value.effectiveDate === "string" ? value.effectiveDate : null,
        }];
      }),
      assets: {
        logoAssetId: brand.logo_asset_id,
        primaryColour: brand.primary_colour,
        secondaryColour: brand.secondary_colour,
        accentColour: brand.accent_colour,
        visualStyle: brand.visual_style,
      },
      products: offerings.filter((item) => item.type === "PRODUCT"),
      services: offerings.filter((item) => item.type === "SERVICE"),
    };
  }

  async updateBrandKnowledge(input: {
    brandId: string;
    workspaceId: string;
    userId: string;
    knowledge: unknown;
  }): Promise<BrandKnowledge> {
    const knowledge = this.validateKnowledge(input.knowledge);
    const { error: brandError } = await this.database
      .from("brands")
      .update({ business_type: knowledge.businessProfile.businessType })
      .eq("id", input.brandId)
      .eq("workspace_id", input.workspaceId);
    if (brandError) throw brandError;

    await this.replaceRows(
      "brand_industry_tags",
      input.brandId,
      knowledge.businessProfile.industryTags.map((tag) => ({
        brand_id: input.brandId,
        tag,
      })),
    );
    await this.replaceRows(
      "brand_goals",
      input.brandId,
      knowledge.goals.map((goal) => ({
        brand_id: input.brandId,
        goal_type: goal.goalType,
        priority: goal.priority,
      })),
    );
    await this.replaceRows(
      "brand_context_preferences",
      input.brandId,
      knowledge.contextPreferences.map((preference) => ({
        brand_id: input.brandId,
        category: preference.category,
        enabled: preference.enabled,
        priority: preference.priority,
      })),
    );
    if (knowledge.primaryLocation) {
      const location = knowledge.primaryLocation;
      const { error: locationError } = await this.database
        .from("context_locations")
        .upsert(
          {
            brand_id: input.brandId,
            provider: location.provider,
            provider_location_id: location.providerLocationId,
            location_key: location.locationKey,
            display_name: location.displayName,
            latitude: location.latitude,
            longitude: location.longitude,
            country_code: location.countryCode,
            subdivision_code: location.subdivisionCode,
            timezone: location.timezone,
          },
          { onConflict: "brand_id" },
        );
      if (locationError) throw locationError;
    } else {
      const { error: locationError } = await this.database
        .from("context_locations")
        .delete()
        .eq("brand_id", input.brandId);
      if (locationError) throw locationError;
    }
    await this.replaceRows(
      "brand_sports_interests",
      input.brandId,
      knowledge.sportsInterests.map((interest) => ({
        brand_id: input.brandId,
        sport: interest.sport,
        entity_type: interest.entityType,
        provider: interest.provider,
        provider_entity_id: interest.providerEntityId,
        name: interest.name,
        enabled: interest.enabled,
        priority: interest.priority,
      })),
    );
    await this.replaceRows(
      "brand_seasonal_products",
      input.brandId,
      knowledge.seasonalProducts.map((product) => ({
        brand_id: input.brandId,
        product_name: product.productName,
        start_month: product.startMonth,
        end_month: product.endMonth,
        description: product.description,
        active: product.active,
      })),
    );
    await this.replaceRows(
      "brand_operating_hours",
      input.brandId,
      knowledge.operatingHours.map((hours) => ({
        brand_id: input.brandId,
        day_of_week: hours.dayOfWeek,
        opens_at: hours.closed ? null : hours.opensAt,
        closes_at: hours.closed ? null : hours.closesAt,
        closed: hours.closed,
        service_periods: hours.servicePeriods,
      })),
    );
    await this.replaceRows(
      "brand_local_events",
      input.brandId,
      knowledge.localEvents.map((event) => ({
        brand_id: input.brandId,
        name: event.name,
        description: event.description,
        starts_at: event.startsAt,
        ends_at: event.endsAt,
        product_service_id: event.productOrServiceId,
        campaign_id: event.campaignId,
        active: event.active,
      })),
    );

    const events = [
      "BRAND_KNOWLEDGE_BUSINESS_TYPE_SELECTED",
      ...(knowledge.goals.length ? ["BRAND_KNOWLEDGE_GOALS_UPDATED"] : []),
      ...(knowledge.contextPreferences.length
        ? ["BRAND_KNOWLEDGE_CONTEXT_UPDATED"]
        : []),
      ...(knowledge.primaryLocation ? ["CONTEXT_HUB_LOCATION_UPDATED"] : []),
      ...(knowledge.sportsInterests.length
        ? ["CONTEXT_HUB_SPORTS_INTERESTS_UPDATED"]
        : []),
      ...(knowledge.seasonalProducts.length
        ? ["BRAND_KNOWLEDGE_SEASONAL_PRODUCTS_UPDATED"]
        : []),
      ...(knowledge.localEvents.length
        ? ["BUSINESS_INTELLIGENCE_LOCAL_EVENTS_UPDATED"]
        : []),
    ];
    const { error: telemetryError } = await this.database
      .from("usage_events")
      .insert(
        events.map((eventType) => ({
          workspace_id: input.workspaceId,
          user_id: input.userId,
          event_type: eventType,
          quantity: 1,
          metadata: { brand_id: input.brandId },
        })),
      );
    if (telemetryError) throw telemetryError;
    return this.getBrandKnowledge(input.brandId);
  }

  private async replaceRows(
    table: string,
    brandId: string,
    rows: Array<Record<string, unknown>>,
  ) {
    const { error: deleteError } = await this.database
      .from(table)
      .delete()
      .eq("brand_id", brandId);
    if (deleteError) throw deleteError;
    if (!rows.length) return;
    const { error: insertError } = await this.database.from(table).insert(rows);
    if (insertError) throw insertError;
  }
}

export function serializeBrandKnowledgeForPrompt(knowledge: BrandKnowledge) {
  return JSON.stringify({
    businessProfile: knowledge.businessProfile,
    voice: knowledge.voice,
    audience: knowledge.audience,
    goals: knowledge.goals,
    contextPreferences: knowledge.contextPreferences.filter(
      (preference) => preference.enabled,
    ),
    seasonalProducts: knowledge.seasonalProducts.filter(
      (product) => product.active,
    ),
    operatingHours: knowledge.operatingHours,
    localEvents: knowledge.localEvents.filter((event) => event.active),
    currentUpdates: knowledge.currentUpdates ?? [],
    assets: knowledge.assets,
    products: knowledge.products,
    services: knowledge.services,
  });
}
