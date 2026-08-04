import "server-only";

import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { assertSafeWebsiteUrl } from "@/lib/websites/safe-analyzer";
import { WebsiteCrawlerService } from "./crawler/crawler";
import {
  classifyWebsitePage,
  readablePageContent,
} from "./crawler/page-parser";
import { KnowledgeExtractorService } from "./extraction/knowledge-extractor";
import { ImageExtractionService } from "./extraction/image-extractor";
import { BrandStyleDetectorService } from "./extraction/style-detector";
import { isOpportunityEngineV1Enabled } from "@/lib/config/features";
import { refreshOpportunityBrandSafely } from "@/lib/opportunities/engine";

export class WebsiteIntelligenceService {
  constructor(private readonly database: SupabaseClient) {}

  async startScan(input: {
    workspaceId: string;
    brandId: string;
    userId: string;
    url: string;
  }) {
    const safeUrl = await assertSafeWebsiteUrl(input.url);
    safeUrl.hash = "";
    const canonicalUrl = safeUrl.toString();
    const existing = await this.database
      .from("website_connections")
      .select("id, status")
      .eq("brand_id", input.brandId)
      .eq("url", canonicalUrl)
      .maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data?.status === "SCANNING")
      return { scanId: existing.data.id, status: "SCANNING" as const };

    const connectionResult = existing.data
      ? await this.database
          .from("website_connections")
          .update({ status: "PENDING", error_message: null })
          .eq("id", existing.data.id)
          .select("id")
          .single()
      : await this.database
          .from("website_connections")
          .insert({
            brand_id: input.brandId,
            url: canonicalUrl,
            status: "PENDING",
          })
          .select("id")
          .single();
    if (connectionResult.error) throw connectionResult.error;

