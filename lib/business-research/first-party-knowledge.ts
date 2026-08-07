/**
 * First-party Brand Knowledge enrichment.
 *
 * Persists Firecrawl-derived creative evidence into brand_facts /
 * brand_proof_points / business_fact_evidence without overwriting
 * customer-confirmed knowledge.
 *
 * source_scope is always FIRST_PARTY for this path.
 */

import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { BusinessResearchResult } from "./contracts";
import {
  extractCreativeEvidence,
  type CreativeEvidenceItem,
  type CreativeEvidencePack,
} from "./creative-evidence-extractor";
import { publicBusinessProfileUrls } from "./social-profiles";

export type FirstPartyKnowledgePersistResult = {
  evidenceCount: number;
  factsUpserted: number;
  proofPointsUpserted: number;
  socialProfilesStored: number;
  skippedConfirmed: number;
  warnings: string[];
};

function socialPlatform(url: string) {
  if (/instagram\.com/i.test(url)) return "INSTAGRAM";
  if (/facebook\.com/i.test(url)) return "FACEBOOK";
  if (/linkedin\.com/i.test(url)) return "LINKEDIN";
  if (/tiktok\.com/i.test(url)) return "TIKTOK";
  if (/youtube\.com/i.test(url)) return "YOUTUBE";
  if (/(?:x\.com|twitter\.com)/i.test(url)) return "X";
  if (/pinterest\./i.test(url)) return "PINTEREST";
  if (/google\.com\/maps/i.test(url)) return "GOOGLE";
  return null;
}

function confidenceLabel(score: number): "HIGH" | "MEDIUM" | "LOW" {
  if (score >= 0.7) return "HIGH";
  if (score >= 0.48) return "MEDIUM";
  return "LOW";
}

/**
 * Map creative evidence into business_fact_evidence rows (proposed only).
 */
export function creativeEvidenceToFactEvidenceRows(input: {
  workspaceId: string;
  brandId: string;
  items: CreativeEvidenceItem[];
}) {
  return input.items.map((item) => ({
    workspace_id: input.workspaceId,
    brand_id: input.brandId,
    field_type: item.type,
    value_json: {
      type: item.type,
      topic: item.topic,
      content: item.content,
      sourceUrl: item.sourceUrl,
      sourceScope: item.sourceScope,
      safeForContent: item.safeForContent,
      key: item.key,
      metadata: item.metadata ?? null,
    },
    source_type: "WEBSITE" as const,
    source_url: item.sourceUrl,
    source_page_title: item.sourcePageType ?? null,
    supporting_text: (item.sourceExcerpt ?? item.content).slice(0, 500),
    confidence: confidenceLabel(item.confidence),
    confirmation_status: "PROPOSED" as const,
  }));
}

/**
 * brand_facts rows — unique on (brand_id, fact_type, key).
 * Only INFERRED/proposed; never overwrite CONFIRMED.
 */
export function creativeEvidenceToBrandFactRows(input: {
  brandId: string;
  items: CreativeEvidenceItem[];
}) {
  return input.items.map((item) => ({
    brand_id: input.brandId,
    fact_type: item.type,
    key: item.key,
    value_text: item.content.slice(0, 1000),
    value_json: {
      topic: item.topic,
      content: item.content,
      sourceUrl: item.sourceUrl,
      sourceScope: item.sourceScope,
      safeForContent: item.safeForContent,
      confidence: item.confidence,
      sourcePageType: item.sourcePageType ?? null,
      metadata: item.metadata ?? null,
    },
    confidence: Number(item.confidence.toFixed(3)),
    approval_status: "INFERRED" as const,
    origin: "INFERRED" as const,
    updated_at: new Date().toISOString(),
  }));
}

/**
 * Persist first-party website intelligence into Brand Knowledge tables.
 * Safe to call after FAST_SCAN or DEEP_SCAN.
 */
