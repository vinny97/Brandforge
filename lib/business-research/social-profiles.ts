const excludedPathSegments = new Set([
  "explore",
  "p",
  "reel",
  "reels",
  "stories",
  "tv",
  "watch",
  "video",
  "videos",
]);

/** Keeps only account-level public profiles, never individual social posts or videos. */
export function isPublicBusinessProfileUrl(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const segments = url.pathname.split("/").filter(Boolean);
    const firstSegment = segments[0]?.toLowerCase();

    if (host === "instagram.com")
      return Boolean(
        firstSegment &&
        segments.length === 1 &&
        !excludedPathSegments.has(firstSegment),
      );
    if (host === "tiktok.com")
      return Boolean(segments.length === 1 && segments[0]?.startsWith("@"));
    if (host === "youtube.com")
      return Boolean(
        (segments.length === 1 && segments[0]?.startsWith("@")) ||
        (segments.length === 2 &&
          ["channel", "c", "user"].includes(firstSegment ?? "")),
      );
    if (host === "linkedin.com")
      return Boolean(segments.length === 2 && firstSegment === "company");
    if (host === "facebook.com")
      return Boolean(
        firstSegment &&
        segments.length === 1 &&
        !excludedPathSegments.has(firstSegment),
      );
    if (host === "x.com" || host === "twitter.com")
      return Boolean(
        firstSegment &&
        segments.length === 1 &&
        !excludedPathSegments.has(firstSegment),
      );
    if (host === "pinterest.com" || host === "pinterest.co.uk")
      return Boolean(
        firstSegment &&
        segments.length === 1 &&
        !excludedPathSegments.has(firstSegment) &&
        !["pin", "search"].includes(firstSegment),
      );
    return host === "google.com" && url.pathname.startsWith("/maps/");
  } catch {
    return false;
  }
}

export function publicBusinessProfileUrls(values: string[]) {
  return [...new Set(values.filter(isPublicBusinessProfileUrl))];
}
