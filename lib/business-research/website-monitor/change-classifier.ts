/**
 * Classify Firecrawl monitor diffs into Brand Knowledge change proposals.
 * Rule-based first; does not invent customer facts.
 */

import type {
  ClassifiedWebsiteChange,
  FirecrawlMonitorPageEvent,
  WebsiteChangeType,
} from "./types";

function clean(value: string, max = 280) {
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function pageKind(url: string) {
  const path = url.toLowerCase();
  if (/pricing|plans?|packages?/.test(path)) return "pricing";
  if (/products?|shop|collections?|menu/.test(path)) return "products";
  if (/services?|treatments?/.test(path)) return "services";
  if (/features?|changelog|platform/.test(path)) return "features";
  if (/offers?|promo|deals?/.test(path)) return "offers";
  if (/about|our-story|company/.test(path)) return "about";
  if (/locations?|contact|find-us/.test(path)) return "location";
  if (/blog|news|articles?/.test(path)) return "content";
  if (/testimonial|reviews?/.test(path)) return "testimonial";
  return "general";
}

function confidenceFromJudgment(
  judgment?: FirecrawlMonitorPageEvent["judgment"],
  isMeaningful?: boolean | null,
) {
  if (isMeaningful === false) return 0.2;
  const level = (judgment?.confidence ?? "").toLowerCase();
  if (level === "high") return 0.85;
  if (level === "medium") return 0.65;
  if (level === "low") return 0.45;
  if (isMeaningful) return 0.7;
  return 0.55;
}

function inferTypeFromText(
  url: string,
  text: string,
): { changeType: WebsiteChangeType; fieldType: string } {
  const kind = pageKind(url);
  const blob = text.toLowerCase();

  if (
    kind === "pricing" ||
    /£|\$|€|\bprice\b|\b\/mo\b|\bper month\b/.test(blob)
  ) {
    return { changeType: "PRICE_CHANGE", fieldType: "PRICE" };
  }
  if (
    kind === "offers" ||
    /\b\d+%\s*off\b|limited[- ]time|free trial|sale\b/.test(blob)
  ) {
    return { changeType: "NEW_OFFER", fieldType: "OFFER" };
  }
  if (kind === "products" || /\bnew product\b|launched\b|now available\b/.test(blob)) {
    return { changeType: "NEW_PRODUCT", fieldType: "PRODUCT" };
  }
  if (kind === "services") {
    return { changeType: "NEW_SERVICE", fieldType: "SERVICE" };
  }
  if (kind === "features" || /\bnew feature\b|now supports\b/.test(blob)) {
    return { changeType: "NEW_FEATURE", fieldType: "FEATURE" };
  }
  if (kind === "testimonial" || /\bcustomer said\b|testimonial\b/.test(blob)) {
    return { changeType: "NEW_TESTIMONIAL", fieldType: "TESTIMONIAL" };
  }
  if (kind === "content") {
    return { changeType: "NEW_ARTICLE", fieldType: "CONTENT_TOPIC" };
  }
  if (kind === "location" || /\bnow open\b|new location\b|serving\b/.test(blob)) {
    return { changeType: "NEW_LOCATION", fieldType: "LOCATION" };
  }
  if (kind === "about") {
    return { changeType: "POSITIONING_CHANGE", fieldType: "BUSINESS_DESCRIPTION" };
  }
  return { changeType: "CONTENT_UPDATE", fieldType: "WEBSITE_CONTENT" };
}

function opportunityFor(changeType: WebsiteChangeType): {
  createsOpportunity: boolean;
  opportunityCategory?: ClassifiedWebsiteChange["opportunityCategory"];
} {
  switch (changeType) {
    case "NEW_PRODUCT":
      return { createsOpportunity: true, opportunityCategory: "PRODUCT" };
    case "NEW_SERVICE":
      return { createsOpportunity: true, opportunityCategory: "SERVICE" };
    case "NEW_OFFER":
    case "PRICE_CHANGE":
      return { createsOpportunity: true, opportunityCategory: "PROMOTION" };
    case "NEW_FEATURE":
    case "NEW_TESTIMONIAL":
    case "NEW_ARTICLE":
    case "NEW_LOCATION":
    case "POSITIONING_CHANGE":
      return { createsOpportunity: true, opportunityCategory: "ANNOUNCEMENT" };
    default:
      return { createsOpportunity: false };
  }
}

function titleFor(changeType: WebsiteChangeType, url: string) {
  const host = (() => {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return "your website";
    }
  })();
  switch (changeType) {
    case "NEW_PRODUCT":
      return "New product detected on your website";
    case "NEW_SERVICE":
      return "New service detected on your website";
    case "PRICE_CHANGE":
      return "Pricing update detected on your website";
    case "NEW_OFFER":
      return "New offer detected on your website";
    case "NEW_FEATURE":
      return "New feature or product update detected";
    case "NEW_TESTIMONIAL":
      return "New testimonial content detected";
    case "NEW_ARTICLE":
      return "New article or news post detected";
    case "NEW_LOCATION":
      return "Location or service-area update detected";
    case "POSITIONING_CHANGE":
      return "Positioning update detected on your website";
    default:
      return `Website update detected on ${host}`;
  }
}