export async function persistFirstPartyKnowledge(input: {
  database: SupabaseClient;
  workspaceId: string;
  brandId: string;
  researchRunId?: string;
  result: BusinessResearchResult;
  /** When false, skip brand_facts (e.g. thin fast scan). Default true. */
  writeBrandFacts?: boolean;
}): Promise<FirstPartyKnowledgePersistResult> {
  const warnings: string[] = [];
  const pack = extractCreativeEvidence(input.result);
  let factsUpserted = 0;
  let proofPointsUpserted = 0;
  let skippedConfirmed = 0;
  let socialProfilesStored = 0;

  // 1) business_fact_evidence — append proposed evidence (audit trail).
  const evidenceRows = creativeEvidenceToFactEvidenceRows({
    workspaceId: input.workspaceId,
    brandId: input.brandId,
    items: pack.items,
  });
  if (evidenceRows.length) {
    const { error } = await input.database
      .from("business_fact_evidence")
      .insert(evidenceRows);
    if (error) {
      warnings.push("CREATIVE_EVIDENCE_INSERT_FAILED");
    }
  }

  // 2) brand_facts — upsert inferred only; protect CONFIRMED/REJECTED.
  if (input.writeBrandFacts !== false && pack.items.length) {
    try {
      const factRows = creativeEvidenceToBrandFactRows({
        brandId: input.brandId,
        items: pack.items,
      });
      const keys = factRows.map((row) => row.key);
      const { data: existing, error: existingError } = await input.database
        .from("brand_facts")
        .select("key,approval_status")
        .eq("brand_id", input.brandId)
        .in("key", keys);
      if (existingError) throw existingError;

      const protectedKeys = new Set(
        (existing ?? [])
          .filter((row) =>
            ["CONFIRMED", "REJECTED"].includes(
              String(row.approval_status ?? ""),
            ),
          )
          .map((row) => row.key),
      );
      skippedConfirmed = protectedKeys.size;
      const writable = factRows.filter((row) => !protectedKeys.has(row.key));
      if (writable.length) {
        const { error } = await input.database
          .from("brand_facts")
          .upsert(writable, { onConflict: "brand_id,fact_type,key" });
        if (error) throw error;
        factsUpserted = writable.length;
      }
    } catch {
      warnings.push("BRAND_FACTS_UPSERT_FAILED");
    }
  }

  // 3) brand_proof_points — testimonials / claims as proposed proof.
  try {
    const testimonials = pack.items.filter(
      (item) => item.type === "TESTIMONIAL" || item.type === "STATISTIC_CLAIM",
    );
    if (testimonials.length) {
      // Avoid flooding: only insert quotes not already present.
      const { data: existingProof } = await input.database
        .from("brand_proof_points")
        .select("value")
        .eq("brand_id", input.brandId)
        .limit(100);
      const existingValues = new Set(
        (existingProof ?? []).map((row) =>
          String(row.value ?? "")
            .toLowerCase()
            .slice(0, 200),
        ),
      );
      const rows = testimonials
        .filter(
          (item) =>
            !existingValues.has(item.content.toLowerCase().slice(0, 200)),
        )
        .slice(0, 20)
        .map((item) => ({
          brand_id: input.brandId,
          proof_type: item.type === "TESTIMONIAL" ? "TESTIMONIAL" : "STATISTIC",
          value: item.content.slice(0, 1000),
          approval_status: "INFERRED" as const,
          confidence: Number(item.confidence.toFixed(3)),
          provenance: "INFERRED" as const,
        }));
      if (rows.length) {
        const { error } = await input.database
          .from("brand_proof_points")
          .insert(rows);
        if (error) throw error;
        proofPointsUpserted = rows.length;
      }
    }
  } catch {
    warnings.push("BRAND_PROOF_POINTS_INSERT_FAILED");
  }

  // 4) Discovered social profiles (not OAuth connections).
  try {
    const socialUrls = publicBusinessProfileUrls(input.result.socialUrls ?? []);
    if (socialUrls.length) {
      const { error } = await input.database.from("business_source_records").upsert(
        socialUrls.map((source_url) => ({
          workspace_id: input.workspaceId,
          brand_id: input.brandId,
          source_type: "PUBLIC_SOCIAL",
          source_url,
          platform: socialPlatform(source_url),
          discovered_by_run_id: input.researchRunId ?? null,
          status: "DISCOVERED",
        })),
        { onConflict: "brand_id,source_url" },
      );
      if (error) throw error;
      socialProfilesStored = socialUrls.length;
    }
  } catch {
    warnings.push("SOCIAL_PROFILE_UPSERT_FAILED");
  }

  return {
    evidenceCount: pack.items.length,
    factsUpserted,
    proofPointsUpserted,
    socialProfilesStored,
    skippedConfirmed,
    warnings,
  };
}

/**
 * Load first-party creative evidence for content planning / generation.
 * Prefers CONFIRMED brand_facts, then INFERRED website evidence.
 */
export async function loadFirstPartyCreativeEvidence(input: {
  database: SupabaseClient;
  brandId: string;
  limit?: number;
}): Promise<CreativeEvidencePack> {
  const limit = input.limit ?? 80;
  const { data, error } = await input.database
    .from("brand_facts")
    .select(
      "fact_type,key,value_text,value_json,confidence,approval_status,origin",
    )
    .eq("brand_id", input.brandId)
    .in("approval_status", ["CONFIRMED", "INFERRED"])
    .order("updated_at", { ascending: false })
    .limit(limit);
  if (error) throw error;

  const items: CreativeEvidenceItem[] = (data ?? []).flatMap((row) => {
    const json =
      row.value_json && typeof row.value_json === "object"
        ? (row.value_json as Record<string, unknown>)
        : {};
    const type = String(row.fact_type ?? "") as CreativeEvidenceItem["type"];
    const content =
      (typeof json.content === "string" ? json.content : null) ??
      row.value_text ??
      "";
    const topic =
      (typeof json.topic === "string" ? json.topic : null) ?? type;
    const sourceUrl =
      typeof json.sourceUrl === "string" ? json.sourceUrl : "";
    if (!content || !sourceUrl) return [];
    const confirmed = row.approval_status === "CONFIRMED";
    const safeForContent =
      typeof json.safeForContent === "boolean"
        ? json.safeForContent || confirmed
        : confirmed;
    return [
      {
        type,
        topic,
        content,
        sourceUrl,
        sourcePageType:
          typeof json.sourcePageType === "string"
            ? json.sourcePageType
            : undefined,
        sourceScope: "FIRST_PARTY" as const,
        safeForContent,
        confidence:
          typeof row.confidence === "number"
            ? row.confidence
            : confirmed
              ? 0.9
              : 0.5,
        key: String(row.key),
        metadata:
          json.metadata && typeof json.metadata === "object"
            ? (json.metadata as Record<string, unknown>)
            : { approvalStatus: row.approval_status, origin: row.origin },
      },
    ];
  });

  const byType: CreativeEvidencePack["byType"] = {};
  for (const entry of items) {
    const list = byType[entry.type] ?? [];
    list.push(entry);
    byType[entry.type] = list;
  }

  return {
    items,
    byType,
    firstPartyCount: items.length,
    safeForContentCount: items.filter((i) => i.safeForContent).length,
  };
}
