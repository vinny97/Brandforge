import "server-only";

import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import { assertSafeWebsiteUrl } from "@/lib/websites/safe-analyzer";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { classifyWebsiteImage } from "@/lib/assets/asset-policy";
import type { CrawledWebsite } from "../types";

export type DiscoveredImage = {
  assetUrl: string;
  assetUrlHash: string;
  assetType:
    | "LOGO"
    | "PRODUCT_IMAGE"
    | "LIFESTYLE_IMAGE"
    | "HERO_IMAGE"
    | "OTHER";
  sourceUrl: string;
};

export class ImageExtractionService {
  extract(website: CrawledWebsite): DiscoveredImage[] {
    const images: DiscoveredImage[] = [];
    const add = (
      assetUrl: string,
      assetType: DiscoveredImage["assetType"],
      sourceUrl: string,
    ) => {
      try {
        const parsed = new URL(assetUrl);
        if (
          !["http:", "https:"].includes(parsed.protocol) ||
          parsed.username ||
          parsed.password
        )
          return;
      } catch {
        return;
      }
      const assetUrlHash = createHash("sha256").update(assetUrl).digest("hex");
      if (images.some((image) => image.assetUrlHash === assetUrlHash)) return;
      images.push({ assetUrl, assetUrlHash, assetType, sourceUrl });
    };
    if (website.logoUrl)
      add(website.logoUrl, "LOGO", website.pages[0]?.url ?? website.logoUrl);
    for (const page of website.pages) {
      const pageImages = Array.isArray(page.metadata.images)
        ? page.metadata.images.filter(
            (value): value is string => typeof value === "string",
          )
        : [];
      for (const [index, url] of pageImages.entries()) {
        const assetType = /(product|shop|collection|menu)/i.test(
          `${page.pageType} ${page.url}`,
        )
          ? "PRODUCT_IMAGE"
          : page.pageType === "homepage" && index === 0
            ? "HERO_IMAGE"
            : "LIFESTYLE_IMAGE";
        add(url, assetType, page.url);
      }
    }
    return images.slice(0, 100);
  }

  async importApprovedImage(input: {
    database: SupabaseClient;
    workspaceId: string;
    brandId: string;
    image: DiscoveredImage;
  }) {
    const { data: existing, error: existingError } = await input.database
      .from("assets")
      .select("id")
      .eq("brand_id", input.brandId)
      .eq("source_fingerprint", input.image.assetUrlHash)
      .maybeSingle();
    if (existingError) throw existingError;
    if (existing) return existing.id;
    const downloaded = await fetchSafeImage(input.image.assetUrl);
    const metadata = await sharp(downloaded.bytes).metadata();
    const eligibilityStatus = classifyWebsiteImage({
      mimeType: downloaded.mimeType,
      width: metadata.width,
      height: metadata.height,
      assetUrl: input.image.assetUrl,
      duplicate: false,
    });
    const assetId = randomUUID();
    const type =
      input.image.assetType === "LOGO"
        ? "LOGO"
        : input.image.assetType === "PRODUCT_IMAGE"
          ? "PRODUCT_IMAGE"
          : "WEBSITE_IMAGE";
    const storage = new SupabaseAssetStorage();
    const stored = await storage.upload({
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      assetId,
      kind: "uploads",
      bytes: downloaded.bytes,
      mimeType: downloaded.mimeType,
      fileName: downloaded.extension,
    });
    const { error } = await input.database.from("assets").insert({
      id: assetId,
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      type,
      source: "WEBSITE_IMPORT",
      storage_bucket: stored.bucket,
      storage_path: stored.path,
      mime_type: downloaded.mimeType,
      width: metadata.width ?? null,
      height: metadata.height ?? null,
      file_size_bytes: downloaded.bytes.byteLength,
      approval_status: "APPROVED",
      eligibility_status: eligibilityStatus,
      source_fingerprint: input.image.assetUrlHash,
      metadata: {
        source_url: input.image.sourceUrl,
        original_url: input.image.assetUrl,
        source_type: "WEBSITE",
      },
    });
    if (error) throw error;
    if (type === "LOGO")
      await input.database
        .from("brands")
        .update({ logo_asset_id: assetId })
        .eq("id", input.brandId)
        .is("logo_asset_id", null);
    return assetId;
  }
}

async function fetchSafeImage(initialUrl: string) {
  let url = await assertSafeWebsiteUrl(initialUrl);
  for (let redirects = 0; redirects <= 3; redirects += 1) {
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
      headers: { Accept: "image/*" },
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || redirects === 3)
        throw new Error("Image redirect failed.");
      url = await assertSafeWebsiteUrl(new URL(location, url).toString());
      continue;
    }
    if (!response.ok) throw new Error("The image could not be downloaded.");
    const mimeType = response.headers.get("content-type")?.split(";")[0];
    if (!["image/png", "image/jpeg", "image/webp"].includes(mimeType ?? ""))
      throw new Error("Unsupported website image type.");
    const declared = Number(response.headers.get("content-length") ?? 0);
    if (declared > 10_000_000) throw new Error("Website image is too large.");
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.byteLength > 10_000_000)
      throw new Error("Website image is too large.");
    return {
      bytes,
      mimeType: mimeType as "image/png" | "image/jpeg" | "image/webp",
      extension:
        mimeType === "image/png"
          ? ".png"
          : mimeType === "image/webp"
            ? ".webp"
            : ".jpg",
    };
  }
  throw new Error("The image could not be downloaded.");
}
