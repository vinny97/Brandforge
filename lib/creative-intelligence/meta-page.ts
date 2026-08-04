/**
 * Extracts a Meta/Facebook page ID from Ad Library or profile URLs so sources
 * can collect without requiring the customer to paste the raw ID.
 */
export function extractMetaPageId(input: {
  pageId?: string | null;
  libraryUrl?: string | null;
  pageUrl?: string | null;
}): string | undefined {
  const explicit = input.pageId?.trim();
  if (explicit && /^\d{5,30}$/.test(explicit)) return explicit;

  for (const raw of [input.libraryUrl, input.pageUrl, explicit]) {
    if (!raw?.trim()) continue;
    const value = raw.trim();
    if (/^\d{5,30}$/.test(value)) return value;
    try {
      const url = new URL(value);
      const host = url.hostname.toLowerCase();
      if (
        !host.includes("facebook.com") &&
        !host.includes("fb.com") &&
        !host.includes("instagram.com")
      )
        continue;

      const candidates = [
        url.searchParams.get("view_all_page_id"),
        url.searchParams.get("page_id"),
        url.searchParams.get("id"),
      ];
      for (const candidate of candidates) {
        if (candidate && /^\d{5,30}$/.test(candidate)) return candidate;
      }

      // /people/Name/123456789/ or /pages/Name/123456789
      const pathMatch = url.pathname.match(
        /\/(?:pages|people)\/[^/]+\/(\d{5,30})(?:\/|$)/i,
      );
      if (pathMatch?.[1]) return pathMatch[1];

      // profile.php?id= already covered via searchParams id=
    } catch {
      // Fall through for non-URL text.
    }
  }
  return undefined;
}

export function isMetaAdLibraryUrl(value?: string | null) {
  if (!value) return false;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return (
      (host.includes("facebook.com") || host.includes("fb.com")) &&
      url.pathname.toLowerCase().includes("/ads/library")
    );
  } catch {
    return false;
  }
}