    const connectionId = connectionResult.data.id;
    const { data: job, error: jobError } = await this.database
      .from("generation_jobs")
      .insert({
        workspace_id: input.workspaceId,
        brand_id: input.brandId,
        job_type: "WEBSITE_ANALYSIS",
        status: "QUEUED",
        idempotency_key: `website-scan:${connectionId}:${randomUUID()}`,
        input_payload: { connectionId, userId: input.userId },
        priority: 50,
      })
      .select("id")
      .single();
    if (jobError) throw jobError;
    if (job?.id) {
      const { dispatchGenerationJobToTrigger } = await import(
        "@/lib/jobs/dispatch-generation-job"
      );
      await dispatchGenerationJobToTrigger({
        jobId: job.id,
        jobType: "WEBSITE_ANALYSIS",
      });
    }
    console.info("Website Intelligence scan started", {
      connectionId,
      brandId: input.brandId,
    });
    return { scanId: connectionId, status: "SCANNING" as const };
  }

  async processScan(input: { connectionId: string; userId: string }) {
    const connectionResult = await this.database
      .from("website_connections")
      .select("*, brands!inner(workspace_id)")
      .eq("id", input.connectionId)
      .single();
    if (connectionResult.error) throw connectionResult.error;
    const connection = connectionResult.data;
    const workspaceId = (
      connection.brands as unknown as { workspace_id: string }
    ).workspace_id;
    await this.database
      .from("website_connections")
      .update({ status: "SCANNING", error_message: null })
      .eq("id", connection.id);

    try {
      const website = await new WebsiteCrawlerService().crawl({
        workspaceId,
        brandId: connection.brand_id,
        url: connection.url,
      });
      console.info("Website Intelligence pages crawled", {
        connectionId: connection.id,
        count: website.pages.length,
      });
      const extracted = new KnowledgeExtractorService().extract(website);
      const style = new BrandStyleDetectorService().detect(website);
      const images = new ImageExtractionService().extract(website);

      await Promise.all([
        this.database
          .from("website_pages")
          .delete()
          .eq("connection_id", connection.id),
        this.database
          .from("discovered_brand_knowledge")
          .delete()
          .eq("connection_id", connection.id)
          .eq("status", "PENDING"),
        this.database
          .from("discovered_products")
          .delete()
          .eq("connection_id", connection.id)
          .eq("status", "PENDING"),
      ]);

      const pageRows = website.pages.map((page) => ({
        connection_id: connection.id,
        url: page.url,
        title: page.title ?? null,
        page_type: classifyWebsitePage(page.url, page.pageType),
        content: readablePageContent(page),
        metadata: {
          ...page.metadata,
          description: page.description,
          headings: page.headings,
          contentHash: page.contentHash,
        },
      }));
      if (pageRows.length) {
        const { error } = await this.database
          .from("website_pages")
          .insert(pageRows);
        if (error) throw error;
      }

      const homeUrl = website.pages[0]?.url ?? connection.url;
      const discoveries = [
        ...(extracted.businessType
          ? [
              {
                knowledge_type: "BUSINESS_PROFILE",
                data: { businessType: extracted.businessType },
                source_url: homeUrl,
              },
            ]
          : []),
        ...(extracted.description
          ? [
              {
                knowledge_type: "DESCRIPTION",
                data: { description: extracted.description },
                source_url: homeUrl,
              },
            ]
          : []),
        ...extracted.audiences.map((audience) => ({
          knowledge_type: "AUDIENCE",
          data: { description: audience },
          source_url: homeUrl,
        })),
        ...extracted.services.map((service) => ({
          knowledge_type: "SERVICE",
          data: { name: service.name, description: service.description },
          source_url: service.sourceUrl,
        })),
        ...extracted.callsToAction.slice(0, 10).map((callToAction) => ({
          knowledge_type: "CTA",
          data: { callToAction },
          source_url: homeUrl,
        })),
        {
          knowledge_type: "BRAND_STYLE",
          data: { ...style, tone: extracted.tone },
          source_url: homeUrl,
        },
      ].map((discovery) => ({
        ...discovery,
        brand_id: connection.brand_id,
        connection_id: connection.id,
      }));
      if (discoveries.length) {
        const { error } = await this.database
          .from("discovered_brand_knowledge")
          .insert(discoveries);
        if (error) throw error;
      }
      if (extracted.products.length) {
        const { error } = await this.database
          .from("discovered_products")
          .insert(
            extracted.products.map((product) => ({
              brand_id: connection.brand_id,
              connection_id: connection.id,
              name: product.name,
              description: product.description,
              category: product.category,
              image_url: product.imageUrl,
              source_url: product.sourceUrl,
            })),
          );
        if (error) throw error;
      }
      for (const image of images) {
        const { error } = await this.database
          .from("discovered_brand_assets")
          .upsert(
            {
              brand_id: connection.brand_id,
              connection_id: connection.id,
              asset_url: image.assetUrl,
              asset_url_hash: image.assetUrlHash,
              asset_type: image.assetType,
              source_url: image.sourceUrl,
            },
            { onConflict: "brand_id,asset_url_hash" },
          );
        if (error) throw error;
      }
      const completedAt = new Date().toISOString();
      const { error: connectionError } = await this.database
        .from("website_connections")
        .update({
          status: "COMPLETED",
          last_scanned_at: completedAt,
          pages_crawled: website.pages.length,
          error_message: null,
        })
        .eq("id", connection.id);
      if (connectionError) throw connectionError;
      await this.database.from("notifications").insert({
        workspace_id: workspaceId,
        user_id: input.userId,
        notification_type: "WEBSITE_SCAN_COMPLETED",
        title: "Website analysis ready",
        message: `${website.pages.length} pages analysed for review.`,
        action_url: "/app/brands",
      });
      console.info("Website Intelligence extraction completed", {
        connectionId: connection.id,
        pages: website.pages.length,
        products: extracted.products.length,
        assets: images.length,
      });
      if (isOpportunityEngineV1Enabled())
        await refreshOpportunityBrandSafely(
          this.database,
          connection.brand_id,
          "WEBSITE_SCAN",
        );
      return {
        connectionId: connection.id,
        pages: website.pages.length,
        products: extracted.products.length,
        assets: images.length,
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Website analysis failed.";
      await this.database
        .from("website_connections")
        .update({
          status: "FAILED",
          error_message: message.slice(0, 500),
        })
        .eq("id", connection.id);
      console.error("Website Intelligence extraction failed", {
        connectionId: connection.id,
        message,
      });
      throw error;
    }
  }

  async getDiscoveries(brandId: string) {
    const [connections, knowledge, products, assets] = await Promise.all([
      this.database
        .from("website_connections")
        .select("*")
        .eq("brand_id", brandId)
        .order("updated_at", { ascending: false }),
      this.database
        .from("discovered_brand_knowledge")
        .select("*")
        .eq("brand_id", brandId)
        .order("created_at", { ascending: false }),
      this.database
        .from("discovered_products")
        .select("*")
        .eq("brand_id", brandId)
        .order("created_at", { ascending: false }),
      this.database
        .from("discovered_brand_assets")
        .select("*")
        .eq("brand_id", brandId)
        .order("created_at", { ascending: false }),
    ]);
    for (const result of [connections, knowledge, products, assets])
      if (result.error) throw result.error;
    return {
      connections: connections.data ?? [],
      knowledge: knowledge.data ?? [],
      products: products.data ?? [],
      assets: assets.data ?? [],
    };
  }
}
