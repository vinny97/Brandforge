import { z } from "zod";
import {
  DEFAULT_RIVERFLOW_MODELS,
  riverflowModelSchema,
} from "@/lib/ai-image/riverflow-models";

const serverEnvironmentSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  APP_URL: z.string().url().optional(),
  RESEND_API_KEY: z.string().min(10).optional(),
  RESEND_FROM_EMAIL: z.string().email().default("hello@info.brand-forge.co.uk"),
  OPENAI_API_KEY: z.string().min(20).optional(),
  OPENAI_TEXT_MODEL: z.string().default("gpt-4.1-mini"),
  OPENAI_IMAGE_MODEL: z.string().default("gpt-image-2"),
  OPENAI_QA_MODEL: z.string().default("gpt-4.1-mini"),
  /**
   * Google Cloud Vertex AI (preferred text path).
   * Uses GOOGLE_API_KEY + project/location — not the AI Studio GEMINI_API_KEY.
   */
  GOOGLE_API_KEY: z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length ? trimmed : undefined;
  }, z.string().min(20).optional()),
  GOOGLE_CLOUD_PROJECT: z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length ? trimmed : undefined;
  }, z.string().min(2).optional()),
  GOOGLE_CLOUD_LOCATION: z.string().min(2).default("global"),
  /** Model for business-profile / evidence synthesis on Vertex. */
  GEMINI_BUSINESS_PROFILE_MODEL: z
    .string()
    .min(3)
    .default("gemini-3.5-flash-lite"),
  /**
   * Google AI Studio key (used for Instagram vision analysis; prefer Vertex
   * GOOGLE_API_KEY for text). Empty string is treated as unset.
   */
  GEMINI_API_KEY: z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length ? trimmed : undefined;
  }, z.string().min(20).optional()),
  /** General Vertex text fallback after flash-lite for business / structured tasks. */
  GEMINI_TEXT_MODEL: z.string().min(3).default("gemini-3.5-flash"),
  /** Vertex / Google image model for free-preview and creative visuals. */
  GEMINI_IMAGE_MODEL: z.string().min(3).default("gemini-3.1-flash-image"),
  RUNWAY_API: z.string().min(20).optional(),
  RUNWAYML_API_SECRET: z.string().min(20).optional(),
  RUNWAY_VIDEO_MODEL: z.literal("gen4_turbo").default("gen4_turbo"),
  RUNWAY_PREMIUM_VIDEO_MODEL: z.literal("gen4.5").default("gen4.5"),
  RUNWAY_VIDEO_DURATION_SECONDS: z.coerce
    .number()
    .int()
    .min(2)
    .max(10)
    .default(5),
  RUNWAY_VIDEO_RATIO: z.literal("720:1280").default("720:1280"),
  RUNWAY_MAX_CLIPS_PER_REEL: z.coerce.number().int().min(1).max(2).default(2),
  RUNWAY_JOB_CONCURRENCY: z.coerce.number().int().min(1).max(2).default(1),
  OPENROUTER_VIDEO_DURATION_SECONDS: z.coerce.number().int().min(2).max(6).default(5),
  OPENROUTER_WAN_3_COST_PER_SECOND: z.coerce.number().positive().default(0.06),
  OPENROUTER_WAN_3_PRIME_COST_PER_SECOND: z.coerce.number().positive().default(0.098),
  OPENAI_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  OPENAI_REQUEST_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(5_000)
    .max(300_000)
    .default(120_000),
  IMAGE_PROVIDER: z.enum(["auto", "openai", "openrouter", "comfyui", "modal"]).default("auto"),
  COMFYUI_API_URL: z.string().url().optional(),
  COMFYUI_API_TOKEN: z.string().min(1).optional(),
  COMFYUI_WORKFLOW_ID: z.string().min(1).optional(),
  OPENROUTER_API_KEY: z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length ? trimmed : undefined;
  }, z.string().min(20).optional()),
  /** Imejis template-rendering key; only used when its rollout flag is on. */
  IMEJIS_API_KEY: z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length ? trimmed : undefined;
  }, z.string().min(10).optional()),
  OPENROUTER_IMAGE_MODEL: z
    .string()
    .min(3)
    .default("google/gemini-3.1-flash-image"),
  /** Higher quality first onboarding preview. */
  ONBOARDING_PREVIEW_PRIMARY_IMAGE_MODEL: z
    .string()
    .min(3)
    .default("sourceful/riverflow-v2.5-pro"),
  /** Lower-cost second onboarding preview. */
  ONBOARDING_PREVIEW_SECONDARY_IMAGE_MODEL: z
    .string()
    .min(3)
    .default("sourceful/riverflow-v2.5-fast"),
  /** Vision-capable model that rejects unusable complete AI posts. */
  ONBOARDING_VISUAL_QA_MODEL: z
    .string()
    .min(3)
    .default("google/gemini-3.1-flash-lite"),
  /** Vision model used to analyse a brand's recent public Instagram posts (Gemini API). */
  INSTAGRAM_ANALYSIS_VISION_MODEL: z
    .string()
    .min(3)
    .default("gemini-3.1-flash-lite"),
  /** Instaloader binary used by the daily/onboarding Instagram harvest pipeline. */
  INSTALOADER_BIN: z.string().min(1).default("instaloader"),
  /** Optional Instaloader session file for authenticated/private profile access. */
  INSTALOADER_SESSIONFILE: z.string().min(1).optional(),
  /**
   * Base64-encoded Instaloader session file contents (useful when a mounted
   * secret file path is not available, e.g. Cloud Run env configuration).
   */
  INSTALOADER_SESSIONFILE_BASE64: z.string().min(1).optional(),
  /** Optional Instaloader login username (used with sessionfile or password). */
  INSTALOADER_LOGIN_USERNAME: z.string().min(1).optional(),
  /** Optional Instaloader login password (prefer a session file in production). */
  INSTALOADER_PASSWORD: z.string().min(1).optional(),
  /**
   * Instagram currently redirects logged-out traffic to a login page, so
   * anonymous Instaloader fetches fail (often slowly). Default to requiring
   * configured credentials unless explicitly enabled for local experiments.
   */
  INSTALOADER_ALLOW_ANONYMOUS: z.enum(["true", "false"]).default("false"),
  /** Per-connection Instaloader request timeout in seconds. */
  INSTALOADER_REQUEST_TIMEOUT_SECONDS: z.coerce
    .number()
    .int()
    .min(3)
    .max(120)
    .default(20),
  /** Number of newest posts downloaded per Instagram profile sync. */
  INSTAGRAM_HARVEST_COUNT: z.coerce.number().int().min(1).max(50).default(12),
  /** Number of newest posts analysed with vision to derive the brand style. */
  INSTAGRAM_STYLE_ANALYSIS_POSTS: z.coerce
    .number()
    .int()
    .min(1)
    .max(20)
    .default(5),
  /** Maximum reusable templates derived from Instagram posts per sync. */
  INSTAGRAM_DERIVED_TEMPLATE_LIMIT: z.coerce
    .number()
    .int()
    .min(0)
    .max(10)
    .default(3),
  /** Per-profile Instaloader timeout for daily/manual/scheduled syncs (ms). */
  INSTAGRAM_HARVEST_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(10000)
    .max(900000)
    .default(120000),
  /**
   * When Instaloader cannot reach Instagram (for example, datacenter IPs
   * redirected to the login page and no session/login is configured), fall
   * back to public profile posts via Firecrawl Alexandria when
   * FIRECRAWL_API_KEY is configured. Instaloader remains the primary provider.
   */
  INSTAGRAM_HARVEST_FIRECRAWL_FALLBACK: z
    .enum(["true", "false"])
    .default("true"),
  /**
   * Primary structured text model on OpenRouter (free router by default).
   */
  OPENROUTER_TEXT_MODEL: z.string().min(3).default("openrouter/free"),
  /**
   * Second OpenRouter hop when free router fails (Luna).
   */
  OPENROUTER_LUNA_MODEL: z.string().min(3).default("openai/gpt-5.6-luna"),
  /**
   * Creative-brief-only OpenRouter fallback after Luna is unavailable.
   */
  OPENROUTER_CREATIVE_BRIEF_FALLBACK_MODEL: z
    .string()
    .min(3)
    .default("qwen/qwen3.7-flash"),
  OPENROUTER_SITE_URL: z.string().url().optional(),
  OPENROUTER_APP_NAME: z.string().min(2).max(80).default("BrandForge"),
  RIVERFLOW_STANDARD_MODEL: riverflowModelSchema.default(
    DEFAULT_RIVERFLOW_MODELS.STANDARD,
  ),
  RIVERFLOW_PREMIUM_MODEL: riverflowModelSchema.default(
    DEFAULT_RIVERFLOW_MODELS.PREMIUM,
  ),
  RIVERFLOW_FALLBACK_MODEL: riverflowModelSchema.default(
    DEFAULT_RIVERFLOW_MODELS.FALLBACK,
  ),
  RIVERFLOW_BENCHMARK_MODEL: riverflowModelSchema.default(
    DEFAULT_RIVERFLOW_MODELS.BENCHMARK,
  ),
  COMPOSIO_PROJECT_ID: z
    .string()
    .regex(/^pr_[A-Za-z0-9]+$/)
    .optional(),
  COMPOSIO_API_KEY: z.string().min(20).optional(),
  COMPOSIO_INSTAGRAM_AUTH_CONFIG_ID: z
    .string()
    .regex(/^ac_[A-Za-z0-9_-]+$/)
    .optional(),
  COMPOSIO_TIKTOK_AUTH_CONFIG_ID: z
    .string()
    .regex(/^ac_[A-Za-z0-9_-]+$/)
    .optional(),
  COMPOSIO_TWITTER_AUTH_CONFIG_ID: z
    .string()
    .regex(/^ac_[A-Za-z0-9_-]+$/)
    .optional(),
  COMPOSIO_YOUTUBE_AUTH_CONFIG_ID: z
    .string()
    .regex(/^ac_[A-Za-z0-9_-]+$/)
    .optional(),
  COMPOSIO_LINKEDIN_AUTH_CONFIG_ID: z
    .string()
    .regex(/^ac_[A-Za-z0-9_-]+$/)
    .optional(),
  COMPOSIO_FACEBOOK_AUTH_CONFIG_ID: z
    .string()
    .regex(/^ac_[A-Za-z0-9_-]+$/)
    .optional(),
  CRON_SECRET: z.string().min(20).optional(),
  SUPABASE_ASSET_BUCKET: z.string().default("brandforge-assets"),
  AI_MOCK_MODE: z.enum(["true", "false"]).default("false"),
  DAILY_FULL_GENERATION_LIMIT: z.coerce.number().int().positive().default(5),
  DAILY_COPY_REGENERATION_LIMIT: z.coerce.number().int().positive().default(10),
  DAILY_VISUAL_REGENERATION_LIMIT: z.coerce
    .number()
    .int()
    .positive()
    .default(10),
  MAX_UPLOAD_BYTES: z.coerce.number().int().positive().default(20_971_520),
  MAX_VIDEO_UPLOAD_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(104_857_600),
  JOB_WORKER_ID: z.string().min(2).default("brandforge-local-1"),
  JOB_CONCURRENCY: z.coerce.number().int().min(1).max(8).default(2),
  JOB_POLL_MS: z.coerce.number().int().min(250).max(30_000).default(2_000),
  JOB_LOCK_MINUTES: z.coerce.number().int().min(1).max(60).default(10),
  WEBSITE_FETCH_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1_000)
    .max(120_000)
    .default(20_000),
  WEBSITE_MAX_PAGES: z.coerce.number().int().min(1).max(50).default(12),
  WEBSITE_MAX_RESPONSE_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(5_000_000),
  WEBSITE_MAX_REDIRECTS: z.coerce.number().int().min(0).max(10).default(5),
  /** Firecrawl key for website / business scans and asset discovery. */
  FIRECRAWL_API_KEY: z.string().min(10).optional(),
  /**
   * Separate Firecrawl key for competitor discovery (search + shortlist scrape).
   * Keeps competitor credit usage off the website-scan account.
   * Falls back to FIRECRAWL_API_KEY when unset (local/dev convenience only).
   */
  FIRECRAWL_API_KEY_2: z.string().min(10).optional(),
  /** When true, competitor discovery uses Firecrawl search before AI ranking. */
  FIRECRAWL_COMPETITOR_DISCOVERY_ENABLED: z.enum(["true", "false"]).optional(),
  PEXELS_API_KEY: z.string().min(10).optional(),
  APIFY_TOKEN: z.string().min(10).optional(),
  APIFY_META_ADS_ACTOR_ID: z.string().min(3).optional(),
  /** TikTok connect + publish via Zernio when BrandForge has no TikTok app. */
  ZERNIO_API_KEY: z.string().min(10).optional(),
  BUSINESS_RESEARCH_PROVIDER: z
    .enum(["existing_crawler", "firecrawl"])
    .default("existing_crawler"),
  OPEN_METEO_API_KEY: z.string().min(2).optional(),
  OPEN_METEO_BASE_URL: z.string().url().default("https://api.open-meteo.com"),
  OPEN_METEO_GEOCODING_BASE_URL: z
    .string()
    .url()
    .default("https://geocoding-api.open-meteo.com"),
  THESPORTSDB_API_KEY: z.string().min(1).default("123"),
  THESPORTSDB_BASE_URL: z
    .string()
    .url()
    .default("https://www.thesportsdb.com/api/v1/json"),
  REMOTION_RENDER_CONCURRENCY: z.coerce.number().int().min(1).max(4).default(1),
  REMOTION_OUTPUT_CODEC: z.enum(["h264", "h265"]).default("h264"),
  FEATURE_SOCIAL_PUBLISHING: z.enum(["true", "false"]).default("false"),
  FEATURE_AUTOPILOT: z.enum(["true", "false"]).default("true"),
  FEATURE_REELS: z.enum(["true", "false"]).default("true"),
  FEATURE_VOICEOVER: z.enum(["true", "false"]).default("false"),
  FEATURE_BRAND_KNOWLEDGE_V2: z.enum(["true", "false"]).default("false"),
  FEATURE_WEBSITE_INTELLIGENCE_V1: z.enum(["true", "false"]).default("false"),
  FEATURE_POST_REGISTRATION_ONBOARDING: z
    .enum(["true", "false"])
    .default("false"),
  FEATURE_FIRECRAWL_BUSINESS_SCAN: z.enum(["true", "false"]).default("false"),
  /** Post-payment Firecrawl /monitor for high-value customer pages. */
  FEATURE_FIRECRAWL_WEBSITE_MONITOR: z.enum(["true", "false"]).default("false"),
  /** External web-scale search monitors for market opportunities. */
  FEATURE_FIRECRAWL_EXTERNAL_MONITOR: z
    .enum(["true", "false"])
    .default("false"),
  FEATURE_FAST_DEEP_BUSINESS_SCAN: z.enum(["true", "false"]).default("false"),
  FEATURE_ONBOARDING_VISUAL_SCAN: z.enum(["true", "false"]).default("false"),
  /** Opt-in public Instagram style analysis via Firecrawl Alexandria. */
  FEATURE_ONBOARDING_INSTAGRAM_ANALYSIS: z
    .enum(["true", "false"])
    .default("false"),
  /** Opt-in Instaloader Instagram harvesting, style analysis and template derivation. */
  FEATURE_INSTAGRAM_HARVEST: z.enum(["true", "false"]).default("false"),
  FEATURE_ONBOARDING_SOURCE_CONFIRMATION: z
    .enum(["true", "false"])
    .default("false"),
  FEATURE_FIRECRAWL_ADMIN_BENCHMARK: z.enum(["true", "false"]).default("false"),
  FEATURE_CONTEXT_HUB: z.enum(["true", "false"]).default("false"),
  FEATURE_OPPORTUNITY_ENGINE_V1: z.enum(["true", "false"]).default("false"),
  FEATURE_BUSINESS_INTELLIGENCE_MVP: z.enum(["true", "false"]).default("false"),
  BUSINESS_INTELLIGENCE_ROLLOUT: z
    .enum(["off", "internal", "all"])
    .default("off"),
  ADAPTIVE_CONTENT_INTELLIGENCE: z.enum(["true", "false"]).default("false"),
  BUSINESS_MODEL_CLASSIFICATION: z.enum(["true", "false"]).default("false"),
  ADAPTIVE_VISUAL_SELECTION: z.enum(["true", "false"]).default("false"),
  STRATEGY_PACK_ENGINE: z.enum(["true", "false"]).default("false"),
  ADAPTIVE_OPPORTUNITIES: z.enum(["true", "false"]).default("false"),
  ADAPTIVE_ONBOARDING: z.enum(["true", "false"]).default("false"),
  ADAPTIVE_AUTOPILOT_POLICY: z.enum(["true", "false"]).default("false"),
  ADAPTIVE_OUTCOME_FEEDBACK: z.enum(["true", "false"]).default("false"),
  FEATURE_UNIFIED_CAMPAIGNS_DOMAIN: z.enum(["true", "false"]).default("false"),
  FEATURE_RIVERFLOW_PROVIDER: z.enum(["true", "false"]).default("false"),
  FEATURE_RIVERFLOW_ADMIN_TESTING: z.enum(["true", "false"]).default("false"),
  FEATURE_RIVERFLOW_V25_OPTIONS: z.enum(["true", "false"]).default("false"),
  FEATURE_QUICK_CREATE_MODAL: z.enum(["true", "false"]).default("true"),
  FEATURE_QUICK_CREATE_INLINE_MEDIA: z.enum(["true", "false"]).default("true"),
  FEATURE_QUICK_CREATE_PROPOSAL: z.enum(["true", "false"]).default("true"),
  FEATURE_QUICK_CREATE_RESULTS: z.enum(["true", "false"]).default("true"),
  FEATURE_QUICK_CREATE_FOLLOW_UP: z.enum(["true", "false"]).default("true"),
  FEATURE_CREATIVE_INTELLIGENCE: z.enum(["true", "false"]).default("false"),
  INTERNAL_ADMIN_EMAILS: z.string().default(""),
  ENCRYPTION_KEY: z.string().min(32).optional(),
  // Central AI Media Platform (Image Generation, Image Editing, Video Generation)
  QWEN_CLOUD_API_KEY: z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length ? trimmed : undefined;
  }, z.string().min(10).optional()),
  QWEN_CLOUD_BASE_URL: z
    .string()
    .url()
    .default("https://dashscope-intl.aliyuncs.com/api/v1"),
  // DashScope's real model IDs carry the ".0" suffix; plain "qwen-image-3"
  // is rejected with InvalidParameter "Model not exist."
  QWEN_IMAGE_3_MODEL: z.string().min(2).default("qwen-image-3.0"),
  QWEN_IMAGE_3_PRO_MODEL: z.string().min(2).default("qwen-image-3.0-pro"),
  QWEN_IMAGE_3_PRO_ENABLED: z.enum(["true", "false"]).default("false"),
  OPENROUTER_QWEN_IMAGE_3_MODEL: z.string().min(2).default("qwen/qwen-image-3"),
  OPENROUTER_QWEN_IMAGE_3_PRO_MODEL: z
    .string()
    .min(2)
    .default("qwen/qwen-image-3-pro"),
  OPENROUTER_QWEN_IMAGE_21_TURBO_MODEL: z
    .string()
    .min(2)
    .default("qwen/qwen-image-2.1-turbo"),
  OPENROUTER_RIVERFLOW_V25_FAST_MODEL: z
    .string()
    .min(2)
    .default("sourceful/riverflow-v2.5-fast"),
  OPENROUTER_FLUX_31_MODEL: z
    .string()
    .min(2)
    .default("black-forest-labs/flux-3-1-image"),
  OPENROUTER_RECRAFT_V41_FLASH_MODEL: z
    .string()
    .min(2)
    .default("recraft/recraft-v4.1-flash-v2"),
  OPENROUTER_SEEDREAM_50_FLASH_MODEL: z
    .string()
    .min(2)
    .default("bytedance-seed/seedream-5-0-flash"),
  IDEOGRAM_API_KEY: z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length ? trimmed : undefined;
  }, z.string().min(10).optional()),
  IDEOGRAM_BASE_URL: z.string().url().default("https://api.ideogram.ai"),
  IDEOGRAM_MODEL_ID: z.string().min(2).default("V_4_6_PRECISE_EDIT"),
  IDEOGRAM_COMMERCIAL_LICENSE_APPROVED: z
    .enum(["true", "false"])
    .default("false"),
  GOOGLE_NANO_BANANA_MODEL: z
    .string()
    .min(2)
    .default("gemini-2.5-flash-image-preview"),
  GOOGLE_VEO_API_KEY: z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length ? trimmed : undefined;
  }, z.string().min(10).optional()),
  GOOGLE_VEO_BASE_URL: z
    .string()
    .url()
    .default("https://generativelanguage.googleapis.com/v1beta"),
  GOOGLE_VEO_31_LITE_MODEL: z
    .string()
    .min(2)
    .default("veo-3.1-lite-generate-001"),
  GOOGLE_VEO_31_FAST_MODEL: z
    .string()
    .min(2)
    .default("veo-3.1-fast-generate-001"),
  GOOGLE_VEO_31_STANDARD_MODEL: z
    .string()
    .min(2)
    .default("veo-3.1-generate-001"),
  AI_MEDIA_REQUEST_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(5_000)
    .max(300_000)
    .default(90_000),
  AI_MEDIA_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  MODAL_TRANSPORT: z.enum(["http", "sdk"]).default("http"),
  MODAL_SDK_PYTHON: z.string().default("python3"),
  MODAL_ENABLED: z.enum(["true", "false"]).default("false"),
  MODAL_TOKEN_ID: z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length ? trimmed : undefined;
  }, z.string().min(4).optional()),
  MODAL_TOKEN_SECRET: z.preprocess((value) => {
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    return trimmed.length ? trimmed : undefined;
  }, z.string().min(4).optional()),
  MODAL_ENVIRONMENT: z.string().min(1).default("main"),
  MODAL_PROXY_TOKEN_ID: z.preprocess(v => typeof v === "string" ? v.trim() || undefined : v, z.string().optional()),
  MODAL_PROXY_TOKEN_SECRET: z.preprocess(v => typeof v === "string" ? v.trim() || undefined : v, z.string().optional()),
  MODAL_QWEN_IMAGE_URL: z.preprocess(v => typeof v === "string" ? v.trim() || undefined : v, z.string().url().default("https://varinder--brandforge-qwen-image-qwenimage-generate-http.us-east.modal.run")),
  MODAL_LTX_VIDEO_URL: z.preprocess(v => typeof v === "string" ? v.trim() || undefined : v, z.string().url().optional()),
  MODAL_WAN_I2V_URL: z.preprocess(v => typeof v === "string" ? v.trim() || undefined : v, z.string().url().optional()),
  MODAL_WAN_A14B_URL: z.preprocess(v => typeof v === "string" ? v.trim() || undefined : v, z.string().url().optional()),
  MODAL_WAN_A14B_FP8_URL: z.preprocess(v => typeof v === "string" ? v.trim() || undefined : v, z.string().url().optional()),
  MODAL_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(3600000).default(1200000),
  MODAL_MAX_CONCURRENT_JOBS: z.coerce.number().int().min(1).max(100).default(3),
  MODAL_MAX_USER_JOBS: z.coerce.number().int().min(1).max(10).default(1),
  MODAL_ESTIMATED_GPU_COST_PER_SECOND: z.coerce.number().min(0).default(0.0015),

});

