import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { businessTypes } from "@/lib/brand-knowledge/types";
import { ImageExtractionService } from "../extraction/image-extractor";

export type DiscoveryKind = "knowledge" | "product" | "asset";
export type DiscoveryDecision = "APPROVED" | "REJECTED";

export function canImportIntoExistingKnowledge(value: unknown) {
  return value === null || value === undefined || value === "";
}

export class WebsiteApprovalService {
  constructor(private readonly database: SupabaseClient) {}

  async review(input: {
    id: string;
    kind: DiscoveryKind;
    status: DiscoveryDecision;
    brandId: string;
    workspaceId: string;
    userId: string;
    edits?: Record<string, unknown>;
  }) {
    const table =
      input.kind === "knowledge"
        ? "discovered_brand_knowledge"
        : input.kind === "product"
          ? "discovered_products"
          : "discovered_brand_assets";
    if (input.edits && Object.keys(input.edits).length) {
      const safeEdits = this.validateEdits(input.kind, input.edits);
      const { error } = await this.database
        .from(table)
        .update(safeEdits)
        .eq("id", input.id)
        .eq("brand_id", input.brandId)
        .eq("status", "PENDING");
      if (error) throw error;
    }
    const { data: discovery, error } = await this.database
      .from(table)
      .select("*")
      .eq("id", input.id)
      .eq("brand_id", input.brandId)
      .eq("status", "PENDING")
      .single();
    if (error) throw error;

    let importedAssetId: string | null = null;
    if (input.status === "APPROVED") {
      if (input.kind === "knowledge")
        await this.importKnowledge(input.brandId, discovery);
      if (input.kind === "product")
        await this.importOffering(input.brandId, "PRODUCT", discovery);
      if (input.kind === "asset") {
        importedAssetId =
          await new ImageExtractionService().importApprovedImage({
            database: this.database,
            workspaceId: input.workspaceId,
            brandId: input.brandId,
            image: {
              assetUrl: discovery.asset_url,
              assetUrlHash: discovery.asset_url_hash,
              assetType: discovery.asset_type,
              sourceUrl: discovery.source_url,
            },
          });
      }
    }
    const { error: updateError } = await this.database
      .from(table)
      .update({
        status: input.status,
        reviewed_at: new Date().toISOString(),
        reviewed_by_user_id: input.userId,
        ...(input.kind === "asset" && importedAssetId
          ? { imported_asset_id: importedAssetId }
          : {}),
      })
      .eq("id", input.id);
    if (updateError) throw updateError;
    console.info("Website Intelligence approval action", {
      discoveryId: input.id,
      kind: input.kind,
      status: input.status,
    });
    return { id: input.id, kind: input.kind, status: input.status };
  }

  private validateEdits(kind: DiscoveryKind, edits: Record<string, unknown>) {
    if (kind === "knowledge") {
      const data = edits.data;
      if (!data || typeof data !== "object")
        throw new Error("Knowledge edits require structured data.");
      return { data };
    }
    if (kind === "product") {
      const allowed = ["name", "description", "category"] as const;
      return Object.fromEntries(
        allowed
          .filter((key) => key in edits)
          .map((key) => [key, String(edits[key] ?? "").slice(0, 2_000)]),
      );
    }
    return {};
  }

  private async importOffering(
    brandId: string,
    type: "PRODUCT" | "SERVICE",
    discovery: Record<string, unknown>,
  ) {
    const name =
      type === "PRODUCT"
        ? String(discovery.name)
        : String((discovery.data as Record<string, unknown>).name);
    const description =
      type === "PRODUCT"
        ? discovery.description
        : (discovery.data as Record<string, unknown>).description;
    const existing = await this.database
      .from("products_services")
      .select("name")
      .eq("brand_id", brandId)
      .eq("type", type);
    if (existing.error) throw existing.error;
    if (
      (existing.data ?? []).some(
        (item) => item.name.trim().toLowerCase() === name.trim().toLowerCase(),
      )
    )
      return;
    const { error } = await this.database.from("products_services").insert({
      brand_id: brandId,
      type,
      name: name.slice(0, 200),
      description: description ? String(description).slice(0, 2_000) : null,
      short_description: description ? String(description).slice(0, 240) : null,
      url: String(discovery.source_url),
      is_active: true,
      provenance: "CONFIRMED",
    });
    if (error) throw error;
  }

  private async importKnowledge(
    brandId: string,
    discovery: Record<string, unknown>,
  ) {
    const data = discovery.data as Record<string, unknown>;
    const { data: brand, error } = await this.database
      .from("brands")
      .select("*")
      .eq("id", brandId)
      .single();
    if (error) throw error;
    switch (discovery.knowledge_type) {
      case "BUSINESS_PROFILE": {
        const businessType = String(data.businessType ?? "");
        if (
          canImportIntoExistingKnowledge(brand.business_type) &&
          businessTypes.includes(businessType as (typeof businessTypes)[number])
        )
          await this.database
            .from("brands")
            .update({ business_type: businessType })
            .eq("id", brandId)
            .is("business_type", null);
        break;
      }
      case "DESCRIPTION":
        if (
          canImportIntoExistingKnowledge(brand.short_description) &&
          canImportIntoExistingKnowledge(brand.detailed_description)
        )
          await this.database
            .from("brands")
            .update({
              short_description: String(data.description).slice(0, 240),
              detailed_description: String(data.description).slice(0, 2_000),
            })
            .eq("id", brandId);
        break;
      case "AUDIENCE":
        if (canImportIntoExistingKnowledge(brand.target_audience))
          await this.database
            .from("brands")
            .update({ target_audience: String(data.description).slice(0, 600) })
            .eq("id", brandId)
            .is("target_audience", null);
        break;
      case "SERVICE":
        await this.importOffering(brandId, "SERVICE", discovery);
        break;
      case "CTA":
        if (canImportIntoExistingKnowledge(brand.default_call_to_action))
          await this.database
            .from("brands")
            .update({
              default_call_to_action: String(data.callToAction).slice(0, 60),
            })
            .eq("id", brandId)
            .is("default_call_to_action", null);
        break;
      case "BRAND_STYLE":
        await this.database
          .from("brands")
          .update({
            ...(!canImportIntoExistingKnowledge(brand.visual_style)
              ? {}
              : { visual_style: String(data.visualStyle).slice(0, 120) }),
            ...(!canImportIntoExistingKnowledge(brand.heading_font) ||
            !Array.isArray(data.fonts)
              ? {}
              : { heading_font: String(data.fonts[0] ?? "").slice(0, 100) }),
            ...(!canImportIntoExistingKnowledge(brand.body_font) ||
            !Array.isArray(data.fonts)
              ? {}
              : {
                  body_font: String(data.fonts[1] ?? data.fonts[0] ?? "").slice(
                    0,
                    100,
                  ),
                }),
          })
          .eq("id", brandId);
        break;
    }
  }
}