/**
 * Classify a single Firecrawl monitor.page event into 0+ knowledge proposals.
 * Skips non-meaningful noise when the judge says so.
 */
export function classifyMonitorPageEvent(
  event: FirecrawlMonitorPageEvent,
): ClassifiedWebsiteChange[] {
  const url = event.url?.trim();
  if (!url) return [];

  const status = (event.status ?? "").toLowerCase();
  if (status === "same" || status === "error") return [];

  const judgment = event.judgment;
  const meaningful =
    event.isMeaningful ??
    judgment?.meaningful ??
    (status === "changed" || status === "new");

  // When judging ran and said noise, ignore.
  if (event.isMeaningful === false || judgment?.meaningful === false) {
    return [];
  }

  const confidence = confidenceFromJudgment(judgment, meaningful);
  const changes: ClassifiedWebsiteChange[] = [];

  const meaningfulChanges = judgment?.meaningfulChanges ?? [];
  if (meaningfulChanges.length) {
    for (const item of meaningfulChanges.slice(0, 6)) {
      const text = [item.before, item.after, item.reason, item.type]
        .filter(Boolean)
        .join(" ");
      const inferred = inferTypeFromText(url, text);
      const opportunity = opportunityFor(inferred.changeType);
      // Price changes update knowledge but only create posts when promotional.
      const createsOpportunity =
        inferred.changeType === "PRICE_CHANGE"
          ? /off|sale|discount|promo/i.test(text)
          : opportunity.createsOpportunity;

      changes.push({
        changeType: inferred.changeType,
        fieldType: inferred.fieldType,
        title: titleFor(inferred.changeType, url),
        summary: clean(
          item.reason ||
            judgment?.reason ||
            `${item.type ?? "changed"}: ${item.after ?? item.before ?? "website update"}`,
          400,
        ),
        oldValue: item.before ?? null,
        newValue: item.after ?? null,
        sourceUrl: url,
        confidence,
        createsOpportunity,
        opportunityCategory: createsOpportunity
          ? opportunity.opportunityCategory
          : undefined,
      });
    }
    return changes;
  }

  // Fallback: whole-page change without structured judgment details.
  const diffText =
    typeof event.diff?.text === "string" ? event.diff.text : "";
  const inferred = inferTypeFromText(url, `${diffText} ${judgment?.reason ?? ""}`);
  const opportunity = opportunityFor(inferred.changeType);

  // Structured JSON field diffs (e.g. plans[0].price).
  const jsonDiff =
    event.diff?.json && typeof event.diff.json === "object"
      ? (event.diff.json as Record<string, unknown>)
      : null;
  if (jsonDiff && !Array.isArray(jsonDiff)) {
    for (const [path, value] of Object.entries(jsonDiff).slice(0, 8)) {
      if (!value || typeof value !== "object") continue;
      const pair = value as { previous?: unknown; current?: unknown };
      if (!("previous" in pair) && !("current" in pair)) continue;
      const pathText = path.toLowerCase();
      const changeType: WebsiteChangeType = /price|plan|cost/.test(pathText)
        ? "PRICE_CHANGE"
        : /feature/.test(pathText)
          ? "NEW_FEATURE"
          : inferred.changeType;
      const opp = opportunityFor(changeType);
      changes.push({
        changeType,
        fieldType: /price/.test(pathText) ? "PRICE" : inferred.fieldType,
        title: titleFor(changeType, url),
        summary: clean(
          `${path}: ${String(pair.previous ?? "—")} → ${String(pair.current ?? "—")}`,
          400,
        ),
        oldValue: pair.previous ?? null,
        newValue: pair.current ?? null,
        sourceUrl: url,
        confidence: Math.max(confidence, 0.75),
        createsOpportunity:
          changeType === "PRICE_CHANGE" ? false : opp.createsOpportunity,
        opportunityCategory:
          changeType === "PRICE_CHANGE"
            ? undefined
            : opp.opportunityCategory,
      });
    }
    if (changes.length) return changes;
  }

  if (!meaningful && !diffText) return [];

  changes.push({
    changeType: inferred.changeType,
    fieldType: inferred.fieldType,
    title: titleFor(inferred.changeType, url),
    summary: clean(
      judgment?.reason ||
        (status === "new"
          ? "A new page appeared on the website."
          : "Content on this page changed."),
      400,
    ),
    oldValue: null,
    newValue: null,
    sourceUrl: url,
    confidence,
    createsOpportunity: opportunity.createsOpportunity,
    opportunityCategory: opportunity.opportunityCategory,
  });

  return changes;
}

export function eventDedupeKey(input: {
  monitorId?: string | null;
  checkId?: string | null;
  url?: string | null;
  status?: string | null;
  eventType?: string | null;
  externalId?: string | null;
}) {
  if (input.externalId?.trim()) {
    return [
      input.eventType ?? "monitor.page",
      input.externalId.trim(),
      input.url ?? "",
    ].join("|");
  }
  return [
    input.eventType ?? "monitor.page",
    input.monitorId ?? "",
    input.checkId ?? "",
    input.url ?? "",
    input.status ?? "",
  ].join("|");
}
