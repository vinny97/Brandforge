import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Opportunity,
  OpportunityCategory,
  OpportunityMetadata,
  OpportunityPriority,
  OpportunityStatus,
  ScoredOpportunity,
} from "./types";

type OpportunityRow = {
  id: string;
  brand_id: string;
  title: string;
  summary: string;
  category: OpportunityCategory;
  priority: OpportunityPriority;
  score: number;
  confidence: number | string;
  status: OpportunityStatus;
  expires_at: string;
  fingerprint: string;
  snoozed_until: string | null;
  generated_project_id: string | null;
  metadata: OpportunityMetadata;
  created_at: string;
};

export function opportunityFromRow(row: OpportunityRow): Opportunity {
  const metadata = row.metadata ?? {
    reasons: [],
    recommendedFormats: [],
    context: {},
    sourceIds: [],
    subjects: [],
  };
  return {
    id: row.id,
    brandId: row.brand_id,
    title: row.title,
    summary: row.summary,
    category: row.category,
    priority: row.priority,
    score: row.score,
    confidence: Number(row.confidence),
    status: row.status,
    expiresAt: new Date(row.expires_at),
    reasons: metadata.reasons ?? [],
    recommendedFormats: metadata.recommendedFormats ?? [],
    context: metadata.context ?? {},
    createdAt: new Date(row.created_at),
    fingerprint: row.fingerprint,
    snoozedUntil: row.snoozed_until ? new Date(row.snoozed_until) : null,
    generatedProjectId: row.generated_project_id,
    metadata,
    supports: metadata.supports ?? [],
  };
}

export class OpportunityStore {
  constructor(private readonly database: SupabaseClient) {}

  async beginRefresh(brandId: string) {
    const staleBefore = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    const { error: staleError } = await this.database
      .from("opportunity_refresh_logs")
      .update({
        status: "FAILED",
        completed_at: new Date().toISOString(),
        error_message: "Refresh lease expired.",
      })
      .eq("brand_id", brandId)
      .eq("status", "RUNNING")
      .lt("started_at", staleBefore);
    if (staleError) throw staleError;
    const { data, error } = await this.database
      .from("opportunity_refresh_logs")
      .insert({ brand_id: brandId })
      .select("id,started_at")
      .maybeSingle();
    if (error) {
      if (error.code === "23505") return null;
      throw error;
    }
    return data as { id: string; started_at: string };
  }

  async finishRefresh(
    id: string,
    result: {
      status: "SUCCEEDED" | "FAILED" | "SKIPPED";
      candidates?: number;
      created?: number;
      expired?: number;
      error?: string;
      metadata?: Record<string, unknown>;
    },
  ) {
    const { error } = await this.database
      .from("opportunity_refresh_logs")
      .update({
        status: result.status,
        completed_at: new Date().toISOString(),
        candidates_collected: result.candidates ?? 0,
        opportunities_created: result.created ?? 0,
        opportunities_expired: result.expired ?? 0,
        error_message: result.error?.slice(0, 1000) ?? null,
        metadata: result.metadata ?? {},
      })
      .eq("id", id);
    if (error) throw error;
  }

  async suppressedFingerprints(brandId: string, now: Date) {
    const [
      { data: suppressions, error },
      { data: preferences, error: preferenceError },
    ] = await Promise.all([
      this.database
        .from("opportunity_suppressions")
        .select("fingerprint,suppressed_until")
        .eq("brand_id", brandId),
      this.database
        .from("opportunity_category_preferences")
        .select("category")
        .eq("brand_id", brandId)
        .eq("muted", true),
    ]);
    if (error) throw error;
    if (preferenceError) throw preferenceError;
    return {
      fingerprints: new Set(
        (suppressions ?? [])
          .filter(
            (item) =>
              !item.suppressed_until ||
              new Date(item.suppressed_until).getTime() > now.getTime(),
          )
          .map((item) => item.fingerprint),
      ),
      categories: new Set(
        (preferences ?? []).map((item) => item.category as OpportunityCategory),
      ),
    };
  }

