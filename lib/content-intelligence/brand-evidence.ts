import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { BusinessClassificationService } from "./classification-service";
import {
  getOutcomeLearning,
  type OutcomeLearningSummary,
} from "./outcome-feedback";
import type { BusinessClassification } from "./types";

export type BrandEvidenceAsset = {
  id: string;
  type: string;
  subjectTags: string[];
  sourcePageUrl: string | null;
  sourcePageTitle: string | null;
  sourcePageHeading: string | null;
  relatedProductOrService: string | null;
};

export type AdaptiveBrandEvidence = {
  classification: BusinessClassification | null;
  sources: Array<{ url: string; type: string }>;
  assets: BrandEvidenceAsset[];
  outcomeLearning: OutcomeLearningSummary | null;
  summary: {
    approvedAssetCount: number;
    pageAwareAssetCount: number;
    productsOrServices: string[];
  };
};

function metadataRecord(value: unknown) {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * Read-only adaptive context composed from the existing source, asset, and
 * classification records. It deliberately stores nothing new, so every
 * recommendation remains traceable to the authoritative record.
 */
export class BrandEvidenceService {
  constructor(private readonly database: SupabaseClient) {}

  async get(input: {
    workspaceId: string;
    brandId: string;
    includeOutcomeFeedback?: boolean;
  }) {
    const [
      classification,
      assetsResult,
      sourcesResult,
      offeringsResult,
      outcomeLearning,
    ] = await Promise.all([
      new BusinessClassificationService(this.database).get(input.brandId),
      this.database
        .from("assets")
        .select("id,type,subject_tags,metadata")
        .eq("workspace_id", input.workspaceId)
        .eq("brand_id", input.brandId)
        .eq("approval_status", "APPROVED")
        .eq("eligibility_status", "READY_TO_USE")
        .eq("do_not_use", false)
        .limit(150),
      this.database
        .from("business_source_records")
        .select("source_url,source_type")
        .eq("workspace_id", input.workspaceId)
        .eq("brand_id", input.brandId)
        .eq("status", "ACTIVE")
        .limit(80),
      this.database
        .from("products_services")
        .select("name")
        .eq("brand_id", input.brandId)
        .eq("is_active", true)
        .limit(80),
      input.includeOutcomeFeedback
        ? getOutcomeLearning({
            database: this.database,
            workspaceId: input.workspaceId,
            brandId: input.brandId,
          })
        : Promise.resolve(null),
    ]);
    for (const result of [assetsResult, sourcesResult, offeringsResult])
      if (result.error) throw result.error;
    const assets = (assetsResult.data ?? []).map((asset) => {
      const metadata = metadataRecord(asset.metadata);
      return {
        id: asset.id,
        type: asset.type,
        subjectTags: Array.isArray(asset.subject_tags)
          ? asset.subject_tags.filter(
              (tag): tag is string => typeof tag === "string",
            )
          : [],
        sourcePageUrl: text(metadata.sourcePageUrl),
        sourcePageTitle: text(metadata.sourcePageTitle),
        sourcePageHeading: text(metadata.sourcePageHeading),
        relatedProductOrService: text(metadata.relatedProductOrService),
      };
    });
    return {
      classification,
      sources: (sourcesResult.data ?? []).map((source) => ({
        url: source.source_url,
        type: source.source_type,
      })),
      assets,
      outcomeLearning,
      summary: {
        approvedAssetCount: assets.length,
        pageAwareAssetCount: assets.filter((asset) => asset.sourcePageUrl)
          .length,
        productsOrServices: (offeringsResult.data ?? []).map(
          (offering) => offering.name,
        ),
      },
    } satisfies AdaptiveBrandEvidence;
  }
}

export function evidenceSummaryForStrategy(evidence: AdaptiveBrandEvidence) {
  return {
    approvedAssetCount: evidence.summary.approvedAssetCount,
    pageAwareAssetCount: evidence.summary.pageAwareAssetCount,
    productsOrServices: evidence.summary.productsOrServices.slice(0, 12),
    sourceCount: evidence.sources.length,
    ...(evidence.outcomeLearning
      ? {
          outcomeLearning: {
            reportedCount: evidence.outcomeLearning.reportedCount,
            guidance: evidence.outcomeLearning.guidance,
            preferredFormats: evidence.outcomeLearning.preferredFormats,
            preferredPillars: evidence.outcomeLearning.preferredPillars,
          },
        }
      : {}),
  };
}
