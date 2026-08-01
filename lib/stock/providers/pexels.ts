import "server-only";

import type {
  StockProvider,
  StockSearchRequest,
  StockSearchResult,
  StockUsageContext,
} from "./types";

type PexelsPhoto = {
  id: number;
  width: number;
  height: number;
  url: string;
  photographer?: string;
  photographer_url?: string;
  avg_color?: string;
  alt?: string;
  src?: {
    original?: string;
    large2x?: string;
    portrait?: string;
    landscape?: string;
    medium?: string;
  };
};

export class PexelsStockProvider implements StockProvider {
  readonly name = "pexels" as const;

  constructor(
    private readonly apiKey: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async searchPhotos(
    request: StockSearchRequest,
  ): Promise<StockSearchResult[]> {
    const query = request.query.replace(/\s+/g, " ").trim().slice(0, 120);
    if (!query) throw new Error("A concise stock image query is required.");
    const url = new URL("https://api.pexels.com/v1/search");
    url.searchParams.set("query", query);
    url.searchParams.set("orientation", request.orientation);
    url.searchParams.set(
      "per_page",
      String(Math.min(80, Math.max(1, request.pageSize))),
    );
    url.searchParams.set("size", "small");
    const response = await this.fetcher(url, {
      headers: { Authorization: this.apiKey },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok)
      throw new Error(
        response.status === 429
          ? "The stock provider is temporarily rate limited."
          : "The stock provider search failed.",
      );
    const payload = (await response.json()) as { photos?: PexelsPhoto[] };
    const retrievedAt = new Date().toISOString();
    return (payload.photos ?? [])
      .filter(
        (photo) =>
          photo.width >= request.minimumWidth &&
          photo.height >= request.minimumHeight &&
          Boolean(photo.src?.original),
      )
      .map((photo) => ({
        id: String(photo.id),
        width: photo.width,
        height: photo.height,
        imageUrl:
          request.orientation === "portrait"
            ? (photo.src?.portrait ??
              photo.src!.large2x ??
              photo.src!.original!)
            : request.orientation === "landscape"
              ? (photo.src?.landscape ??
                photo.src!.large2x ??
                photo.src!.original!)
              : (photo.src?.large2x ??
                photo.src!.medium ??
                photo.src!.original!),
        altText: photo.alt?.slice(0, 500) ?? "Licensed supporting image",
        averageColour: photo.avg_color,
        provenance: {
          provider: this.name,
          providerAssetId: String(photo.id),
          photographerName: photo.photographer,
          photographerUrl: photo.photographer_url,
          providerPageUrl: photo.url,
          licenceName: "Pexels License",
          licenceUrl: "https://www.pexels.com/license/",
          originalAssetUrl: photo.src!.original!,
          retrievedAt,
        },
      }));
  }

  async registerUse(_result: StockSearchResult, _context: StockUsageContext) {
    // Pexels has no usage-registration endpoint. BrandForge persists every use
    // through LicensedStockService and retains the required attribution links.
  }
}