  async persist(brandId: string, items: ScoredOpportunity[], seenAt: Date) {
    const fingerprints = items.map((item) => item.fingerprint);
    const { data: existing, error: existingError } = fingerprints.length
      ? await this.database
          .from("opportunities")
          .select("fingerprint,status")
          .eq("brand_id", brandId)
          .in("fingerprint", fingerprints)
      : { data: [], error: null };
    if (existingError) throw existingError;
    const existingByFingerprint = new Map(
      (existing ?? []).map((item) => [item.fingerprint, item.status]),
    );
    let created = 0;
    for (const item of items) {
      const previous = existingByFingerprint.get(item.fingerprint);
      if (!previous) created += 1;
      const status =
        previous &&
        ["VIEWED", "GENERATED", "SCHEDULED", "PUBLISHED", "DISMISSED"].includes(previous)
          ? previous
          : "NEW";
      const metadata: OpportunityMetadata = {
        reasons: item.reasons,
        recommendedFormats: item.recommendedFormats,
        context: item.context,
        sourceIds: item.sourceIds,
        subjects: item.subjects,
        audience: item.audience,
        products: item.products ?? [],
        services: item.services ?? [],
        supports: item.supports ?? [],
        startsAt: item.startsAt?.toISOString(),
      };
      const { error } = await this.database.from("opportunities").upsert(
        {
          brand_id: brandId,
          title: item.title,
          summary: item.summary,
          category: item.category,
          priority: item.priority,
          score: item.score,
          confidence: item.confidence,
          status,
          expires_at: item.expiresAt.toISOString(),
          fingerprint: item.fingerprint,
          last_seen_at: seenAt.toISOString(),
          metadata,
        },
        { onConflict: "brand_id,fingerprint" },
      );
      if (error) throw error;
    }
    return created;
  }

  async expire(brandId: string, refreshStartedAt: Date) {
    const now = new Date().toISOString();
    const activeStatuses = ["NEW", "VIEWED"];
    const due = await this.database
      .from("opportunities")
      .update({ status: "EXPIRED" })
      .eq("brand_id", brandId)
      .in("status", activeStatuses)
      .or(
        `expires_at.lte.${now},last_seen_at.lt.${refreshStartedAt.toISOString()}`,
      )
      .select("id");
    if (due.error) throw due.error;
    return due.data?.length ?? 0;
  }

  async listActive(input: {
    brandId: string;
    category?: OpportunityCategory;
    priority?: OpportunityPriority;
    limit?: number;
    prioritizeNext24Hours?: boolean;
  }) {
    const now = new Date().toISOString();
    let query = this.database
      .from("opportunities")
      .select("*")
      .eq("brand_id", input.brandId)
      .in("status", ["NEW", "VIEWED"])
      .gt("expires_at", now)
      .or(`snoozed_until.is.null,snoozed_until.lte.${now}`)
      .order("score", { ascending: false })
      .order("expires_at", { ascending: true })
      .limit(
        input.prioritizeNext24Hours ? 100 : Math.min(input.limit ?? 20, 100),
      );
    if (input.category) query = query.eq("category", input.category);
    if (input.priority) query = query.eq("priority", input.priority);
    const { data, error } = await query;
    if (error) throw error;
    const opportunities = (data ?? []).map((row) =>
      opportunityFromRow(row as OpportunityRow),
    );
    if (!input.prioritizeNext24Hours) return opportunities;
    const tomorrow = Date.now() + 24 * 60 * 60 * 1000;
    return opportunities
      .sort((a, b) => {
        const aStarts = a.metadata.startsAt
          ? new Date(a.metadata.startsAt).getTime()
          : Number.POSITIVE_INFINITY;
        const bStarts = b.metadata.startsAt
          ? new Date(b.metadata.startsAt).getTime()
          : Number.POSITIVE_INFINITY;
        const aToday = aStarts <= tomorrow ? 1 : 0;
        const bToday = bStarts <= tomorrow ? 1 : 0;
        return bToday - aToday || b.score - a.score;
      })
      .slice(0, Math.min(input.limit ?? 20, 100));
  }

  async findById(brandId: string, id: string) {
    const { data, error } = await this.database
      .from("opportunities")
      .select("*")
      .eq("brand_id", brandId)
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return data ? opportunityFromRow(data as OpportunityRow) : null;
  }

  async findVisibleById(brandId: string, id: string) {
    const { data, error } = await this.database
      .from("opportunities")
      .select("*")
      .eq("brand_id", brandId)
      .eq("id", id)
      .not("status", "in", '("DISMISSED","EXPIRED")')
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    if (error) throw error;
    return data ? opportunityFromRow(data as OpportunityRow) : null;
  }
}
