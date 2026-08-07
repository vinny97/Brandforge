import type { ValidationCategory } from "./fixtures";
import type { AutoScore, HumanReviewFields } from "./score";
import type { CreditEstimate } from "./credits";

export type ValidationCaseResult = {
  fixtureId: string;
  businessName: string;
  website: string;
  category: ValidationCategory;
  /** Pipeline outputs */
  detectedBusinessModel: string | null;
  generatedDescription: string | null;
  mainOfferings: string[];
  targetAudience: string | null;
  locationMarket: string | null;
  confidence: number | null;
  readinessReady: boolean;
  readinessReasons: string[];
  previewGenerationAllowed: boolean;
  pagesMapped: string[];
  pagesScraped: string[];
  homepageOnly: boolean;
  secondaryPagesHelped: boolean | null;
  firecrawlCredits: CreditEstimate;
  geminiModel: string | null;
  synthesisProvider: string | null;
  scanLatencyMs: number | null;
  synthesisLatencyMs: number | null;
  totalLatencyMs: number | null;
  unsupportedClaims: string[];
  confirmedFactsAltered: boolean;
  confirmedFactsNotes: string;
  autoScore: AutoScore;
  humanReview: HumanReviewFields;
  finalVerdict: "PASS" | "PARTIAL" | "FAIL" | "ERROR" | "PENDING_HUMAN";
  error: string | null;
  warnings: string[];
  ranLive: boolean;
  timestamp: string;
};

export type ValidationSummaryReport = {
  generatedAt: string;
  mode: "live" | "dry" | "mixed";
  fixtureCount: number;
  completedCount: number;
  errorCount: number;
  /** Auto-verdict rates (before human). */
  passRate: number;
  partialRate: number;
  failRate: number;
  averageFirecrawlCredits: number;
  averageScanLatencyMs: number | null;
  averageSynthesisLatencyMs: number | null;
  averageTotalLatencyMs: number | null;
  failureReasons: Array<{ reason: string; count: number }>;
  weakCategories: Array<{ category: string; passRate: number; cases: number }>;
  mostCommonWrongFields: Array<{ field: string; count: number }>;
  homepageInsufficientCases: string[];
  secondaryPagesFixedCases: string[];
  primaryMetricNote: string;
  flagsEnabled: false;
  cases: ValidationCaseResult[];
};
