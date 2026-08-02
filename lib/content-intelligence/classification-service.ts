import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  deriveBusinessClassification,
  mapClassificationRow,
} from "./classification";
import type { BusinessClassification, ClassificationInput } from "./types";

const fields =
  "id,workspace_id,brand_id,business_model,business_model_confidence,industry,industry_confidence,characteristics,classification_source,classification_reasoning_summary,source_evidence,customer_confirmed,confirmed_at,confirmed_by_user_id,created_at,updated_at";

export class BusinessClassificationService {
  constructor(private readonly database: SupabaseClient) {}

  async get(brandId: string): Promise<BusinessClassification | null> {
    const { data, error } = await this.database
      .from("brand_content_classifications")
      .select(fields)
      .eq("brand_id", brandId)
      .maybeSingle();
    if (error) throw error;
    return data ? mapClassificationRow(data) : null;
  }

  async proposeFromWebsite(input: {
    workspaceId: string;
    brandId: string;
    brand: {
      name: string;
      website_url?: string | null;
      industry?: string | null;
      short_description?: string | null;
      detailed_description?: string | null;
    };
    pages: Array<{
      url: string;
      title?: string | null;
      content?: string | null;
    }>;
  }): Promise<BusinessClassification> {
    const existing = await this.get(input.brandId);
    if (existing?.customerConfirmed) return existing;
    const proposal = deriveBusinessClassification({
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      brand: {
        name: input.brand.name,
        websiteUrl: input.brand.website_url,
        industry: input.brand.industry,
        shortDescription: input.brand.short_description,
        detailedDescription: input.brand.detailed_description,
      },
      pages: input.pages,
    });
    const { data, error } = await this.database
      .from("brand_content_classifications")
      .upsert(
        {
          workspace_id: input.workspaceId,
          brand_id: input.brandId,
          business_model: proposal.businessModel,
          business_model_confidence: proposal.businessModelConfidence,
          industry: proposal.industry,
          industry_confidence: proposal.industryConfidence,
          characteristics: proposal.characteristics,
          classification_source: proposal.classificationSource,
          classification_reasoning_summary: proposal.reasoningSummary,
          source_evidence: proposal.sourceEvidence,
          customer_confirmed: false,
          confirmed_at: null,
          confirmed_by_user_id: null,
        },
        { onConflict: "brand_id" },
      )
      .select(fields)
      .single();
    if (error) throw error;
    return mapClassificationRow(data);
  }

  async confirm(input: {
    workspaceId: string;
    brandId: string;
    userId: string;
    classification: Pick<
      ClassificationInput,
      "businessModel" | "industry" | "characteristics"
    >;
    adminOverride?: boolean;
  }): Promise<BusinessClassification> {
    const existing = await this.get(input.brandId);
    const { data, error } = await this.database
      .from("brand_content_classifications")
      .upsert(
        {
          workspace_id: input.workspaceId,
          brand_id: input.brandId,
          business_model: input.classification.businessModel,
          business_model_confidence: 1,
          industry: input.classification.industry,
          industry_confidence: input.classification.industry ? 1 : null,
          characteristics: input.classification.characteristics,
          classification_source: input.adminOverride
            ? "ADMIN_OVERRIDE"
            : "CUSTOMER_CONFIRMED",
          classification_reasoning_summary:
            existing?.reasoningSummary ?? "Confirmed by the workspace.",
          source_evidence: existing?.sourceEvidence ?? [],
          customer_confirmed: true,
          confirmed_at: new Date().toISOString(),
          confirmed_by_user_id: input.userId,
        },
        { onConflict: "brand_id" },
      )
      .select(fields)
      .single();
    if (error) throw error;
    return mapClassificationRow(data);
  }
}
