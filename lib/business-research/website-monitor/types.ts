export const websiteChangeTypes = [
  "NEW_PRODUCT",
  "NEW_SERVICE",
  "PRICE_CHANGE",
  "NEW_OFFER",
  "NEW_FEATURE",
  "NEW_TESTIMONIAL",
  "NEW_ARTICLE",
  "NEW_LOCATION",
  "POSITIONING_CHANGE",
  "CONTENT_UPDATE",
  "UNKNOWN_CHANGE",
] as const;
export type WebsiteChangeType = (typeof websiteChangeTypes)[number];

export const websiteMonitorStatuses = [
  "PENDING",
  "ACTIVE",
  "PAUSED",
  "FAILED",
  "DISABLED",
] as const;
export type WebsiteMonitorStatus = (typeof websiteMonitorStatuses)[number];

export type ClassifiedWebsiteChange = {
  changeType: WebsiteChangeType;
  fieldType: string;
  title: string;
  summary: string;
  oldValue: unknown;
  newValue: unknown;
  sourceUrl: string;
  confidence: number;
  /** When true, Opportunity Engine should surface a content idea. */
  createsOpportunity: boolean;
  opportunityCategory?:
    | "PRODUCT"
    | "SERVICE"
    | "PROMOTION"
    | "ANNOUNCEMENT"
    | "GENERAL";
};

export type FirecrawlMonitorPageEvent = {
  monitorId?: string;
  checkId?: string;
  url?: string;
  status?: string;
  previousScrapeId?: string | null;
  currentScrapeId?: string | null;
  error?: string | null;
  isMeaningful?: boolean | null;
  judgment?: {
    meaningful?: boolean;
    confidence?: string;
    reason?: string;
    meaningfulChanges?: Array<{
      type?: string;
      before?: string;
      after?: string;
      reason?: string;
    }>;
  } | null;
  diff?: {
    text?: string;
    json?: unknown;
  } | null;
  snapshot?: {
    json?: unknown;
  } | null;
};

export type FirecrawlMonitorWebhookPayload = {
  success?: boolean;
  type?: string;
  id?: string;
  webhookId?: string;
  data?: FirecrawlMonitorPageEvent[] | Array<Record<string, unknown>>;
  metadata?: Record<string, unknown>;
  error?: string;
};
