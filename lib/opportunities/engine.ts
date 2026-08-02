import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { BrandService } from "@/lib/brand-knowledge/brand-service";
import { isAdaptiveOpportunitiesEnabled } from "@/lib/config/features";
import { BusinessClassificationService } from "@/lib/content-intelligence/classification-service";
import { ContextService } from "@/lib/context-hub/context-service";
import { isEligibleOpportunity } from "./eligibility";
import { mergeCandidates } from "./merge";
import { OpportunityScoringService } from "./scoring";
import { OpportunityStore } from "./store";
import type { OpportunityCandidateProvider } from "./types";
import { createOpportunityProviders } from "./providers";

export class OpportunityEngine {
  private readonly store: OpportunityStore;

  constructor(
    private readonly database: SupabaseClient,
    private readonly providers: OpportunityCandidateProvider[] = createOpportunityProviders(),
  ) {
    this.store = new OpportunityStore(database);
  }

  async refreshBrand(brandId: string) {
    const run = await this.store.beginRefresh(brandId);
    if (!run) return { status: "SKIPPED" as const, reason: "already-running" };
    const startedAt = new Date(run.started_at);
    try {
      const now = new Date();
      const [knowledge, context, campaignsResult, classification] =
        await Promise.all([
          new BrandService(this.database).getBrandKnowledge(brandId),
          new ContextService(this.database).getContext(brandId, {
            from: now,
            to: new Date(now.getTime() + 7 * 86_400_000),
            limit: 100,
          }),
          this.database
            .from("campaigns")
            .select("id,name,objective,offer,start_date,end_date")
            .eq("brand_id", brandId)
            .in("status", ["PLANNING", "REVIEW", "APPROVED", "ACTIVE"])
            .or(
              `end_date.is.null,end_date.gte.${now.toISOString().slice(0, 10)}`,
            ),
          isAdaptiveOpportunitiesEnabled()
            ? new BusinessClassificationService(this.database).get(brandId)
            : Promise.resolve(null),
        ]);
      if (campaignsResult.error) throw campaignsResult.error;
      const providerResults = await Promise.all(
        this.providers.map(async (provider) => ({
          provider: provider.id,
          candidates: await provider.collect({
            brandId,
            now,
            knowledge,
            signals: context.signals,
            campaigns: (campaignsResult.data ?? []).map((campaign) => ({
              id: campaign.id,
              name: campaign.name,
              objective: campaign.objective,
              offer: campaign.offer,
              startDate: campaign.start_date,
              endDate: campaign.end_date,
            })),
          }),
        })),
      );
      const candidates = providerResults.flatMap((result) => result.candidates);
      const merged = mergeCandidates(candidates);
      const ranked = new OpportunityScoringService().rank(
        merged,
        now,
        classification,
      );
      const eligible = ranked.filter(isEligibleOpportunity);
      const suppressed = await this.store.suppressedFingerprints(brandId, now);
      const visible = eligible.filter(
        (item) =>
          !suppressed.fingerprints.has(item.fingerprint) &&
          !suppressed.categories.has(item.category),
      );
      const created = await this.store.persist(brandId, visible, startedAt);
      const expired = await this.store.expire(brandId, startedAt);
      await this.logEvents(brandId, created, expired);
      await this.store.finishRefresh(run.id, {
        status: "SUCCEEDED",
        candidates: candidates.length,
        created,
        expired,
        metadata: {
          providers: providerResults.map((result) => ({
            id: result.provider,
            candidates: result.candidates.length,
          })),
          merged: merged.length,
          ineligible: ranked.length - eligible.length,
          suppressed: eligible.length - visible.length,
          businessModel: classification?.businessModel ?? null,
        },
      });
      return {
        status: "SUCCEEDED" as const,
        candidates: candidates.length,
        opportunities: visible.length,
        created,
        expired,
      };
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unknown opportunity refresh error";
      await this.store.finishRefresh(run.id, {
        status: "FAILED",
        error: message,
      });
      throw error;
    }
  }

  async refreshAll() {
    const { data: brands, error } = await this.database
      .from("brands")
      .select("id")
      .in("onboarding_status", ["REVIEW_REQUIRED", "COMPLETE"]);
    if (error) throw error;
    const results = [];
    for (const brand of brands ?? []) {
      try {
        results.push({
          brandId: brand.id,
          ...(await this.refreshBrand(brand.id)),
        });
      } catch (error) {
        results.push({
          brandId: brand.id,
          status: "FAILED" as const,
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }
    return results;
  }

  private async logEvents(brandId: string, created: number, expired: number) {
    if (!created && !expired) return;
    const { data: brand, error } = await this.database
      .from("brands")
      .select("workspace_id")
      .eq("id", brandId)
      .single();
    if (error) throw error;
    const { data: actor, error: actorError } = await this.database
      .from("workspace_members")
      .select("user_id")
      .eq("workspace_id", brand.workspace_id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (actorError) throw actorError;
    if (!actor) return;
    const rows = [
      ...(created
        ? [
            {
              workspace_id: brand.workspace_id,
              user_id: actor.user_id,
              event_type: "OPPORTUNITIES_CREATED",
              quantity: created,
              metadata: { brand_id: brandId },
            },
          ]
        : []),
      ...(expired
        ? [
            {
              workspace_id: brand.workspace_id,
              user_id: actor.user_id,
              event_type: "OPPORTUNITIES_EXPIRED",
              quantity: expired,
              metadata: { brand_id: brandId },
            },
          ]
        : []),
    ];
    const { error: eventError } = await this.database
      .from("usage_events")
      .insert(rows);
    if (eventError) throw eventError;
  }
}

export async function refreshOpportunityBrandSafely(
  database: SupabaseClient,
  brandId: string,
  source: string,
) {
  try {
    return await new OpportunityEngine(database).refreshBrand(brandId);
  } catch (error) {
    console.error("Opportunity refresh failed after source update", {
      brandId,
      source,
      message: error instanceof Error ? error.message : "Unknown error",
    });
    return { status: "FAILED" as const };
  }
}
