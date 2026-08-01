import type {
  BusinessResearchImageCandidate,
  WebsiteAssetContext,
  WebsiteAssetType,
} from "./contracts";

const ignoredSubjectWords = new Set([
  "about",
  "and",
  "from",
  "image",
  "our",
  "photo",
  "the",
  "this",
  "with",
]);

function cleanText(value: string | undefined, maximum = 500) {
  return value?.replace(/\s+/g, " ").trim().slice(0, maximum) || undefined;
}

function inferAssetType(input: {
  imageUrl: string;
  pageUrl: string;
  pageType: string;
  altText?: string;
  nearbyHeading?: string;
}): WebsiteAssetType {
  const value = [
    input.imageUrl,
    input.pageUrl,
    input.pageType,
    input.altText,
    input.nearbyHeading,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  if (/logo|wordmark|brandmark/.test(value)) return "logo";
  if (/favicon|\bicon\b|sprite/.test(value)) return "icon";
  if (
    /testimonial|review[-_ ]?(?:avatar|author)|customer[-_ ]?avatar/.test(value)
  )
    return "testimonial_avatar";
  if (
    /screenshot|dashboard|interface|software|app[-_ ]?(?:screen|ui)|\bui\b/.test(
      value,
    )
  )
    return "product_screenshot";
  if (/founder|owner|director|ceo/.test(value)) return "founder_photo";
  if (/team|staff|people|employee/.test(value)) return "team_photo";
  if (
    /location|venue|office|studio|restaurant|storefront|shopfront|premises/.test(
      value,
    )
  )
    return "location_photo";
  if (/packag|bottle|\bbag\b|box|label/.test(value)) return "packaging_photo";
  if (/decorat|background|pattern|texture|divider/.test(value))
    return "decorative";
  if (/service|consult|treatment|appointment|booking/.test(value))
    return "service_photo";
  if (/product|shop|collection|menu|catalog/.test(value))
    return "product_photo";
  return "unknown";
}

function inferSubjects(...values: Array<string | undefined>) {
  return [
    ...new Set(
      values
        .filter((value): value is string => Boolean(value))
        .join(" ")
        .toLowerCase()
        .replace(/https?:\/\/\S+/g, " ")
        .match(/[a-z][a-z0-9-]{2,}/g)
        ?.filter((word) => !ignoredSubjectWords.has(word)) ?? [],
    ),
  ].slice(0, 12);
}

function normalizeImageUrl(value: string, baseUrl: string) {
  try {
    const url = new URL(value, baseUrl);
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

export function extractMarkdownImageContexts(
  markdown: string,
  pageUrl: string,
) {
  const contexts = new Map<
    string,
    { altText?: string; nearbyHeading?: string; nearbyText?: string }
  >();
  let heading: string | undefined;
  const lines = markdown.split(/\r?\n/);
  for (const [index, line] of lines.entries()) {
    const headingMatch = line.match(/^#{1,6}\s+(.+)$/);
    if (headingMatch) heading = cleanText(headingMatch[1], 200);
    for (const match of line.matchAll(
      /!\[([^\]]*)\]\(([^\s)]+)(?:\s+["'][^"']*["'])?\)/g,
    )) {
      const url = normalizeImageUrl(match[2], pageUrl);
      if (!url) continue;
      const nearbyText = cleanText(
        [lines[index - 1], line.replace(match[0], ""), lines[index + 1]]
          .filter(Boolean)
          .join(" ")
          .replace(/[#*_>`\[\]()]/g, " "),
      );
      contexts.set(url, {
        altText: cleanText(match[1], 300),
        nearbyHeading: heading,
        nearbyText,
      });
    }
  }
  return contexts;
}

export function buildWebsiteAssetContext(input: {
  imageUrl: string;
  pageUrl: string;
  pageTitle?: string;
  pageDescription?: string;
  pageType: string;
  markdownContext?: {
    altText?: string;
    nearbyHeading?: string;
    nearbyText?: string;
  };
}): WebsiteAssetContext {
  const pageTitle = cleanText(input.pageTitle, 300);
  const altText = cleanText(input.markdownContext?.altText, 300);
  const nearbyHeading = cleanText(input.markdownContext?.nearbyHeading, 300);
  const nearbyText = cleanText(
    input.markdownContext?.nearbyText ?? input.pageDescription,
  );
  const inferredAssetType = inferAssetType({
    imageUrl: input.imageUrl,
    pageUrl: input.pageUrl,
    pageType: input.pageType,
    altText,
    nearbyHeading,
  });
  return {
    pageUrl: input.pageUrl,
    pageTitle,
    altText,
    nearbyHeading,
    nearbyText,
    inferredAssetType,
    inferredSubjects: inferSubjects(altText, nearbyHeading, pageTitle),
    relatedProductOrService: [
      "product_photo",
      "product_screenshot",
      "service_photo",
    ].includes(inferredAssetType)
      ? (nearbyHeading ?? pageTitle)
      : undefined,
    ownershipBasis: "confirmed_domain",
    approvalStatus: "proposed",
  };
}

export function deduplicateWebsiteImageCandidates(
  candidates: BusinessResearchImageCandidate[],
) {
  const seen = new Set<string>();
  return candidates.filter((candidate) => {
    const key = normalizeImageUrl(candidate.url, candidate.sourceUrl);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