export type ServerEnvironment = z.infer<typeof serverEnvironmentSchema>;

let cachedEnvironment: ServerEnvironment | undefined;

/** Test helper — clears cached env so OPENROUTER_* changes take effect. */
export function resetServerEnvironmentCache() {
  cachedEnvironment = undefined;
}

export function getServerEnvironment(): ServerEnvironment {
  if (cachedEnvironment) return cachedEnvironment;

  // Deployment templates often leave unused provider settings blank.
  const environment = { ...process.env };
  for (const [name, field] of Object.entries(serverEnvironmentSchema.shape)) {
    if (environment[name]?.trim() === "" && field instanceof z.ZodOptional) {
      delete environment[name];
    }
  }
  const parsed = serverEnvironmentSchema.safeParse(environment);
  if (!parsed.success) {
    const missing = parsed.error.issues
      .map((issue) => issue.path.join("."))
      .join(", ");
    throw new Error(
      `BrandForge environment configuration is invalid: ${missing}`,
    );
  }

  const hasVertexText =
    Boolean(parsed.data.GOOGLE_API_KEY?.trim()) &&
    Boolean(parsed.data.GOOGLE_CLOUD_PROJECT?.trim());
  const hasOpenRouterText = Boolean(parsed.data.OPENROUTER_API_KEY?.trim());
  if (
    parsed.data.AI_MOCK_MODE === "false" &&
    !parsed.data.OPENAI_API_KEY &&
    !parsed.data.GEMINI_API_KEY &&
    !hasVertexText &&
    !hasOpenRouterText
  ) {
    throw new Error(
      "Configure a text provider when AI_MOCK_MODE is false: GOOGLE_API_KEY + GOOGLE_CLOUD_PROJECT (Vertex), OPENROUTER_API_KEY, OPENAI_API_KEY, or GEMINI_API_KEY (legacy Studio).",
    );
  }

  if (
    parsed.data.AI_MOCK_MODE === "false" &&
    parsed.data.IMAGE_PROVIDER === "openrouter" &&
    !parsed.data.OPENROUTER_API_KEY
  ) {
    throw new Error(
      "OPENROUTER_API_KEY is required when IMAGE_PROVIDER is openrouter.",
    );
  }

  if (
    parsed.data.AI_MOCK_MODE === "false" &&
    parsed.data.IMAGE_PROVIDER === "comfyui" &&
    !parsed.data.COMFYUI_API_URL
  ) {
    throw new Error(
      "COMFYUI_API_URL is required when IMAGE_PROVIDER is comfyui.",
    );
  }

  if (
    parsed.data.FEATURE_RIVERFLOW_PROVIDER === "true" &&
    !parsed.data.OPENROUTER_API_KEY
  ) {
    throw new Error(
      "OPENROUTER_API_KEY is required when FEATURE_RIVERFLOW_PROVIDER is true.",
    );
  }

  if (
    parsed.data.FEATURE_RIVERFLOW_ADMIN_TESTING === "true" &&
    parsed.data.FEATURE_RIVERFLOW_PROVIDER !== "true"
  ) {
    throw new Error(
      "FEATURE_RIVERFLOW_ADMIN_TESTING requires FEATURE_RIVERFLOW_PROVIDER.",
    );
  }

  if (
    parsed.data.FEATURE_RIVERFLOW_V25_OPTIONS === "true" &&
    parsed.data.FEATURE_RIVERFLOW_PROVIDER !== "true"
  ) {
    throw new Error(
      "FEATURE_RIVERFLOW_V25_OPTIONS requires FEATURE_RIVERFLOW_PROVIDER.",
    );
  }

  if (
    parsed.data.FEATURE_CONTEXT_HUB === "true" &&
    process.env.NODE_ENV === "production" &&
    (!parsed.data.OPEN_METEO_API_KEY ||
      parsed.data.THESPORTSDB_API_KEY === "123")
  ) {
    throw new Error(
      "Production Context Hub requires commercial Open-Meteo and TheSportsDB credentials.",
    );
  }

  cachedEnvironment = parsed.data;
  return parsed.data;
}

export function getPublicEnvironment() {
  const parsed = z
    .object({
      NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
      NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
    })
    .safeParse({
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    });

  if (!parsed.success)
    throw new Error("Supabase public environment variables are missing.");
  return parsed.data;
}
