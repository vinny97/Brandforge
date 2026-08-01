import "server-only";

import { createHash } from "node:crypto";
import sharp from "sharp";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  SupabaseAssetStorage,
  type AssetStorage,
} from "@/lib/brandforge/storage";
import { assertSafeWebsiteUrl } from "@/lib/websites/safe-analyzer";
import type { BusinessResearchAssetCandidate } from "./contracts";

const allowedMimeTypes = new Set(["image/png", "image/jpeg", "image/webp"]);
const maxAssetBytes = 5_000_000;

export type PrivateResearchAsset = BusinessResearchAssetCandidate & {
  remoteUrl: string;
  sourceFingerprint: string;
  fileSizeBytes: number;
  qualityWarning?: "LOW_RESOLUTION" | "EXTREME_ASPECT_RATIO";
};

type PrivateAssetDependencies = {
  storage?: Pick<AssetStorage, "upload">;
  fetcher?: typeof fetch;
  assertPublicUrl?: (url: string) => Promise<URL>;
};

async function fetchPublicImage(
  rawUrl: string,
  dependencies: Required<
    Pick<PrivateAssetDependencies, "fetcher" | "assertPublicUrl">
  >,
) {
  let url = (await dependencies.assertPublicUrl(rawUrl)).toString();
  for (let redirects = 0; redirects <= 3; redirects += 1) {
    const response = await dependencies.fetcher(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || redirects === 3)
        throw new Error("ASSET_REDIRECT_BLOCKED");
      url = (
        await dependencies.assertPublicUrl(new URL(location, url).toString())
      ).toString();
      continue;
    }
    if (!response.ok) throw new Error("ASSET_UNAVAILABLE");
    const mimeType =
      response.headers.get("content-type")?.split(";", 1)[0]?.toLowerCase() ??
      "";
    if (!allowedMimeTypes.has(mimeType)) throw new Error("ASSET_UNSAFE_MIME");
    const declaredBytes = Number(response.headers.get("content-length") ?? 0);
    if (declaredBytes > maxAssetBytes) throw new Error("ASSET_TOO_LARGE");
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!bytes.byteLength || bytes.byteLength > maxAssetBytes)
      throw new Error("ASSET_TOO_LARGE");
    const metadata = await sharp(bytes, {
      failOn: "error",
      limitInputPixels: 50_000_000,
    }).metadata();
    if (!metadata.width || !metadata.height)
      throw new Error("ASSET_INVALID_IMAGE");
    const ratio = metadata.width / metadata.height;
    return {
      bytes,
      mimeType,
      width: metadata.width,
      height: metadata.height,
      sourceFingerprint: createHash("sha256").update(bytes).digest("hex"),
      qualityWarning:
        metadata.width < 640 || metadata.height < 640
          ? ("LOW_RESOLUTION" as const)
          : ratio > 4 || ratio < 0.25
            ? ("EXTREME_ASPECT_RATIO" as const)
            : undefined,
    };
  }
  throw new Error("ASSET_REDIRECT_BLOCKED");
}

/**
 * Copies provider-hosted files into BrandForge's private bucket before they can
 * reach customer-facing reads. A single failed asset never fails a scan.
 */
export async function storeBusinessResearchAssets(
  input: {
    workspaceId: string;
    brandId: string;
    candidates: BusinessResearchAssetCandidate[];
  },
  dependencies: PrivateAssetDependencies = {},
) {
  const storage =
    dependencies.storage ??
    new SupabaseAssetStorage(createSupabaseAdminClient());
  const fetcher = dependencies.fetcher ?? fetch;
  const assertPublicUrl = dependencies.assertPublicUrl ?? assertSafeWebsiteUrl;
  const assets: PrivateResearchAsset[] = [];
  const warnings: string[] = [];
  const fingerprints = new Set<string>();

  for (const candidate of input.candidates) {
    try {
      const downloaded = await fetchPublicImage(candidate.url, {
        fetcher,
        assertPublicUrl,
      });
      if (fingerprints.has(downloaded.sourceFingerprint)) {
        warnings.push("BUSINESS_IMAGE_DUPLICATE_SKIPPED");
        continue;
      }
      fingerprints.add(downloaded.sourceFingerprint);
      const stored = await storage.upload({
        workspaceId: input.workspaceId,
        brandId: input.brandId,
        scope: "sources",
        filename: candidate.candidateType.toLowerCase(),
        mimeType: downloaded.mimeType,
        bytes: downloaded.bytes,
      });
      assets.push({
        ...candidate,
        url: stored.path,
        remoteUrl: candidate.url,
        mimeType: downloaded.mimeType,
        width: downloaded.width,
        height: downloaded.height,
        sourceFingerprint: downloaded.sourceFingerprint,
        fileSizeBytes: downloaded.bytes.byteLength,
        qualityWarning: downloaded.qualityWarning,
      });
    } catch {
      warnings.push(
        candidate.candidateType === "SCREENSHOT"
          ? "BUSINESS_SCREENSHOT_FAILED"
          : candidate.candidateType === "LOGO"
            ? "BUSINESS_LOGO_NOT_FOUND"
            : "BUSINESS_IMAGE_CANDIDATE_FAILED",
      );
    }
  }
  return { assets, warnings: [...new Set(warnings)] };
}
