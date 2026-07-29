import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage, type AssetStorage } from "@/lib/brandforge/storage";
import { assertSafeWebsiteUrl } from "@/lib/websites/safe-analyzer";
import type { BusinessResearchAssetCandidate } from "./contracts";

const allowedMimeTypes = new Set(["image/png", "image/jpeg", "image/webp"]);
const maxAssetBytes = 5_000_000;

export type PrivateResearchAsset = BusinessResearchAssetCandidate & {
  remoteUrl: string;
};

type PrivateAssetDependencies = {
  storage?: Pick<AssetStorage, "upload">;
  fetcher?: typeof fetch;
  assertPublicUrl?: (url: string) => Promise<URL>;
};

async function fetchPublicImage(
  rawUrl: string,
  dependencies: Required<Pick<PrivateAssetDependencies, "fetcher" | "assertPublicUrl">>,
) {
  let url = (await dependencies.assertPublicUrl(rawUrl)).toString();
  for (let redirects = 0; redirects <= 3; redirects += 1) {
    const response = await dependencies.fetcher(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || redirects === 3) throw new Error("ASSET_REDIRECT_BLOCKED");
      url = (await dependencies.assertPublicUrl(new URL(location, url).toString())).toString();
      continue;
    }
    if (!response.ok) throw new Error("ASSET_UNAVAILABLE");
    const mimeType = response.headers.get("content-type")?.split(";", 1)[0]?.toLowerCase() ?? "";
    if (!allowedMimeTypes.has(mimeType)) throw new Error("ASSET_UNSAFE_MIME");
    const declaredBytes = Number(response.headers.get("content-length") ?? 0);
    if (declaredBytes > maxAssetBytes) throw new Error("ASSET_TOO_LARGE");
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!bytes.byteLength || bytes.byteLength > maxAssetBytes)
      throw new Error("ASSET_TOO_LARGE");
    return { bytes, mimeType };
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
    dependencies.storage ?? new SupabaseAssetStorage(createSupabaseAdminClient());
  const fetcher = dependencies.fetcher ?? fetch;
  const assertPublicUrl = dependencies.assertPublicUrl ?? assertSafeWebsiteUrl;
  const assets: PrivateResearchAsset[] = [];
  const warnings: string[] = [];

  for (const candidate of input.candidates) {
    try {
      const downloaded = await fetchPublicImage(candidate.url, {
        fetcher,
        assertPublicUrl,
      });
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
