import "server-only";

export type DiscoveredPlace = {
  googlePlaceId: string;
  businessName: string;
  category: string | null;
  address: string | null;
  city: string | null;
  websiteUrl: string;
  normalizedDomain: string;
  phone: string | null;
  rating: number | null;
  reviewCount: number | null;
  raw: Record<string, unknown>;
};

type PlacesTextSearchResponse = {
  places?: Array<{
    id?: string;
    displayName?: { text?: string };
    formattedAddress?: string;
    websiteUri?: string;
    nationalPhoneNumber?: string;
    rating?: number;
    userRatingCount?: number;
    primaryTypeDisplayName?: { text?: string };
    businessStatus?: string;
  }>;
  error?: { message?: string; status?: string };
};

export function getGooglePlacesApiKey(): string | null {
  return (
    process.env.GOOGLE_PLACES_API_KEY?.trim() ||
    process.env.GOOGLE_MAPS_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    null
  );
}

export function normalizeWebsiteDomain(url: string): string | null {
  try {
    const parsed = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    return parsed.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

function extractCityFromAddress(
  formattedAddress: string | undefined,
  fallbackLocation: string,
): string | null {
  if (!formattedAddress) return fallbackLocation.trim() || null;
  const parts = formattedAddress
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    // UK addresses typically look like "12 High St, Manchester M1 1AA, UK"
    const candidate = parts[parts.length - 2] ?? parts[0];
    return candidate.replace(/\s+[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i, "").trim();
  }
  return fallbackLocation.trim() || null;
}

/**
 * Discover top-rated nearby businesses using Google Places API (New) Text Search.
 */
export async function searchNearbyBusinesses(input: {
  businessCategory: string;
  locationQuery: string;
  minRating?: number;
  maxResults?: number;
}): Promise<DiscoveredPlace[]> {
  const apiKey = getGooglePlacesApiKey();
  if (!apiKey) {
    throw new Error(
      "GOOGLE_PLACES_API_KEY is not configured. Add it to your environment variables to discover businesses.",
    );
  }

  const maxResults = Math.min(20, Math.max(1, input.maxResults ?? 15));
  const minRating = input.minRating ?? 4.0;
  const textQuery = `${input.businessCategory.trim()} in ${input.locationQuery.trim()}`;

  const response = await fetch(
    "https://places.googleapis.com/v1/places:searchText",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": [
          "places.id",
          "places.displayName",
          "places.formattedAddress",
          "places.websiteUri",
          "places.nationalPhoneNumber",
          "places.rating",
          "places.userRatingCount",
          "places.primaryTypeDisplayName",
          "places.businessStatus",
        ].join(","),
      },
      body: JSON.stringify({
        textQuery,
        maxResultCount: maxResults,
        languageCode: "en-GB",
        regionCode: "GB",
        rankPreference: "RELEVANCE",
      }),
    },
  );

  const data = (await response.json()) as PlacesTextSearchResponse;
  if (!response.ok) {
    throw new Error(
      data.error?.message ||
        `Google Places API returned HTTP ${response.status}.`,
    );
  }

  const results: DiscoveredPlace[] = [];
  for (const place of data.places ?? []) {
    if (!place.id || !place.displayName?.text) continue;
    if (place.businessStatus && place.businessStatus !== "OPERATIONAL") {
      continue;
    }
    if (!place.websiteUri) continue;
    if (
      typeof place.rating === "number" &&
      place.rating < minRating
    ) {
      continue;
    }
    const normalizedDomain = normalizeWebsiteDomain(place.websiteUri);
    if (!normalizedDomain) continue;

    // Skip big social/aggregator domains that aren't the business's own website.
    if (
      /^(facebook|instagram|tiktok|linkedin|twitter|x|yelp|tripadvisor|yell|checkatrade|trustpilot|treatwell|fresha|just-eat|deliveroo|ubereats)\./i.test(
        normalizedDomain,
      )
    ) {
      continue;
    }

    results.push({
      googlePlaceId: place.id,
      businessName: place.displayName.text.trim(),
      category:
        place.primaryTypeDisplayName?.text?.trim() ||
        input.businessCategory.trim(),
      address: place.formattedAddress?.trim() || null,
      city: extractCityFromAddress(place.formattedAddress, input.locationQuery),
      websiteUrl: place.websiteUri.trim(),
      normalizedDomain,
      phone: place.nationalPhoneNumber?.trim() || null,
      rating: typeof place.rating === "number" ? place.rating : null,
      reviewCount:
        typeof place.userRatingCount === "number"
          ? place.userRatingCount
          : null,
      raw: place as Record<string, unknown>,
    });
  }

  // Sort highest rated & most reviewed first.
  return results.sort((a, b) => {
    const ratingDiff = (b.rating ?? 0) - (a.rating ?? 0);
    if (Math.abs(ratingDiff) >= 0.2) return ratingDiff;
    return (b.reviewCount ?? 0) - (a.reviewCount ?? 0);
  });
}
