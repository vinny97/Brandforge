import { withGpuUser } from "@/lib/gpu/context";
import "server-only";
import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getServerEnvironment } from "@/lib/config/env";
import { BrandNotReadyError } from "@/lib/domain/errors";
import { generatedCreativeBriefSchema } from "@/lib/domain/schemas";
import type { GeneratedCreativeBrief, OutputFormat } from "@/lib/domain/types";
import { outputDimensions } from "@/lib/domain/types";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createCreativeProviders } from "@/lib/ai/providers";
import { TemplateStaticCreativeRenderer } from "@/lib/rendering/renderer";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { SupabaseCreativeRepository } from "@/lib/repositories/supabase";
import { assertWithinGenerationLimit } from "@/lib/domain/policies";
import { ensureSocialPostForVersion } from "@/lib/content/post-service";
import { ensureCampaignSocialPostForVersion } from "@/lib/campaigns/post-service";
import { BrandService } from "@/lib/brand-knowledge/brand-service";
import { loadInstagramDerivedTemplate } from "@/lib/instagram/derived-templates";
import { loadInstagramStyleInstruction } from "@/lib/instagram/style-context";
import {
  isCreativeSourceAuditEnabled,
  isCreativeSourceResolverProductionEnabled,
  isCreativeHistoryEnabled,
  isBrandKnowledgeV2Enabled,
  isBusinessModelClassificationEnabled,
  isAdaptiveContentIntelligenceEnabled,
  isAdaptiveOutcomeFeedbackEnabled,
  isStrategyPackEngineEnabled,
  isTemplateImagePipelineV1Enabled,
  isLayeredHtmlRendererEnabled,
  isInstagramHarvestEnabled,
} from "@/lib/config/features";
import { BusinessClassificationService } from "@/lib/content-intelligence/classification-service";
import {
  BrandEvidenceService,
  evidenceSummaryForStrategy,
} from "@/lib/content-intelligence/brand-evidence";
import { resolveBusinessStrategyPack } from "@/lib/content-intelligence/strategy-packs";
import {
  generateCreativeStrategy,
  persistCreativeStrategy,
  summariseAvailableAssets,
  evidenceRequirementForStrategy,
  isTypographyStrategicallySuitable,
  creativeVarietyAssignmentFromInstructions,
  varietyDisallowsAiBackground,
  formatFallbacks,
  type AvailableAssetSummary,
  type CreativeFormat,
  type CreativeStrategy,
} from "@/lib/creatives/strategy";
import { persistCreativeHistory } from "@/lib/creatives/history";
import { renderStructuredVisual } from "@/lib/creatives/structured";
import { renderOrganicPhoto } from "@/lib/creatives/organic-photo-renderer";
import {
  generateProductionImage,
  validateProductionImageProviderConfig,
} from "@/lib/ai-image/providers/production-router";
import { resolveProductionImageProviderChain } from "@/lib/ai-image/providers/production-adapters";
import { CentralAiMediaRouter } from "@/lib/ai-media/router";
import { GPU_MODELS, isGpuModel } from "@/lib/gpu/registry";
import {
  IMAGE_GENERATION_MODEL_KEYS,
  type ImageAspectRatio,
  type ImageGenerationModelKey,
} from "@/lib/ai-media/types";
import {
  persistCreativeSourceResolution,
  resolveCreativeSources,
  type CreativeSourceCandidate,
  type CreativeSourceResolution,
  type CreativeSourceType,
} from "@/lib/creatives/sources";
import {
  matchesPreferredAspectRatio,
  policyReasonForAsset,
  relevanceScoreForAsset,
  selectAssetsForRequest,
  type AssetPolicyRecord,
} from "@/lib/assets/asset-policy";
import { productionTemplateDefinitions } from "@/lib/templates/production-template-definitions";
import {
  qualifiedDefinitions,
  qualifyTemplateDefinitions,
} from "@/lib/templates/qualification";
import {
  selectOnboardingAiVisualFallback,
  selectOnboardingTypographyFallback,
  selectTemplate,
} from "@/lib/templates/selection";
import {
  supportsFormat,
  type CreativeTemplateDefinition,
} from "@/lib/templates/contract";
import { fitCopyToTemplate } from "@/lib/templates/copy-contract";
import { SharpSvgTemplateRendererV2 } from "@/lib/templates/sharp-svg-renderer-v2";
import {
  persistTemplateRenderQaResult,
  runTemplateRenderQa,
  TemplateRenderQaError,
} from "@/lib/templates/render-qa";
import { isInternalTestWorkspace } from "@/lib/internal-testing/billing";
import { getWorkspaceCreativeRendererOverride } from "@/lib/internal-testing/renderer-override";
import { ImejisApiRenderer } from "@/lib/templates/imejis-renderer";
import {
  READY_TO_USE_STORED_TEMPLATES,
  renderStoredLayeredTemplate,
} from "@/lib/templates/stored-layered-templates";
import type { EditableCreativeDocumentV1 } from "@/lib/creative-editor/contracts";
import { AssetSelectionService } from "@/lib/assets/asset-selection-service";
import { produceInitialTikTokSlideshow } from "@/lib/creatives/tiktok-slideshow/production";
import { createCreativeProvenance } from "@/lib/creatives/provenance";
import { resolveOnboardingRenderPath } from "@/lib/onboarding/render-coverage";
import { renderLayeredHtmlProductionCreative } from "@/lib/creatives/html-renderer/production-adapter";
import { creativeImageAnalysisSchema } from "@/lib/creatives/html-renderer/analysis-schema";
import {
  HTML_SOCIAL_TEMPLATE_IDS,
  type CreativeProtectedRegion,
  type HtmlSocialTemplateId,
} from "@/lib/creatives/html-renderer/types";
import { prepareOnboardingVisualSources } from "@/lib/onboarding/source-priority";
import {
  generateCleanOnboardingBackground,
  generateCompleteOnboardingAiPost,
} from "@/lib/onboarding/complete-ai-post";
import {
  createOnboardingEditorDocument,
  onboardingEditorDocumentRow,
} from "@/lib/creative-editor/onboarding-handoff";

type GenerateMode =
  | "INITIAL"
  | "EDIT"
  | "REGENERATE_COPY"
  | "REGENERATE_VISUAL"
  | "REGENERATE_ALL"
  | "RESTORE";

async function enforceGenerationLimit(workspaceId: string, eventType: string) {
  if (await isInternalTestWorkspace(workspaceId)) return;
  const env = getServerEnvironment();
  const limit =
    eventType === "FULL_GENERATION"
      ? env.DAILY_FULL_GENERATION_LIMIT
      : eventType === "COPY_REGENERATION"
        ? env.DAILY_COPY_REGENERATION_LIMIT
        : env.DAILY_VISUAL_REGENERATION_LIMIT;
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const { count, error } = await createSupabaseAdminClient()
    .from("usage_events")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId)
    .eq("event_type", eventType)
    .gte("created_at", start.toISOString());
  if (error) throw error;
  assertWithinGenerationLimit(count ?? 0, limit);
}

async function fetchAsset(path: string) {
  const bucket = getServerEnvironment().SUPABASE_ASSET_BUCKET;
  const { data, error } = await createSupabaseAdminClient()
    .storage.from(bucket)
    .download(path);
  if (error) throw error;
  return Buffer.from(await data.arrayBuffer());
}

function templateCategoryForObjective(objective: string) {
  const value = objective.toLowerCase();
  if (/(offer|sale|discount|book)/.test(value)) return "OFFER" as const;
  if (/(educate|learn|tip)/.test(value)) return "EDUCATIONAL_TIP" as const;
  if (/(announce|launch)/.test(value)) return "ANNOUNCEMENT" as const;
  return "PRODUCT_SHOWCASE" as const;
}

function boundedCopy(value: string, maximum: number) {
  if (value.length <= maximum) return value;
  const boundary = value.lastIndexOf(" ", maximum - 1);
  return `${value.slice(0, boundary > 0 ? boundary : maximum - 1).trimEnd()}…`;
}

function aiBackgroundFallbackStrategy(strategy: CreativeStrategy) {
  return {
    ...strategy,
    creativeFormat: "ai_supporting_visual" as const,
    formatReasoning: `${strategy.formatReasoning} No relevant approved image is available, so a non-factual AI background was selected instead of a typography-only post.`,
    aiGeneration: {
      allowed: true,
      role: "conceptual_metaphor" as const,
      restrictions: [
        "Create an abstract supporting background only.",
        "Do not generate logos, product interfaces, dashboards, screenshots, devices, charts, metrics, testimonials, reviews, customers, employees, or text.",
        "Do not use the image as evidence for the post's claims.",
      ],
    },
    layoutRequirements: {
      ...strategy.layoutRequirements,
      assetCountMin: 1,
      assetCountMax: 1,
      requiresAnnotations: false,
    },
  } satisfies CreativeStrategy;
}

function aiSupportingBackgroundPrompt(input: {
  objective: string;
  brandName: string;
  visualStyle: string | null;
  primaryColour: string;
  accentColour: string;
}) {
  return [
    `Create a premium, abstract editorial background for a ${input.brandName} social post about ${input.objective}.`,
    "Use layered translucent forms, subtle network-like connections and directional light to suggest discovery, momentum and collaboration.",
    `Use a restrained palette inspired by ${input.primaryColour} and ${input.accentColour}.`,
    input.visualStyle ? `Brand mood: ${input.visualStyle}.` : "",
    "This is an illustrative background only. Do not depict people, products, devices, interfaces, dashboards, charts, logos, words, letters, numbers, calls to action or watermarks.",
  ]
    .filter(Boolean)
    .join(" ");
}

const nonFactualBackgroundRestrictions = [
  "Create an abstract supporting background only.",
  "Do not generate logos, product interfaces, dashboards, screenshots, devices, charts, metrics, testimonials, reviews, customers, employees, or text.",
  "Do not use the image as evidence for the post's claims.",
];

async function generateAndStoreSupportingBackground(input: {
  workspaceId: string;
  brandId: string;
  projectId: string;
  strategyId?: string;
  idempotencyKey: string;
  objective: string;
  outputFormat: OutputFormat;
  brand: {
    name: string;
    visual_style: string | null;
    primary_colour: string;
    accent_colour: string;
  };
  settings: ProductionCreativeSettings;
  restrictions?: string[];
  imagePrompt?: string | null;
  requestedImageModel?: string;
}) {
  const dimensions = outputDimensions[input.outputFormat];
  const prompt =
    input.imagePrompt?.trim() ||
    aiSupportingBackgroundPrompt({
      objective: input.objective,
      brandName: input.brand.name,
      visualStyle: input.brand.visual_style,
      primaryColour: input.brand.primary_colour,
      accentColour: input.brand.accent_colour,
    });
  const restrictions = input.restrictions ?? nonFactualBackgroundRestrictions;

  let generated:
    | {
        imageBuffer: Buffer;
        mimeType: string;
        width: number;
        height: number;
        provider: string;
        providerModel: string;
        latencyMs: number;
        metadata: Record<string, unknown>;
      }
    | undefined;

  if (input.requestedImageModel?.startsWith("ai-media:")) {
    const [, rawModelKey, rawProvider] = input.requestedImageModel.split(":");
    const modelKey = rawModelKey as ImageGenerationModelKey;
    if (!IMAGE_GENERATION_MODEL_KEYS.includes(modelKey)) {
      throw new Error(`Unsupported image model override: ${rawModelKey}`);
    }
    const preferredProvider =
      rawProvider === "qwen-cloud" ||
      rawProvider === "openrouter" ||
      rawProvider === "modal"
        ? rawProvider
        : undefined;
    const aspectRatio: ImageAspectRatio =
      input.outputFormat === "INSTAGRAM_STORY"
        ? "9:16"
        : input.outputFormat === "INSTAGRAM_PORTRAIT"
          ? "4:5"
          : dimensions.width > dimensions.height
            ? "16:9"
            : "1:1";
    const overridePrompt = `${prompt} ${restrictions.join(" ")}`.trim();
    // GPU deployments enforce a hard prompt cap; truncate instead of failing
    // the whole generation over a long brief.
    const gpuPromptLimit = isGpuModel(modelKey)
      ? GPU_MODELS[modelKey].promptLimit
      : undefined;
    const startedAt = Date.now();
    try {
      const aiMediaResult = await new CentralAiMediaRouter().generateImage({
        gpuContext: { workspaceId: input.workspaceId, brandId: input.brandId },
        modelKey,
        preferredProvider,
        prompt: gpuPromptLimit
          ? overridePrompt.slice(0, gpuPromptLimit)
          : overridePrompt,
        aspectRatio,
        quality: "standard",
        idempotencyKey: input.idempotencyKey,
      });
      generated = {
        imageBuffer: aiMediaResult.imageBuffer,
        mimeType: aiMediaResult.mimeType,
        width: aiMediaResult.width || dimensions.width,
        height: aiMediaResult.height || dimensions.height,
        provider: aiMediaResult.provider,
        providerModel: aiMediaResult.providerModelId,
        latencyMs: Date.now() - startedAt,
        metadata: {
          adminModelOverride: input.requestedImageModel,
          actualCostUsd: aiMediaResult.actualCostUsd,
        },
      };
    } catch (error) {
      // Batch resilience: a failed override provider (e.g. a GPU outage) must
      // never block the content pack. Fall through to the configured API
      // chain and record the fallback in the asset metadata.
      console.error("AI Media override failed; using the production image chain", {
        workspaceId: input.workspaceId,
        projectId: input.projectId,
        modelKey,
        error: error instanceof Error ? error.message : String(error),
      });
      generated = undefined;
    }
  }
  if (!generated) {
    const overrideModel = input.requestedImageModel;
    const isRiverflowOverride = overrideModel?.startsWith("openrouter:");
    const riverflowModelOverride = isRiverflowOverride
      ? overrideModel!.slice("openrouter:".length)
      : undefined;
    const environment: NodeJS.ProcessEnv = riverflowModelOverride
      ? { ...process.env, RIVERFLOW_STANDARD_MODEL: riverflowModelOverride }
      : process.env;
    const primaryOverride = isRiverflowOverride
      ? ("riverflow" as const)
      : overrideModel === "openai" || overrideModel === "gemini"
        ? overrideModel
        : undefined;
    // Base chain: Riverflow → OpenAI, with Gemini last when GEMINI_API_KEY is set.
    const [primaryProvider, ...fallbackProviders] =
      resolveProductionImageProviderChain({
        primary: primaryOverride ?? input.settings.ai_image_primary_provider,
        fallback: primaryOverride
          ? null
          : input.settings.ai_image_fallback_provider,
        environment,
      });
    if (!primaryProvider)
      throw new Error("No production image provider is configured.");
    validateProductionImageProviderConfig({
      primary: primaryProvider.name,
      providers: [primaryProvider, ...fallbackProviders].map(
        (item) => item.name,
      ),
      riverflowModel: environment.RIVERFLOW_STANDARD_MODEL,
      openRouterApiKey: environment.OPENROUTER_API_KEY,
      openAiApiKey: environment.OPENAI_API_KEY,
      geminiApiKey: environment.GOOGLE_API_KEY || environment.GEMINI_API_KEY,
      comfyUiApiUrl: environment.COMFYUI_API_URL,
    });
    generated = await generateProductionImage({
      request: {
        workspaceId: input.workspaceId,
        brandId: input.brandId,
        prompt,
        restrictions,
        width: dimensions.width,
        height: dimensions.height,
        aspectRatio: `${dimensions.width}:${dimensions.height}`,
        purpose: "conceptual_metaphor",
        idempotencyKey: input.idempotencyKey,
      },
      primary: primaryProvider,
      fallbacks: fallbackProviders,
    });
  }
  const assetId = randomUUID();
  const storage = new SupabaseAssetStorage();
  const stored = await storage.upload({
    workspaceId: input.workspaceId,
    projectId: input.projectId,
    assetId,
    kind: "generated",
    bytes: generated.imageBuffer,
    mimeType: generated.mimeType,
    fileName: ".png",
  });
  const { error } = await createSupabaseAdminClient()
    .from("assets")
    .insert({
      id: assetId,
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      type: "GENERATED_IMAGE",
      source: "AI_GENERATED",
      storage_bucket: stored.bucket,
      storage_path: stored.path,
      mime_type: generated.mimeType,
      width: generated.width,
      height: generated.height,
      file_size_bytes: generated.imageBuffer.byteLength,
      metadata: {
        provider: generated.provider,
        model: generated.providerModel,
        ...(input.strategyId ? { strategyId: input.strategyId } : {}),
        latencyMs: generated.latencyMs,
        promptVersion: "supporting-background-v1",
        promptHash: createHash("sha256").update(prompt).digest("hex"),
        restrictionsHash: createHash("sha256")
          .update(restrictions.join("\n"))
          .digest("hex"),
        ...generated.metadata,
      },
    });
  if (error) throw error;
  return { assetId, generated };
}

async function loadStructuredBackgroundAsset(input: {
  workspaceId: string;
  brandId: string;
  requestedSourceAssetId?: string;
  requestedFormat: OutputFormat;
  relevanceTags: string[];
  requestedPostType: ReturnType<typeof templateCategoryForObjective>;
}) {
  const selection = await new AssetSelectionService().select({
    workspaceId: input.workspaceId,
    brandId: input.brandId,
    requestedFormat: input.requestedFormat,
    requiredImageCount: 1,
    preferredAspectRatios: ["4:5", "1:1", "9:16"],
    allowFlexibleAspectRatio: true,
    relevanceTags: input.relevanceTags,
    requestedPostType: input.requestedPostType,
    requireRelevantAsset: true,
  });
  const selected = input.requestedSourceAssetId
    ? selection.assets.find(
        (asset) => asset.id === input.requestedSourceAssetId,
      )
    : selection.assets[0];
  if (input.requestedSourceAssetId && !selected)
    throw new Error(
      "The selected image does not satisfy this post's approval, relevance, or evidence rules.",
    );
  if (!selected) return null;
  const { data, error } = await createSupabaseAdminClient()
    .from("assets")
    .select("storage_path")
    .eq("id", selected.id)
    .eq("workspace_id", input.workspaceId)
    .eq("brand_id", input.brandId)
    .maybeSingle();
  if (error) throw error;
  if (!data?.storage_path) return null;
  return { assetId: selected.id, bytes: await fetchAsset(data.storage_path) };
}

function copyInstructionsForStrategy(strategy: CreativeStrategy) {
  return [
    `Content goal: ${strategy.contentGoal}.`,
    `Creative format: ${strategy.creativeFormat}.`,
    `Content pillar: ${strategy.contentPillar}.`,
    `Visual concept: ${strategy.visualConcept}.`,
    `Format reasoning: ${strategy.formatReasoning}.`,
    ...strategy.requiredEvidence.map(
      (evidence) => `Required evidence: ${evidence.description}.`,
    ),
    ...strategy.aiGeneration.restrictions,
    "Do not invent facts, testimonials, metrics, UI states, or product claims.",
  ].join(" ");
}

function creativeRelevanceTags(
  project: {
    title: string;
    objective: string;
    offer: string | null;
    audience_override: string | null;
    additional_instructions: string | null;
  },
  brief: GeneratedCreativeBrief,
) {
  return [
    project.title,
    project.objective,
    project.offer,
    project.audience_override,
    project.additional_instructions,
    brief.imageSubject,
    brief.visualConcept,
  ].filter((value): value is string => Boolean(value?.trim()));
}

function templateIdFromRecipe(metadata: unknown) {
  if (!metadata || typeof metadata !== "object") return null;
  const recipe = (metadata as { renderRecipe?: unknown }).renderRecipe;
  if (!recipe || typeof recipe !== "object") return null;
  const template = (recipe as { template?: unknown }).template;
  if (!template || typeof template !== "object") return null;
  const id = (template as { id?: unknown }).id;
  return typeof id === "string" ? id : null;
}

function previousTemplateIdFromGenerationMetadata(
  metadata: unknown,
): HtmlSocialTemplateId[] {
  const id = templateIdFromRecipe(metadata);
  return id && HTML_SOCIAL_TEMPLATE_IDS.includes(id as HtmlSocialTemplateId)
    ? [id as HtmlSocialTemplateId]
    : [];
}

function visualAnalysisFromAssetMetadata(
  metadata: Record<string, unknown> | null | undefined,
) {
  const parsed = creativeImageAnalysisSchema.safeParse(
    metadata?.visualAnalysis ?? metadata?.visual_analysis,
  );
  return parsed.success ? parsed.data : undefined;
}

function supportsTemplateAssetCount(
  template: CreativeTemplateDefinition,
  assetCount: number,
) {
  if (assetCount === 0) return template.requirements.supportsNoImage;
  return (
    assetCount >= template.requirements.minImages &&
    assetCount <= template.requirements.maxImages
  );
}

function assetsForCreativeStrategy(
  assets: AssetPolicyRecord[],
  strategy?: CreativeStrategy,
) {
  if (!strategy) return assets;
  if (strategy.creativeFormat === "product_screenshot")
    return assets.filter(
      (asset) =>
        asset.type === "SCREENSHOT" ||
        String(asset.metadata?.assetType ?? "").toLowerCase() ===
          "app_screenshot",
    );
  if (strategy.creativeFormat === "website_capture")
    return assets.filter(
      (asset) =>
        asset.source === "WEBSITE_IMPORT" || asset.type === "WEBSITE_CAPTURE",
    );
  if (strategy.creativeFormat === "asset_led")
    return assets.filter(
      (asset) =>
        asset.type !== "SCREENSHOT" && asset.type !== "WEBSITE_CAPTURE",
    );
  return assets;
}

type GenerationAssetRecord = AssetPolicyRecord & {
  storage_path: string | null;
};

function protectedRegionsFromAsset(
  asset: GenerationAssetRecord,
): CreativeProtectedRegion[] {
  const raw =
    asset.metadata?.protectedRegions ?? asset.metadata?.protected_regions;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const candidate = item as Record<string, unknown>;
    const kind = candidate.kind;
    const values = [
      candidate.x,
      candidate.y,
      candidate.width,
      candidate.height,
    ];
    if (
      !["face", "person", "product", "logo", "interface", "subject"].includes(
        String(kind),
      ) ||
      !values.every(
        (value) => typeof value === "number" && value >= 0 && value <= 1,
      ) ||
      Number(candidate.x) + Number(candidate.width) > 1 ||
      Number(candidate.y) + Number(candidate.height) > 1
    )
      return [];
    return [
      {
        x: Number(candidate.x),
        y: Number(candidate.y),
        width: Number(candidate.width),
        height: Number(candidate.height),
        kind: kind as CreativeProtectedRegion["kind"],
      },
    ];
  });
}

function creativeSourceTypeForAsset(
  asset: AssetPolicyRecord,
): CreativeSourceType {
  if (asset.source === "STOCK") return "licensed_stock";
  if (
    asset.type === "SCREENSHOT" ||
    String(asset.metadata?.assetType ?? "").toLowerCase() === "app_screenshot"
  )
    return "uploaded_screenshot";
  if (
    asset.type === "WEBSITE_CAPTURE" ||
    String(asset.metadata?.assetType ?? "").toLowerCase() === "website_capture"
  )
    return "approved_website_capture";
  return "brand_asset";
}

function assetLooksLikeTestimonial(asset: AssetPolicyRecord) {
  const blob = [
    ...(asset.subject_tags ?? []),
    asset.type,
    String(asset.metadata?.assetType ?? ""),
    String(asset.metadata?.description ?? ""),
  ]
    .join(" ")
    .toLowerCase();
  return /testimonial|review|quote|customer.?story|case.?study/.test(blob);
}

function assetLooksLikeScreenshot(asset: AssetPolicyRecord) {
  const blob = [
    ...(asset.subject_tags ?? []),
    asset.type,
    String(asset.metadata?.assetType ?? ""),
  ]
    .join(" ")
    .toLowerCase();
  return (
    asset.type === "SCREENSHOT" ||
    /screenshot|interface|dashboard|app/.test(blob)
  );
}

function buildProductionSourceCandidates(input: {
  strategy: CreativeStrategy;
  assets: GenerationAssetRecord[];
  relevanceTags: string[];
  requestedPostType: string;
  recentAssetIds: string[];
  preferredAssetId?: string;
  /** Hard-exclude assets already used by sibling free-preview posts. */
  excludedAssetIds?: string[];
}): CreativeSourceCandidate[] {
  const recent = new Set(input.recentAssetIds);
  const excluded = new Set(input.excludedAssetIds ?? []);
  const assetCandidates = input.assets.map((asset) => {
    const preferred = asset.id === input.preferredAssetId;
    const hardExcluded = excluded.has(asset.id) && !preferred;
    const policyRejectionReason = hardExcluded
      ? ("ASSET_RECENTLY_USED_IN_PREVIEW_TRIO" as const)
      : policyReasonForAsset(asset, {
          minimumWidth: 600,
          minimumHeight: 600,
          preferredAspectRatios: ["1:1", "4:5", "9:16"],
          allowFlexibleAspectRatio: true,
          allowedSourceTypes: [
            "CUSTOMER_UPLOAD",
            "WEBSITE",
            "BRAND_LIBRARY",
            "PRODUCT",
            "SCREENSHOT",
            "STOCK",
          ],
        });
    const relevanceMatches = relevanceScoreForAsset(asset, {
      relevanceTags: input.relevanceTags,
      requestedPostType: input.requestedPostType,
    });
    const shortEdge = Math.min(asset.width ?? 0, asset.height ?? 0);
    // Quote proof must score evidence only when the asset is a real testimonial.
    const evidenceFit =
      input.strategy.creativeFormat === "quote_proof"
        ? assetLooksLikeTestimonial(asset)
          ? 1
          : 0.1
        : input.strategy.creativeFormat === "product_screenshot"
          ? assetLooksLikeScreenshot(asset)
            ? 1
            : 0.25
          : 1;
    return {
      type: creativeSourceTypeForAsset(asset),
      id: asset.id,
      relevance: preferred ? 1 : Math.min(1, 0.45 + relevanceMatches * 0.18),
      quality: Math.min(1, Math.max(0, shortEdge / 1_200)),
      formatFit: 1,
      aspectRatioFit: matchesPreferredAspectRatio(asset, ["1:1", "4:5", "9:16"])
        ? 1
        : 0.35,
      evidenceFit,
      // Hard-penalise recent reuse so free-preview trios do not crop the same photo thrice.
      freshness: preferred ? 1 : recent.has(asset.id) ? 0.15 : 1,
      brandFit: asset.is_preferred || preferred ? 1 : 0.82,
      policyRejectionReason: policyRejectionReason ?? undefined,
      metadata: {
        source: asset.source,
        assetType: asset.type,
        preferredByUserOrEdit: preferred,
        hardExcluded,
      },
    } satisfies CreativeSourceCandidate;
  });
  const virtualCandidates: CreativeSourceCandidate[] = [
    {
      type: "structured_visual",
      relevance: 1,
      quality: 1,
      formatFit: 1,
      aspectRatioFit: 1,
      evidenceFit: input.strategy.requiredEvidence.some(
        (item) => item.sourceRequired,
      )
        ? 0.4
        : 1,
      freshness: 1,
      brandFit: 1,
      metadata: { generatedBy: "structured-visual-v1" },
    },
    {
      type: "ai_supporting_visual",
      relevance: 1,
      quality: 0.9,
      formatFit: 1,
      aspectRatioFit: 1,
      evidenceFit: input.strategy.requiredEvidence.some(
        (item) => item.sourceRequired,
      )
        ? 0
        : 1,
      freshness: 1,
      brandFit: 0.85,
      metadata: { generatedBy: "production-image-provider-router" },
    },
    {
      type: "typography",
      relevance: 1,
      quality: 1,
      formatFit: 1,
      aspectRatioFit: 1,
      evidenceFit: 1,
      freshness: 1,
      brandFit: 1,
      metadata: { intentional: input.strategy.creativeFormat === "typography" },
    },
    {
      type: "none",
      relevance: 1,
      quality: 1,
      formatFit: 1,
      aspectRatioFit: 1,
      evidenceFit: 1,
      freshness: 1,
      brandFit: 1,
    },
  ];
  return [...assetCandidates, ...virtualCandidates];
}

function sourceResolutionRenderMetadata(resolution?: CreativeSourceResolution) {
  if (!resolution) return undefined;
  return {
    selectedFormat: resolution.selectedFormat,
    originalRequestedFormat: resolution.originalRequestedFormat,
    fallbackApplied: resolution.fallbackApplied,
    fallbackReason: resolution.fallbackReason,
    selectedSource: resolution.selectedSources[0] ?? null,
    candidateCount: resolution.candidates.length,
    rejectedCandidateCount: resolution.rejectedCandidates.length,
    requiresApproval: resolution.requiresApproval,
  };
}

type ProductionCreativeSettings = {
  creative_strategy_enabled: boolean;
  ai_visual_mode:
    | "disabled"
    | "supporting_visuals_only"
    | "allowed_with_review"
    | "autopilot_allowed";
  ai_image_primary_provider: string | null;
  ai_image_fallback_provider: string | null;
  legacy_creative_pipeline_enabled: boolean;
};

const PRODUCTION_CREATIVE_FORMATS = new Set<CreativeFormat>([
  "asset_led",
  "product_screenshot",
  "website_capture",
  "comparison",
  "checklist",
  "process",
  "quote_proof",
  "ai_supporting_visual",
  "typography",
]);

function hasRequiredStrategySource(
  format: CreativeFormat,
  assets: AvailableAssetSummary,
) {
  if (format === "asset_led" || format === "carousel_story")
    return assets.totalApprovedAssets > 0;
  const searchable = assets.strongCandidates
    .map((asset) => `${asset.type} ${asset.description}`.toLowerCase())
    .join(" ");
  if (format === "product_screenshot")
    return /screenshot|interface|dashboard|app/.test(searchable);
  if (format === "website_capture")
    return /website|capture|webpage/.test(searchable);
  if (format === "before_after")
    return /before.?after|transformation|result/.test(searchable);
  // Never select quote_proof without a real testimonial/review source.
  if (format === "quote_proof")
    return /testimonial|review|quote|customer.?story|case.?study/.test(
      searchable,
    );
  return true;
}

/** Soft evidence-free fallback when preferred real asset/proof is missing. */
function evidenceFreeFallbackStrategy(
  strategy: CreativeStrategy,
  reason: string,
): CreativeStrategy {
  const preferred =
    strategy.fallbackFormats.find((format) =>
      ["process", "checklist", "comparison", "typography"].includes(format),
    ) ?? "typography";
  return {
    ...strategy,
    creativeFormat: preferred,
    formatReasoning: `${strategy.formatReasoning} ${reason}`,
    aiGeneration: {
      allowed: false,
      role: "none",
      restrictions: [
        ...strategy.aiGeneration.restrictions,
        "Do not invent testimonials, star ratings, customer counts, awards, revenue claims, percentages, trusted-by logos, product UIs, or people.",
      ],
    },
    layoutRequirements: {
      ...strategy.layoutRequirements,
      assetCountMin: 0,
      assetCountMax: preferred === "typography" ? 0 : 1,
      requiresAnnotations: false,
      preferredSlideCount: null,
    },
    // Keep typography reachable if process also cannot render.
    fallbackFormats: ["typography", "process", "checklist"],
  } satisfies CreativeStrategy;
}

function resolveProductionStrategy(
  strategy: CreativeStrategy,
  assets: AvailableAssetSummary,
) {
  if (
    PRODUCTION_CREATIVE_FORMATS.has(strategy.creativeFormat) &&
    hasRequiredStrategySource(strategy.creativeFormat, assets)
  )
    return strategy;
  const creativeFormat: CreativeFormat =
    strategy.fallbackFormats.find(
      (format) =>
        format !== "text_only" &&
        PRODUCTION_CREATIVE_FORMATS.has(format) &&
        hasRequiredStrategySource(format, assets) &&
        (format !== "ai_supporting_visual" || strategy.aiGeneration.allowed),
    ) ??
    // Preferred real asset/proof missing → never fail the whole preview.
    (["process", "checklist", "typography"] as CreativeFormat[]).find(
      (format) => hasRequiredStrategySource(format, assets),
    ) ??
    "typography";
  const requiresAsset = [
    "asset_led",
    "product_screenshot",
    "website_capture",
    "before_after",
  ].includes(creativeFormat);
  return {
    ...strategy,
    creativeFormat,
    formatReasoning: `${strategy.formatReasoning} Production fallback selected because the preferred format is not yet renderable.`,
    aiGeneration:
      creativeFormat === "ai_supporting_visual"
        ? strategy.aiGeneration
        : {
            allowed: false,
            role: "none" as const,
            restrictions: strategy.aiGeneration.restrictions,
          },
    layoutRequirements: {
      ...strategy.layoutRequirements,
      assetCountMin: requiresAsset ? 1 : 0,
      assetCountMax: requiresAsset ? 1 : 0,
      requiresAnnotations: false,
      preferredSlideCount: null,
    },
    fallbackFormats:
      creativeFormat === "typography"
        ? (["process", "checklist"] as CreativeFormat[])
        : ([
            ...new Set<CreativeFormat>([
              ...strategy.fallbackFormats,
              "typography",
              "process",
            ]),
          ] as CreativeFormat[]),
  } satisfies CreativeStrategy;
}

async function generateAndPersistCreativeStrategy(input: {
  project: {
    id: string;
    workspace_id: string;
    brand_id: string;
    campaign_id: string | null;
    objective: string;
    offer: string | null;
    audience_override: string | null;
    additional_instructions: string | null;
    output_format:
      | "INSTAGRAM_SQUARE"
      | "INSTAGRAM_PORTRAIT"
      | "INSTAGRAM_STORY"
      | "FACEBOOK_LANDSCAPE";
  };
  brand: {
    name: string;
    industry: string | null;
    short_description: string | null;
    visual_style: string | null;
  };
  settings: ProductionCreativeSettings;
  instagramStyleInstruction?: string;
}) {
  const admin = createSupabaseAdminClient();
  const [
    { data: assets, error: assetsError },
    { data: recent, error: recentError },
  ] = await Promise.all([
    admin
      .from("assets")
      .select(
        "id,type,width,height,subject_tags,approval_status,eligibility_status,do_not_use,metadata",
      )
      .eq("workspace_id", input.project.workspace_id)
      .eq("brand_id", input.project.brand_id),
    admin
      .from("creative_strategies")
      .select("creative_format")
      .eq("workspace_id", input.project.workspace_id)
      .eq("brand_id", input.project.brand_id)
      .order("created_at", { ascending: false })
      .limit(12),
  ]);
  if (assetsError) throw assetsError;
  if (recentError) throw recentError;
  const adaptiveEvidence = isAdaptiveContentIntelligenceEnabled()
    ? await new BrandEvidenceService(admin).get({
        workspaceId: input.project.workspace_id,
        brandId: input.project.brand_id,
        includeOutcomeFeedback: isAdaptiveOutcomeFeedbackEnabled(),
      })
    : null;
  const classification = isBusinessModelClassificationEnabled()
    ? (adaptiveEvidence?.classification ??
      (await new BusinessClassificationService(admin).get(
        input.project.brand_id,
      )))
    : null;
  const strategyPack = isStrategyPackEngineEnabled()
    ? resolveBusinessStrategyPack(classification?.businessModel)
    : null;
  const availableAssets = summariseAvailableAssets(assets ?? []);
  const generatedStrategy = await generateCreativeStrategy({
    workspaceId: input.project.workspace_id,
    brandId: input.project.brand_id,
    projectId: input.project.id,
    campaignId: input.project.campaign_id,
    platform: "INSTAGRAM",
    outputFormat: input.project.output_format,
    objective: input.project.objective,
    audience:
      input.project.audience_override ?? "The brand's intended audience",
    offer: input.project.offer ?? undefined,
    instructions: [
      input.project.additional_instructions,
      input.instagramStyleInstruction,
    ]
      .filter(Boolean)
      .join("\n") || undefined,
    brand: {
      name: input.brand.name,
      industry: input.brand.industry,
      description: input.brand.short_description,
      visualStyle: input.brand.visual_style,
    },
    businessClassification: classification
      ? {
          businessModel: classification.businessModel,
          industry: classification.industry,
          characteristics: classification.characteristics,
          customerConfirmed: classification.customerConfirmed,
        }
      : null,
    strategyPack: strategyPack
      ? {
          id: strategyPack.id,
          contentPillars: strategyPack.contentPillars,
          formatPriorities: strategyPack.formatPriorities,
          guidance: strategyPack.guidance,
        }
      : null,
    evidenceSummary: adaptiveEvidence
      ? evidenceSummaryForStrategy(adaptiveEvidence)
      : null,
    availableAssets,
    recentFormats: (recent ?? [])
      .map((item) => item.creative_format)
      .filter((value): value is CreativeFormat => typeof value === "string"),
    aiVisualPolicy: {
      mode: input.settings.ai_visual_mode,
      supportingVisualsEnabled: input.settings.ai_visual_mode !== "disabled",
      autopilotAllowed: input.settings.ai_visual_mode === "autopilot_allowed",
    },
  });
  const varietyAssignment = creativeVarietyAssignmentFromInstructions(
    input.project.additional_instructions,
  );
  const assignedStrategy = varietyAssignment
    ? {
        ...generatedStrategy,
        creativeFormat: varietyAssignment.creativeFormat,
        contentPillar:
          varietyAssignment.contentPillar ?? generatedStrategy.contentPillar,
        formatReasoning: `${generatedStrategy.formatReasoning} The weekly plan assigned ${varietyAssignment.creativeFormat} to preserve plan-level variety.`,
        // Fallbacks must match the assigned preferred format so missing assets
        // soft-switch to process/typography instead of inventing proof.
        fallbackFormats: [
          ...new Set<CreativeFormat>([
            ...formatFallbacks[varietyAssignment.creativeFormat],
            ...generatedStrategy.fallbackFormats,
          ]),
        ] as CreativeFormat[],
      }
    : generatedStrategy;
  let strategy = resolveProductionStrategy(assignedStrategy, availableAssets);
  if (
    /free onboarding preview/i.test(
      input.project.additional_instructions ?? "",
    ) &&
    [
      "asset_led",
      "product_screenshot",
      "before_after",
      "process",
      "checklist",
      "comparison",
      "typography",
    ].includes(strategy.creativeFormat as CreativeFormat)
  ) {
    const onboardingPath = resolveOnboardingRenderPath({
      strategy: strategy.creativeFormat as Parameters<
        typeof resolveOnboardingRenderPath
      >[0]["strategy"],
      hasRequiredAssets: hasRequiredStrategySource(
        strategy.creativeFormat,
        availableAssets,
      ),
    });
    // A missing template must choose a deterministic structured fallback. The
    // PHOTO_ONLY path remains available to the organic-photo renderer when a
    // real asset route is selected; do not turn it into an AI request here.
    if (
      onboardingPath.route === "STRUCTURED_RENDER" &&
      onboardingPath.resolvedStrategy !== strategy.creativeFormat
    )
      strategy = {
        ...strategy,
        creativeFormat: onboardingPath.resolvedStrategy,
        formatReasoning: `${strategy.formatReasoning} Onboarding render coverage selected ${onboardingPath.resolvedStrategy} (${onboardingPath.fallbackReason}).`,
        aiGeneration: {
          allowed: false,
          role: "none",
          restrictions: strategy.aiGeneration.restrictions,
        },
      };
  }
  if (strategy.creativeFormat === "typography") {
    const suitability = isTypographyStrategicallySuitable({
      goal: strategy.contentGoal,
      platform: "INSTAGRAM",
      messageType: `${strategy.visualSubject} ${strategy.visualConcept}`,
      copyLength: strategy.visualSubject.length,
      evidenceRequirements: [evidenceRequirementForStrategy(strategy)],
      recentCreativeHistory: {
        totalCreatives: (recent ?? []).length,
        typographyCreatives: (recent ?? []).filter(
          (item) => item.creative_format === "typography",
        ).length,
      },
    });
    if (suitability.suitable)
      strategy = {
        ...strategy,
        formatReasoning: `${strategy.formatReasoning} Intentional typography selected: ${suitability.reason}.`,
      };
    else {
      const alternative =
        strategy.fallbackFormats.find(
          (format) => format !== "typography" && format !== "text_only",
        ) ?? "asset_led";
      strategy = resolveProductionStrategy(
        {
          ...strategy,
          creativeFormat: alternative,
          formatReasoning: `${strategy.formatReasoning} Typography was rejected by the strategic suitability policy: ${suitability.reason}.`,
        },
        availableAssets,
      );
    }
  }
  return persistCreativeStrategy({
    workspaceId: input.project.workspace_id,
    brandId: input.project.brand_id,
    projectId: input.project.id,
    campaignId: input.project.campaign_id,
    strategy,
    status: "GENERATED",
  });
}

function structuredVisualFromBrief(
  strategy: CreativeStrategy,
  brief: GeneratedCreativeBrief,
) {
  const points = (brief.supportingCopy ?? brief.caption)
    .split(/[.!?\n]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 5);
  while (points.length < 2) points.push(brief.callToAction);
  if (strategy.creativeFormat === "comparison")
    return {
      type: "comparison" as const,
      headline: boundedCopy(brief.headline, 96),
      left: { label: "Without a plan", points: [points[0]!] },
      right: { label: "With a clear plan", points: [points[1]!] },
      cta: boundedCopy(brief.callToAction, 42),
    };
  if (strategy.creativeFormat === "process")
    return {
      type: "process" as const,
      headline: boundedCopy(brief.headline, 96),
      steps: points.slice(0, 3).map((body, index) => ({
        title: `Step ${index + 1}`,
        body: boundedCopy(body, 100),
      })),
      cta: boundedCopy(brief.callToAction, 42),
    };
  return {
    type: "checklist" as const,
    headline: boundedCopy(brief.headline, 96),
    items: points.map((point) => boundedCopy(point, 110)),
    cta: boundedCopy(brief.callToAction, 42),
  };
}

function carouselNarrativePoints(brief: GeneratedCreativeBrief) {
  const values = [
    ...(brief.supportingCopy ?? brief.caption).split(/[.!?\n]+/),
    brief.imageSubject,
    brief.visualConcept,
    brief.callToAction,
  ]
    .map((value) => boundedCopy(value.trim(), 52))
    .filter(Boolean);
  const unique = [...new Set(values)];
  while (unique.length < 4)
    unique.push(
      [
        "Start with one clear idea",
        "Make the next step feel simple",
        "Save this post for later",
        brief.callToAction,
      ][unique.length]!,
    );
  return unique.slice(0, 4);
}

async function persistCarouselSlides(input: {
  workspaceId: string;
  brandId: string;
  projectId: string;
  versionId: string;
  firstAssetId: string;
  firstSourceAssetId: string | null;
  outputFormat: OutputFormat;
  brief: GeneratedCreativeBrief;
  brand: {
    primary_colour: string;
    accent_colour: string;
    dark_background_colour: string;
    light_background_colour: string;
  };
}) {
  const admin = createSupabaseAdminClient();
  const storage = new SupabaseAssetStorage();
  const points = carouselNarrativePoints(input.brief);
  const slideDefinitions = [
    ...points.slice(0, 3).map((point, index) => ({
      type: "CONTENT" as const,
      headline: `${index + 1}. ${boundedCopy(point, 28)}`,
      body: point,
      cta: "Swipe for more →",
      items: [point, points[index + 1] ?? input.brief.callToAction],
    })),
    {
      type: "CTA" as const,
      headline: boundedCopy(input.brief.callToAction, 32),
      body: boundedCopy(input.brief.caption, 52),
      cta: boundedCopy(input.brief.callToAction, 42),
      items: [
        boundedCopy(input.brief.callToAction, 52),
        "Save this post and take the next step.",
      ],
    },
  ];
  const outputAssetIds = [input.firstAssetId];
  const slideRows: Array<Record<string, unknown>> = [
    {
      creative_version_id: input.versionId,
      slide_number: 1,
      slide_type: "HOOK",
      headline: input.brief.headline,
      body: input.brief.supportingCopy,
      call_to_action: null,
      source_asset_id: input.firstSourceAssetId,
      rendered_asset_id: input.firstAssetId,
      layout_config: { role: "cover", renderer: "creative-pipeline" },
    },
  ];
  for (const [index, definition] of slideDefinitions.entries()) {
    const rendered = await renderStructuredVisual({
      visual: {
        type: "checklist",
        headline: definition.headline,
        items: definition.items,
        cta: definition.cta,
      },
      brand: {
        primaryColour: input.brand.primary_colour,
        accentColour: input.brand.accent_colour,
        backgroundColour: input.brand.dark_background_colour,
        foregroundColour: input.brand.light_background_colour,
      },
      format: input.outputFormat,
    });
    const assetId = randomUUID();
    const stored = await storage.upload({
      workspaceId: input.workspaceId,
      projectId: input.projectId,
      assetId,
      kind: "final",
      bytes: Buffer.from(rendered.bytes),
      mimeType: rendered.mimeType,
      fileName: ".png",
    });
    const { error: assetError } = await admin.from("assets").insert({
      id: assetId,
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      type: "FINAL_CREATIVE",
      source: "RENDERED",
      storage_bucket: stored.bucket,
      storage_path: stored.path,
      mime_type: rendered.mimeType,
      width: rendered.width,
      height: rendered.height,
      file_size_bytes: rendered.bytes.byteLength,
      metadata: {
        renderer: "structured-visual-v1",
        carouselSlide: index + 2,
      },
    });
    if (assetError) throw assetError;
    outputAssetIds.push(assetId);
    slideRows.push({
      creative_version_id: input.versionId,
      slide_number: index + 2,
      slide_type: definition.type,
      headline: definition.headline,
      body: definition.body,
      call_to_action:
        definition.type === "CTA" ? input.brief.callToAction : null,
      source_asset_id: null,
      rendered_asset_id: assetId,
      layout_config: {
        role: definition.type.toLowerCase(),
        renderer: "structured-visual-v1",
      },
    });
  }
  const { error: slidesError } = await admin
    .from("carousel_slides")
    .insert(slideRows);
  if (slidesError) throw slidesError;
  const { error: versionError } = await admin
    .from("creative_versions")
    .update({ output_asset_ids: outputAssetIds })
    .eq("id", input.versionId)
    .eq("project_id", input.projectId);
  if (versionError) throw versionError;
  return outputAssetIds;
}

async function runCreativeGenerationInternal(input: {
  projectId: string;
  userId: string;
  mode: GenerateMode;
  idempotencyKey?: string;
  existingJobId?: string;
  editedBrief?: GeneratedCreativeBrief;
  editIntent?: "COPY" | "DESIGN" | "COLOURS";
  editInstructions?: string;
  requestedTemplateId?: string;
  requestedSourceAssetId?: string;
  requestedImageModel?: string;
  requestedSlideshowTemplateId?: string;
  requestedSlideshowVisualMode?: import("@/lib/creatives/tiktok-slideshow/types").TikTokSlideshowVisualMode;
  restoreVersionId?: string;
  campaignExecutionSlotId?: string;
}) {
  const admin = createSupabaseAdminClient();
  const { data: project, error: projectError } = await admin
    .from("creative_projects")
    .select("*")
    .eq("id", input.projectId)
    .single();
  if (projectError) throw projectError;
  await requireWorkspaceAccess(input.userId, project.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);

  const { data: brand, error: brandError } = await admin
    .from("brands")
    .select("*")
    .eq("id", project.brand_id)
    .eq("workspace_id", project.workspace_id)
    .single();
  if (brandError) throw brandError;
  const isEvidenceBoundOnboardingPreview = String(
    project.content_fingerprint ?? "",
  ).startsWith("onboarding-preview:");
  if (
    !["REVIEW_REQUIRED", "COMPLETE"].includes(brand.onboarding_status) &&
    !isEvidenceBoundOnboardingPreview
  )
    throw new BrandNotReadyError();
  const brandKnowledge = isBrandKnowledgeV2Enabled()
    ? await new BrandService(admin).getBrandKnowledge(brand.id)
    : undefined;
  // Steer future posts toward the client's observed Instagram style (from
  // Instaloader onboarding/daily analysis). Best-effort; never blocks a render.
  const instagramStyleInstruction = isInstagramHarvestEnabled()
    ? await loadInstagramStyleInstruction(admin, brand.id).catch(() => "")
    : "";
  const brandVisualStyle = [brand.visual_style, instagramStyleInstruction]
    .filter((value): value is string => Boolean(value?.trim()))
    .join(" ") || null;
  const { data: creativeSettings, error: creativeSettingsError } = await admin
    .from("workspace_settings")
    .select(
      "creative_strategy_enabled,ai_visual_mode,ai_image_primary_provider,ai_image_fallback_provider,legacy_creative_pipeline_enabled",
    )
    .eq("workspace_id", project.workspace_id)
    .maybeSingle();
  if (creativeSettingsError) throw creativeSettingsError;
  // The trigger creates this row for new workspaces. Keep production defaults
  // here too so an already queued job survives a partially rolled-out schema.
  const productionSettings: ProductionCreativeSettings = creativeSettings
    ? (creativeSettings as ProductionCreativeSettings)
    : {
        creative_strategy_enabled: true,
        ai_visual_mode: "supporting_visuals_only",
        ai_image_primary_provider: "riverflow",
        ai_image_fallback_provider: "openai",
        legacy_creative_pipeline_enabled: true,
      };
  const isFreeOnboardingPreview = /free onboarding preview/i.test(
    project.additional_instructions ?? "",
  );
  const onboardingVisualSourcePlan = isFreeOnboardingPreview
    ? await prepareOnboardingVisualSources({
        database: admin,
        workspaceId: project.workspace_id,
        brandId: brand.id,
        stockQuery: [brand.industry, brand.business_type, project.title]
          .filter(Boolean)
          .join(" "),
      })
    : null;

  const eventType =
    input.mode === "REGENERATE_COPY"
      ? "COPY_REGENERATION"
      : input.mode === "REGENERATE_VISUAL"
        ? "VISUAL_REGENERATION"
        : input.mode === "INITIAL" || input.mode === "REGENERATE_ALL"
          ? "FULL_GENERATION"
          : null;
  // Free onboarding previews are a fixed, system-managed set of posts. They must
  // never consume (or be blocked by) the customer's daily generation allowance.
  const countsTowardDailyLimit = Boolean(eventType) && !isFreeOnboardingPreview;
  if (eventType && countsTowardDailyLimit)
    await enforceGenerationLimit(project.workspace_id, eventType);

  const idempotencyKey =
    input.idempotencyKey ?? `${project.id}:${input.mode}:${randomUUID()}`;
  const jobResult = input.existingJobId
    ? await admin
        .from("generation_jobs")
        .select("*")
        .eq("id", input.existingJobId)
        .eq("project_id", project.id)
        .single()
    : await admin
        .from("generation_jobs")
        .insert({
          workspace_id: project.workspace_id,
          project_id: project.id,
          job_type: "CREATIVE_PLANNING",
          status: "PROCESSING",
          idempotency_key: idempotencyKey,
          attempt_count: 1,
          started_at: new Date().toISOString(),
        })
        .select("*")
        .single();
  if (jobResult.error) throw jobResult.error;
  const job = jobResult.data;
  const effectiveIdempotencyKey = job.idempotency_key ?? idempotencyKey;

  try {
    const versionsResult = await admin
      .from("creative_versions")
      .select("*")
      .eq("project_id", project.id)
      .order("version_number", { ascending: false })
      .limit(1);
    const previous = versionsResult.data?.[0];
    const providers = createCreativeProviders();
    let imageProvider =
      previous?.generation_provider ??
      (getServerEnvironment().AI_MOCK_MODE === "true"
        ? "brandforge-mock"
        : "openai");
    let imageModel =
      previous?.image_model ?? getServerEnvironment().OPENAI_IMAGE_MODEL;
    await admin
      .from("creative_projects")
      .update({ status: "PLANNING" })
      .eq("id", project.id);

    const persistedStrategy = productionSettings.creative_strategy_enabled
      ? await generateAndPersistCreativeStrategy({
          project,
          brand,
          settings: productionSettings,
          instagramStyleInstruction,
        })
      : null;
    let creativeStrategy = persistedStrategy?.strategy;
    const strategyCopyInstructions = creativeStrategy
      ? copyInstructionsForStrategy(creativeStrategy)
      : undefined;

    let brief: GeneratedCreativeBrief;
    if (
      (input.mode === "EDIT" || input.mode === "INITIAL") &&
      input.editedBrief
    )
      brief = generatedCreativeBriefSchema.parse(input.editedBrief);
    else if (input.mode === "RESTORE" && input.restoreVersionId) {
      const { data: restored, error } = await admin
        .from("creative_versions")
        .select("creative_brief")
        .eq("id", input.restoreVersionId)
        .eq("project_id", project.id)
        .single();
      if (error) throw error;
      brief = generatedCreativeBriefSchema.parse(restored.creative_brief);
    } else if (input.mode === "REGENERATE_VISUAL" && previous)
      brief = generatedCreativeBriefSchema.parse(previous.creative_brief);
    else if (input.mode === "REGENERATE_COPY" && previous)
      brief = await providers.intelligence.regenerateCopy({
        brand,
        brandKnowledge,
        previous: generatedCreativeBriefSchema.parse(previous.creative_brief),
        instructions: [input.editInstructions, strategyCopyInstructions]
          .filter(Boolean)
          .join("\n"),
      });
    else
      brief = await providers.intelligence.generateCreativeBrief({
        brand,
        brandKnowledge,
        objective: project.objective,
        offer: project.offer ?? project.title,
        audience: project.audience_override ?? undefined,
        additionalInstructions: [
          project.additional_instructions,
          strategyCopyInstructions,
          instagramStyleInstruction,
        ]
          .filter(Boolean)
          .join("\n"),
      });

    let aiBackgroundFallbackApplied = false;
    let earlyFallbackResolution: CreativeSourceResolution | undefined;
    const aiBackgroundDisallowed = varietyDisallowsAiBackground(
      project.additional_instructions,
    );
    if (
      creativeStrategy &&
      creativeStrategy.creativeFormat !== "ai_supporting_visual" &&
      productionSettings.ai_visual_mode !== "disabled" &&
      !aiBackgroundDisallowed &&
      !input.requestedSourceAssetId
    ) {
      const availableImage = await new AssetSelectionService().select({
        workspaceId: project.workspace_id,
        brandId: brand.id,
        requestedFormat: project.output_format,
        requiredImageCount: 1,
        preferredAspectRatios: ["4:5", "1:1", "9:16"],
        allowFlexibleAspectRatio: true,
        relevanceTags: creativeRelevanceTags(project, brief),
        requestedPostType: templateCategoryForObjective(project.objective),
        requireRelevantAsset: true,
      });
      if (!availableImage.assets.length) {
        const originalRequestedFormat = creativeStrategy.creativeFormat;
        const isExplicitTextFormat = [
          "typography",
          "checklist",
          "process",
          "comparison",
        ].includes(originalRequestedFormat);
        const canUseAiSupportingVisual =
          !isExplicitTextFormat &&
          !aiBackgroundDisallowed;

        if (canUseAiSupportingVisual) {
          creativeStrategy = {
            ...creativeStrategy,
            creativeFormat: "ai_supporting_visual",
            formatReasoning: `${creativeStrategy.formatReasoning} No approved brand photo was available; generated an on-brand AI supporting visual instead of falling back to a photo-less template.`,
            aiGeneration: {
              allowed: true,
              role: "supporting_scene",
              restrictions: [
                ...creativeStrategy.aiGeneration.restrictions,
                ...nonFactualBackgroundRestrictions,
              ],
            },
          };
          aiBackgroundFallbackApplied = true;
          earlyFallbackResolution = {
            selectedSources: [
              {
                type: "ai_supporting_visual",
                relevance: 0.9,
                quality: 0.9,
                formatFit: 1,
                aspectRatioFit: 1,
                evidenceFit: 0.75,
                freshness: 1,
                brandFit: 0.9,
                metadata: {
                  trigger: "no_eligible_relevant_approved_asset",
                  decision: "ai_visual_when_no_brand_photo",
                  rejectedAssetReasonCodes: availableImage.reasonCodes,
                  excludedAssetCount: availableImage.excluded.length,
                },
              },
            ],
            candidates: [],
            rejectedCandidates: [],
            selectedFormat: creativeStrategy.creativeFormat,
            originalRequestedFormat,
            fallbackApplied: true,
            fallbackReason: "preferred_asset_unavailable",
            requiresApproval: false,
            requiresUserInput: false,
          };
        } else {
          // A missing customer asset is not permission to invent one when AI is
          // disallowed or the format is explicitly text-led.
          creativeStrategy = evidenceFreeFallbackStrategy(
            creativeStrategy,
            "No relevant approved real asset was available; selected a photo-less educational/typography route before considering AI.",
          );
          aiBackgroundFallbackApplied = true;
          earlyFallbackResolution = {
            selectedSources: [
              {
                type: "typography",
                relevance: 1,
                quality: 1,
                formatFit: 1,
                aspectRatioFit: 1,
                evidenceFit: 0.5,
                freshness: 1,
                brandFit: 1,
                metadata: {
                  trigger: "no_eligible_relevant_approved_asset",
                  decision: "evidence_free_before_ai",
                  rejectedAssetReasonCodes: availableImage.reasonCodes,
                  excludedAssetCount: availableImage.excluded.length,
                },
              },
            ],
            candidates: [],
            rejectedCandidates: [],
            selectedFormat: creativeStrategy.creativeFormat,
            originalRequestedFormat,
            fallbackApplied: true,
            fallbackReason: "preferred_asset_unavailable",
            requiresApproval: false,
            requiresUserInput: false,
          };
        }
      }
    } else if (
      creativeStrategy &&
      aiBackgroundDisallowed &&
      creativeStrategy.creativeFormat === "ai_supporting_visual"
    ) {
      // Variety slot forbids AI inventing visuals — force typography/process.
      creativeStrategy = {
        ...creativeStrategy,
        creativeFormat: "typography",
        formatReasoning: `${creativeStrategy.formatReasoning} AI supporting visuals disabled for this onboarding variety slot.`,
        aiGeneration: {
          allowed: false,
          role: "none",
          restrictions: creativeStrategy.aiGeneration.restrictions,
        },
      };
    }

    let productionSourceResolution: CreativeSourceResolution | undefined =
      earlyFallbackResolution;
    let productionAssetData: GenerationAssetRecord[] | undefined;
    let productionRecentAssetIds: string[] = [];
    let productionRecentTemplateIds: HtmlSocialTemplateId[] = [];
    if (
      creativeStrategy &&
      !aiBackgroundFallbackApplied &&
      isCreativeSourceResolverProductionEnabled()
    ) {
      const [assetsResult, brandProjectsResult] = await Promise.all([
        admin
          .from("assets")
          .select(
            "id,workspace_id,brand_id,source,type,mime_type,width,height,approval_status,eligibility_status,is_preferred,do_not_use,subject_tags,source_fingerprint,created_at,metadata,storage_path",
          )
          .eq("workspace_id", project.workspace_id)
          .eq("brand_id", brand.id),
        admin
          .from("creative_projects")
          .select("id")
          .eq("workspace_id", project.workspace_id)
          .eq("brand_id", brand.id),
      ]);
      if (assetsResult.error) throw assetsResult.error;
      if (brandProjectsResult.error) throw brandProjectsResult.error;
      productionAssetData = (assetsResult.data ??
        []) as GenerationAssetRecord[];
      const brandProjectIds = (brandProjectsResult.data ?? []).map(
        (item) => item.id,
      );
      const recentVersionsResult = brandProjectIds.length
        ? await admin
            .from("creative_versions")
            .select("source_image_asset_id,generation_metadata")
            .in("project_id", brandProjectIds)
            .order("created_at", { ascending: false })
            .limit(12)
        : { data: [], error: null };
      if (recentVersionsResult.error) throw recentVersionsResult.error;
      productionRecentAssetIds = (recentVersionsResult.data ?? [])
        .map((version) => version.source_image_asset_id)
        .filter((assetId): assetId is string => Boolean(assetId));
      productionRecentTemplateIds = (recentVersionsResult.data ?? [])
        .flatMap((version) =>
          previousTemplateIdFromGenerationMetadata(version.generation_metadata),
        )
        .slice(0, 6);
      // Sibling free-preview projects in this batch must not reuse the same asset.
      const isFreePreview = /free onboarding preview/i.test(
        project.additional_instructions ?? "",
      );
      let excludedSiblingAssetIds: string[] = [];
      if (isFreePreview) {
        const siblingProjects = await admin
          .from("creative_projects")
          .select("id")
          .eq("workspace_id", project.workspace_id)
          .eq("brand_id", brand.id)
          .neq("id", project.id)
          .like("content_fingerprint", "onboarding-preview:%")
          .limit(8);
        if (siblingProjects.error) throw siblingProjects.error;
        const siblingIds = (siblingProjects.data ?? []).map((row) => row.id);
        if (siblingIds.length) {
          const siblingVersions = await admin
            .from("creative_versions")
            .select("source_image_asset_id")
            .in("project_id", siblingIds)
            .not("source_image_asset_id", "is", null)
            .limit(12);
          if (siblingVersions.error) throw siblingVersions.error;
          excludedSiblingAssetIds = (siblingVersions.data ?? [])
            .map((row) => row.source_image_asset_id)
            .filter((id): id is string => Boolean(id));
        }
      }
      const preserveExistingVisual =
        !input.requestedSourceAssetId &&
        (input.mode === "REGENERATE_COPY" ||
          (input.mode === "EDIT" &&
            (input.editIntent === "COPY" ||
              input.editIntent === "DESIGN" ||
              input.editIntent === "COLOURS")));
      const preferredAssetId =
        input.requestedSourceAssetId ??
        (preserveExistingVisual
          ? (previous?.source_image_asset_id ?? undefined)
          : undefined);
      // For free preview, also treat sibling-used assets as "recent" for scoring.
      const dedupeRecentIds = [
        ...productionRecentAssetIds,
        ...excludedSiblingAssetIds,
      ];
      productionSourceResolution = resolveCreativeSources({
        strategy: creativeStrategy,
        candidates: buildProductionSourceCandidates({
          strategy: creativeStrategy,
          assets: productionAssetData,
          relevanceTags: creativeRelevanceTags(project, brief),
          requestedPostType: templateCategoryForObjective(project.objective),
          recentAssetIds: dedupeRecentIds,
          preferredAssetId,
          excludedAssetIds: isFreePreview ? excludedSiblingAssetIds : undefined,
        }),
      });
      if (!productionSourceResolution.selectedSources.length) {
        // Free-preview / variety slots must never fail the whole batch when a
        // preferred real asset or testimonial is missing — soft-switch instead.
        if (aiBackgroundDisallowed || isFreePreview) {
          creativeStrategy = evidenceFreeFallbackStrategy(
            creativeStrategy,
            "Preferred real asset or verified proof was unavailable; switched to a safe evidence-free format so the preview can complete.",
          );
          productionSourceResolution = resolveCreativeSources({
            strategy: creativeStrategy,
            candidates: buildProductionSourceCandidates({
              strategy: creativeStrategy,
              assets: productionAssetData,
              relevanceTags: creativeRelevanceTags(project, brief),
              requestedPostType: templateCategoryForObjective(
                project.objective,
              ),
              recentAssetIds: dedupeRecentIds,
              preferredAssetId,
              excludedAssetIds: isFreePreview
                ? excludedSiblingAssetIds
                : undefined,
            }),
          });
        }
        if (!productionSourceResolution.selectedSources.length)
          throw new Error(
            productionSourceResolution.requiresUserInput
              ? "BrandForge needs an approved source before this creative can be generated."
              : "BrandForge could not resolve a suitable source for this creative.",
          );
      }
      if (
        input.requestedSourceAssetId &&
        productionSourceResolution.selectedSources[0]?.id !==
          input.requestedSourceAssetId
      )
        throw new Error(
          "The selected image does not satisfy this creative strategy and its evidence rules.",
        );
      if (
        productionSourceResolution.selectedFormat !==
        creativeStrategy.creativeFormat
      )
        creativeStrategy = {
          ...creativeStrategy,
          creativeFormat: productionSourceResolution.selectedFormat,
          formatReasoning: `${creativeStrategy.formatReasoning} The shared source resolver selected ${productionSourceResolution.selectedFormat} because the preferred source was unavailable.`,
        };
      // The current source resolver intentionally returns one ranked source.
      // Before/after proof needs a verified pair plus a hero image, so a lone
      // candidate must take the safe evidence-free route instead of reaching a
      // three-image template and failing late in rendering.
      if (
        creativeStrategy.creativeFormat === "before_after" &&
        productionSourceResolution.selectedSources.length < 3 &&
        (/free onboarding preview/i.test(
          project.additional_instructions ?? "",
        ) ||
          aiBackgroundDisallowed)
      )
        creativeStrategy = evidenceFreeFallbackStrategy(
          creativeStrategy,
          "A verified before/after pair was not available; selected a safe evidence-free route.",
        );
    }

    let sourceAssetId: string | null = null;
    let sourceImage!: Buffer;
    let rendered!: {
      bytes: Uint8Array;
      mimeType: "image/png" | "image/jpeg";
      width: number;
      height: number;
    };
    let templateRenderMetadata: Record<string, unknown> | undefined;
    let renderRecipeContext: Record<string, unknown> = {};
    let templateQa: Awaited<ReturnType<typeof runTemplateRenderQa>> | undefined;
    let organicFallbackApplied = false;
    let aiGeneratedSourceAsset:
      | { id: string; width: number; height: number }
      | undefined;
    let forcedStoredLayeredDocument: EditableCreativeDocumentV1 | null = null;
    const rendererOverride =
      project.creative_type === "IMAGE_POST"
        ? await getWorkspaceCreativeRendererOverride(project.workspace_id)
        : { mode: "auto" as const };
    if (
      rendererOverride.mode !== "auto" &&
      project.creative_type === "IMAGE_POST"
    ) {
      const selectedRecord = productionSourceResolution?.selectedSources[0]?.id
        ? productionAssetData?.find(
            (asset) =>
              asset.id === productionSourceResolution?.selectedSources[0]?.id,
          )
        : undefined;
      const usablePhotoRecord =
        selectedRecord?.storage_path &&
        selectedRecord.type !== "SCREENSHOT" &&
        selectedRecord.type !== "WEBSITE_CAPTURE"
          ? selectedRecord
          : undefined;

      if (rendererOverride.mode === "stored_layered") {
        const templateKey =
          rendererOverride.storedTemplateKey ??
          READY_TO_USE_STORED_TEMPLATES[0].templateKey;
        const assetMap = new Map<string, Uint8Array>();
        let primaryAsset:
          | { id: string; width: number; height: number }
          | undefined;
        if (usablePhotoRecord?.storage_path) {
          assetMap.set(
            usablePhotoRecord.id,
            await fetchAsset(usablePhotoRecord.storage_path),
          );
          sourceAssetId = usablePhotoRecord.id;
          primaryAsset = {
            id: usablePhotoRecord.id,
            width: usablePhotoRecord.width ?? 1080,
            height: usablePhotoRecord.height ?? 1350,
          };
        }
        const derivedTemplate =
          isInstagramHarvestEnabled() && templateKey.startsWith("ig-")
            ? await loadInstagramDerivedTemplate(admin, {
                workspaceId: project.workspace_id,
                templateKey,
              })
            : null;
        const storedResult = await renderStoredLayeredTemplate({
          templateKey,
          ...(derivedTemplate
            ? { renderSchema: derivedTemplate.renderSchema }
            : {}),
          format: project.output_format as OutputFormat,
          brand: {
            name: brand.name,
            primaryColour: brand.primary_colour,
            accentColour: brand.accent_colour,
            backgroundColour: brand.dark_background_colour,
            foregroundColour: brand.light_background_colour,
          },
          copy: {
            headline: brief.headline,
            supportingText: brief.supportingCopy ?? undefined,
            cta: brief.callToAction,
          },
          primaryAsset,
          documentId: randomUUID(),
          workspaceId: project.workspace_id,
          brandId: brand.id,
          projectId: project.id,
          creativeVersionId: randomUUID(),
          createdBy: input.userId,
          assets: assetMap,
          output: "png",
        });
        rendered = {
          bytes: storedResult.rendered.bytes,
          mimeType: storedResult.rendered.mimeType,
          width: storedResult.rendered.width,
          height: storedResult.rendered.height,
        };
        forcedStoredLayeredDocument = storedResult.document;
        imageProvider = "brandforge-stored-layered";
        imageModel = templateKey;
        templateRenderMetadata = {
          rendererVersion: "stored-layered-v1",
          templateKey,
          forcedOverride: true,
        };
        renderRecipeContext = {
          forcedRendererOverride: rendererOverride,
          template: {
            id: templateKey,
            version: storedResult.document.template.version,
          },
          finishingLayer: "stored-layered-v1",
        };
        organicFallbackApplied = true;
      } else if (rendererOverride.mode === "playwright_html") {
        if (usablePhotoRecord?.storage_path) {
          sourceAssetId = usablePhotoRecord.id;
        }
        const layered = await renderLayeredHtmlProductionCreative({
          ...(usablePhotoRecord?.storage_path
            ? { sourceImage: await fetchAsset(usablePhotoRecord.storage_path) }
            : {}),
          headline: brief.headline,
          supportingCopy: brief.supportingCopy,
          contentGoal: creativeStrategy?.contentGoal ?? "PRODUCT_LAUNCH",
          creativeFormat:
            creativeStrategy?.creativeFormat ??
            (usablePhotoRecord ? "asset_led" : "typography"),
          brand: {
            name: brand.name,
            primaryColour: brand.primary_colour,
            accentColour: brand.accent_colour,
            backgroundColour: brand.dark_background_colour,
            foregroundColour: brand.light_background_colour,
            detectedHeadingFont: brand.heading_font,
            detectedBodyFont: brand.body_font,
            visualStyle: brandVisualStyle,
            industry: brand.industry,
          },
          ...(usablePhotoRecord
            ? {
                protectedRegions: protectedRegionsFromAsset(usablePhotoRecord),
                analysis: visualAnalysisFromAssetMetadata(
                  usablePhotoRecord.metadata,
                ),
              }
            : {}),
          recentTemplateIds: previousTemplateIdFromGenerationMetadata(
            previous?.generation_metadata,
          ).concat(productionRecentTemplateIds),
        });
        rendered = layered;
        imageProvider = "brandforge-layered-html";
        imageModel = "layered-html-v1";
        templateRenderMetadata = layered.metadata;
        renderRecipeContext = {
          forcedRendererOverride: rendererOverride,
          template: { id: layered.metadata.templateId, version: 1 },
          finishingLayer: "layered-html-v1",
        };
        organicFallbackApplied = true;
      } else if (rendererOverride.mode === "imejis") {
        const designId = rendererOverride.imejisDesignId?.trim();
        if (!designId) {
          throw new Error(
            "Imejis renderer override is active, but no Imejis Design ID is configured.",
          );
        }
        const apiKey = getServerEnvironment().IMEJIS_API_KEY?.trim();
        const imejisResult = await new ImejisApiRenderer({ apiKey }).render({
          templateId: designId,
          slots: {
            headline: brief.headline,
            subheadline: brief.supportingCopy,
            supportingText: brief.supportingCopy,
            cta: brief.callToAction,
            brandName: brand.name,
          },
          outputFormat: "png",
        });
        if (!imejisResult.success) {
          throw new Error(
            `Imejis renderer override failed (${imejisResult.errorCode}).`,
          );
        }
        const response = await fetch(imejisResult.outputUrl);
        if (!response.ok) {
          throw new Error(
            `Failed to download Imejis rendered image (${response.status}).`,
          );
        }
        const bytes = new Uint8Array(await response.arrayBuffer());
        const meta = await sharp(bytes).metadata();
        rendered = {
          bytes,
          mimeType: "image/png",
          width: meta.width ?? 1080,
          height: meta.height ?? 1350,
        };
        imageProvider = "imejis";
        imageModel = imejisResult.providerTemplateId;
        templateRenderMetadata = {
          rendererVersion: "imejis-v1",
          providerTemplateId: imejisResult.providerTemplateId,
          latencyMs: imejisResult.latencyMs,
          forcedOverride: true,
        };
        renderRecipeContext = {
          forcedRendererOverride: rendererOverride,
          finishingLayer: "imejis-v1",
        };
        organicFallbackApplied = true;
      } else if (rendererOverride.mode === "ai_image") {
        await admin
          .from("creative_projects")
          .update({ status: "GENERATING_IMAGE" })
          .eq("id", project.id);
        const referenceImage = usablePhotoRecord?.storage_path
          ? {
              bytes: await fetchAsset(usablePhotoRecord.storage_path),
              mimeType: usablePhotoRecord.mime_type,
            }
          : undefined;
        const generated = await generateCompleteOnboardingAiPost({
          gpuContext: { workspaceId: project.workspace_id, brandId: brand.id, userId: input.userId },
          idempotencyKey: `onboarding:${job.id}:generateCompleteOnboardingAiPost`,
          tier: "PRIMARY",
          outputFormat: project.output_format,
          brand: {
            name: brand.name,
            visualStyle: brandVisualStyle,
            primaryColour: brand.primary_colour,
            accentColour: brand.accent_colour,
          },
          brief,
          referenceImage,
        });
        const aiAssetId = randomUUID();
        const storage = new SupabaseAssetStorage();
        const stored = await storage.upload({
          workspaceId: project.workspace_id,
          projectId: project.id,
          assetId: aiAssetId,
          kind: "generated",
          bytes: generated.bytes,
          mimeType: "image/png",
          fileName: ".png",
        });
        const { error: generatedAssetError } = await admin.from("assets").insert({
          id: aiAssetId,
          workspace_id: project.workspace_id,
          brand_id: brand.id,
          type: "GENERATED_IMAGE",
          source: "AI_GENERATED",
          storage_bucket: stored.bucket,
          storage_path: stored.path,
          mime_type: "image/png",
          width: generated.width,
          height: generated.height,
          file_size_bytes: generated.bytes.byteLength,
          approval_status: "APPROVED",
          eligibility_status: "READY_TO_USE",
          metadata: {
            provider: "openrouter",
            model: generated.model,
            forcedRendererOverride: true,
          },
        });
        if (generatedAssetError) throw generatedAssetError;
        sourceAssetId = aiAssetId;
        aiGeneratedSourceAsset = {
          id: aiAssetId,
          width: generated.width,
          height: generated.height,
        };
        rendered = {
          bytes: generated.bytes,
          mimeType: "image/png",
          width: generated.width,
          height: generated.height,
        };
        imageProvider = "openrouter";
        imageModel = generated.model;
        templateRenderMetadata = {
          rendererVersion: "onboarding-complete-ai-post-v3",
          forcedOverride: true,
          visualQualityReview: generated.review,
        };
        renderRecipeContext = {
          forcedRendererOverride: rendererOverride,
          finishingLayer: "ai-complete-post",
        };
        organicFallbackApplied = true;
      }
    } else if (isFreeOnboardingPreview) {
      await admin
        .from("creative_projects")
        .update({ status: "GENERATING_IMAGE" })
        .eq("id", project.id);
      const tier = /Onboarding visual tier:\s*PRIMARY/i.test(
        project.additional_instructions ?? "",
      )
        ? "PRIMARY"
        : "SECONDARY";
      const referenceAssetIds =
        onboardingVisualSourcePlan?.kind === "AI_FALLBACK"
          ? []
          : onboardingVisualSourcePlan?.kind === "VERIFIED_WEBSITE"
            ? onboardingVisualSourcePlan.promotedAssetIds
            : (onboardingVisualSourcePlan?.assetIds ?? []);
      const hashSeed = String(project.id || brief.headline || "")
        .split("")
        .reduce((acc: number, ch: string) => acc + ch.charCodeAt(0), 0);
      const cleanOnboardingHeadline = (raw: string) =>
        raw
          .replace(/^(?:spotlight|featured|educational tip|tip|promo|offer)\s*[:—–-]\s*/i, "")
          .trim() || raw.trim();
      let displayHeadline = cleanOnboardingHeadline(brief.headline);
      // Match the best real photo to the post topic/headline using asset metadata/tags,
      // while ensuring SECONDARY posts pick a distinct photo from PRIMARY whenever 2+ photos exist.
      const topicTokens = `${displayHeadline} ${project.title ?? ""} ${brief.supportingCopy ?? ""}`
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 3);
      const rankedAssetIds = [...referenceAssetIds].sort((aId, bId) => {
        const scoreAsset = (id: string) => {
          const rec = productionAssetData?.find((a) => a.id === id) as
            | Record<string, unknown>
            | undefined;
          if (!rec) return 0;
          const hay = JSON.stringify({
            tags: rec.subject_tags,
            meta: rec.metadata,
            path: rec.storage_path,
          }).toLowerCase();
          let s = 0;
          for (const tok of topicTokens) {
            if (hay.includes(tok)) s += 3;
          }
          // Prefer food/drink/product shots over group selfies when talking about a menu item
          if (/coffee|latte|matcha|drink|cocktail|food|dish|plate|brisket|bbq|burger|pastry|cake|menu|product/.test(hay)) {
            s += 2;
          }
          return s;
        };
        return scoreAsset(bId) - scoreAsset(aId);
      });
      const chosenAssetIndex =
        rankedAssetIds.length <= 1
          ? 0
          : tier === "PRIMARY"
            ? 0
            : 1 + (hashSeed % (rankedAssetIds.length - 1));
      let referenceAssetId = rankedAssetIds[chosenAssetIndex] ?? null;
      let altPhotoBytes: Uint8Array | null = null;
      const fetchedCandidatesById = new Map<
        string,
        { id: string; storage_path: string; mime_type: string; bytes: Uint8Array }
      >();

      // Give BrandForge real eyes: when 2+ brand photos exist, let OpenRouter Vision
      // inspect thumbnails and pick the photo that actually matches the headline/topic.
      if (rankedAssetIds.length >= 2 && process.env.OPENROUTER_API_KEY?.trim()) {
        try {
          const candidateIds = rankedAssetIds.slice(0, 6);
          const { data: candidateRows } = await admin
            .from("assets")
            .select("id,storage_path,mime_type")
            .in("id", candidateIds)
            .eq("workspace_id", project.workspace_id)
            .eq("brand_id", brand.id);
          const orderedRows = candidateIds
            .map((id) => candidateRows?.find((r) => r.id === id))
            .filter(
              (
                r,
              ): r is { id: string; storage_path: string; mime_type: string } =>
                Boolean(r?.storage_path),
            );
          await Promise.all(
            orderedRows.map(async (row) => {
              try {
                const bytes = await fetchAsset(row.storage_path);
                fetchedCandidatesById.set(row.id, { ...row, bytes });
              } catch {
                // Skip unreadable asset
              }
            }),
          );
          const visionPool = orderedRows
            .map((row) => fetchedCandidatesById.get(row.id))
            .filter((item): item is NonNullable<typeof item> => Boolean(item))
            .map((item) => ({ assetId: item.id, bytes: item.bytes }));
          if (visionPool.length >= 2) {
            const { pickBestPhotoForTopicWithVision } = await import(
              "@/lib/onboarding/vision-creative-director"
            );
            const visionPick = await pickBestPhotoForTopicWithVision({
              candidates: visionPool,
              brandName: brand.name,
              industry: brand.industry,
              headline: displayHeadline,
              topic: project.title,
              supportingCopy: brief.supportingCopy,
              tier,
              admin,
            });
            if (visionPick?.usedVision) {
              console.info("[onboarding-vision-photo-pick]", {
                projectId: project.id,
                tier,
                headline: displayHeadline,
                bestAssetId: visionPick.bestAssetId,
                secondBestAssetId: visionPick.secondBestAssetId,
                photoMatchesHeadline: visionPick.photoMatchesHeadline,
                suggestedPhotoHeadline: visionPick.suggestedPhotoHeadline,
                reason: visionPick.reason,
              });
              if (
                !visionPick.photoMatchesHeadline &&
                visionPick.suggestedPhotoHeadline &&
                visionPick.suggestedPhotoHeadline.length >= 4
              ) {
                displayHeadline = visionPick.suggestedPhotoHeadline;
              }
              referenceAssetId =
                tier === "PRIMARY"
                  ? visionPick.bestAssetId
                  : (visionPick.secondBestAssetId ?? visionPick.bestAssetId);
              const altId =
                tier === "PRIMARY"
                  ? visionPick.secondBestAssetId
                  : visionPick.bestAssetId;
              if (altId && altId !== referenceAssetId) {
                altPhotoBytes = fetchedCandidatesById.get(altId)?.bytes ?? null;
              }
            }
          }
        } catch (visionPickErr) {
          console.warn("[onboarding-vision-photo-pick] fallback to heuristic", {
            projectId: project.id,
            message:
              visionPickErr instanceof Error ? visionPickErr.message : "unknown",
          });
        }
      }

      const cachedChosen = referenceAssetId
        ? fetchedCandidatesById.get(referenceAssetId)
        : undefined;
      const referenceAsset = cachedChosen
        ? {
            id: cachedChosen.id,
            storage_path: cachedChosen.storage_path,
            mime_type: cachedChosen.mime_type,
          }
        : referenceAssetId
          ? (productionAssetData?.find(
              (asset) => asset.id === referenceAssetId,
            ) ??
            (
              await admin
                .from("assets")
                .select("id,storage_path,mime_type")
                .eq("id", referenceAssetId)
                .eq("workspace_id", project.workspace_id)
                .eq("brand_id", brand.id)
                .maybeSingle()
            ).data)
          : null;
      const referenceImage = cachedChosen
        ? { bytes: cachedChosen.bytes, mimeType: cachedChosen.mime_type }
        : referenceAsset?.storage_path
          ? {
              bytes: await fetchAsset(referenceAsset.storage_path),
              mimeType: referenceAsset.mime_type,
            }
          : undefined;

      const assetMap = new Map<string, Uint8Array>();
      let fallbackPrimaryAsset:
        | { id: string; width: number; height: number }
        | undefined;
      if (referenceAsset && referenceImage) {
        const refMeta = await sharp(referenceImage.bytes).metadata();
        assetMap.set(referenceAsset.id, referenceImage.bytes);
        sourceAssetId = referenceAsset.id;
        fallbackPrimaryAsset = {
          id: referenceAsset.id,
          width: refMeta.width ?? 1080,
          height: refMeta.height ?? 1350,
        };
      } else {
        const cleanBg = await generateCleanOnboardingBackground({
          gpuContext: {
            workspaceId: project.workspace_id,
            brandId: brand.id,
            userId: input.userId,
          },
          idempotencyKey: `onboarding:${job.id}:generateCleanOnboardingBackground`,
          outputFormat: project.output_format,
          brand: {
            name: brand.name,
            visualStyle: brandVisualStyle,
            primaryColour: brand.primary_colour,
            accentColour: brand.accent_colour,
          },
          brief,
          referenceImage,
        });
        const bgAssetId = randomUUID();
        const storage = new SupabaseAssetStorage();
        const storedBg = await storage.upload({
          workspaceId: project.workspace_id,
          projectId: project.id,
          assetId: bgAssetId,
          kind: "generated",
          bytes: cleanBg.bytes,
          mimeType: "image/png",
          fileName: ".png",
        });
        const { error: bgInsertError } = await admin.from("assets").insert({
          id: bgAssetId,
          workspace_id: project.workspace_id,
          brand_id: brand.id,
          type: "GENERATED_IMAGE",
          source: "AI_GENERATED",
          storage_bucket: storedBg.bucket,
          storage_path: storedBg.path,
          mime_type: "image/png",
          width: cleanBg.width,
          height: cleanBg.height,
          file_size_bytes: cleanBg.bytes.byteLength,
          approval_status: "APPROVED",
          eligibility_status: "READY_TO_USE",
          metadata: {
            provider: cleanBg.provider,
            model: cleanBg.model,
            role: "onboarding-clean-background",
          },
        });
        if (bgInsertError) throw bgInsertError;
        assetMap.set(bgAssetId, cleanBg.bytes);
        sourceAssetId = bgAssetId;
        aiGeneratedSourceAsset = {
          id: bgAssetId,
          width: cleanBg.width,
          height: cleanBg.height,
        };
        fallbackPrimaryAsset = aiGeneratedSourceAsset;
      }

      const sourceBytes = fallbackPrimaryAsset?.id
        ? assetMap.get(fallbackPrimaryAsset.id)
        : undefined;
      const photoDataUri = sourceBytes
        ? `data:image/png;base64,${Buffer.from(sourceBytes).toString("base64")}`
        : null;
      const formatStr = String(project.output_format || "");
      const aspectRatio: "4:5" | "9:16" =
        formatStr === "INSTAGRAM_STORY" || formatStr === "TIKTOK_SLIDESHOW"
          ? "9:16"
          : "4:5";
      const goalLower = String(
        creativeStrategy?.contentGoal ?? project.objective ?? "",
      ).toLowerCase();
      // Filter out robotic/generic placeholder bullets like "Check the official menu"
      const rawBullets = (brief.supportingCopy ?? "")
        .split(/[.\n•]+/)
        .map((part) => part.trim())
        .filter(
          (part) =>
            part.length >= 10 &&
            part.length <= 60 &&
            !/check the official menu|visit our website|learn more|click the link|current selection/i.test(
              part,
            ),
        )
        .slice(0, 3);
      // Avoid numbered callout mismatches (e.g. "Three steps..." with only 2 bullets).
      const claimsThreeSteps = /\b(three|3)\s+(steps|ways|tips|reasons)\b/i.test(
        displayHeadline,
      );
      const canUseCallouts =
        rawBullets.length >= (claimsThreeSteps ? 3 : 2) &&
        (goalLower.includes("educat") || goalLower.includes("product"));
      // Photo-first agency layouts with guaranteed Post 1 != Post 2 visual variety.
      const industryLower = `${brand.industry ?? ""} ${brand.tone_of_voice ?? ""}`.toLowerCase();
      const prefersWarmEditorial =
        /cafe|coffee|bakery|bak|florist|flower|patisserie|boutique|cake|pastry|tea|bistro/i.test(
          industryLower,
        );
      const isB2bOrLinkedInX =
        project.platform === "LINKEDIN" ||
        project.platform === "X" ||
        /saas|software|b2b|tech|agency|consult|accountant|solicitor|law|platform/i.test(
          industryLower,
        );

      const primaryPool: import("@/lib/studio/templates").StaticAdLayoutKey[] =
        isB2bOrLinkedInX
          ? [
              "stat_callout",
              "checklist_clean",
              "side_by_side",
              "dark_luxe_card",
              "duotone_poster",
              "quote_spotlight",
            ]
          : prefersWarmEditorial
            ? [
                "photo_whisper",
                "arch_window",
                "polaroid_memory",
                "gallery_frame",
                "magazine_top",
                "spotlight_circle",
                "bottom_band",
                "minimal_border",
              ]
            : [
                "bold_offer",
                "editorial_split",
                "magazine_top",
                "gradient_edge",
                "minimal_border",
                "center_statement",
                "dark_luxe_card",
                "corner_ribbon",
              ];

      const secondaryPool: import("@/lib/studio/templates").StaticAdLayoutKey[] =
        isB2bOrLinkedInX
          ? [
              "duotone_poster",
              "quote_spotlight",
              "corner_ribbon",
              "bottom_band",
              "stat_callout",
              "dark_luxe_card",
            ]
          : prefersWarmEditorial
            ? [
                "frosted_feature",
                "bottom_band",
                "center_statement",
                "duotone_poster",
                "minimal_border",
                "polaroid_memory",
                "gallery_frame",
                "photo_whisper",
              ]
            : [
                "frosted_feature",
                "side_by_side",
                "bottom_band",
                "gallery_frame",
                "polaroid_memory",
                "spotlight_circle",
                "photo_whisper",
                "duotone_poster",
              ];

      const brandSeed = Math.abs(
        Array.from(String(brand.id || brand.name)).reduce(
          (acc, ch) => ((acc << 5) - acc + ch.charCodeAt(0)) | 0,
          0,
        ),
      );
      const primaryLayout = primaryPool[brandSeed % primaryPool.length]!;
      let secondaryLayout = secondaryPool[brandSeed % secondaryPool.length]!;
      if (secondaryLayout === primaryLayout) {
        secondaryLayout =
          secondaryPool[(brandSeed + 1) % secondaryPool.length]!;
      }

      const selectedLayoutKey: import("@/lib/studio/templates").StaticAdLayoutKey =
        canUseCallouts
          ? "product_callouts"
          : tier === "PRIMARY"
            ? primaryLayout
            : secondaryLayout;

      // Intelligent Path Router: decide between Multi-Image AI Reference Recreate
      // (Nano Banana 3/2 for visual consumer brands with real photos) vs. crisp
      // Playwright Editorial (for SaaS/B2B, LinkedIn Carousels, X visual cards, or
      // businesses without strong real photography).
      const { resolveIntelligentRenderPath } = await import(
        "@/lib/onboarding/intelligent-router"
      );
      const intelligentRenderPath = resolveIntelligentRenderPath({
        platform: project.platform,
        format: project.format,
        industry: brand.industry,
        hasStrongRealPhoto: Boolean(sourceBytes),
      });
      console.info("[onboarding-intelligent-router]", {
        projectId: project.id,
        brandName: brand.name,
        industry: brand.industry,
        platform: project.platform,
        format: project.format,
        tier,
        hasStrongRealPhoto: Boolean(sourceBytes),
        renderPath: intelligentRenderPath,
      });

      let heroRecreateRendered: {
        bytes: Buffer;
        mimeType: "image/png";
        width: number;
        height: number;
        modelUsed: string;
        referenceId: string;
      } | null = null;
      const isAiRecreateOnboardingPost =
        intelligentRenderPath === "ai_reference_recreate" &&
        (tier === "PRIMARY" || tier === "SECONDARY") &&
        Boolean(sourceBytes) &&
        Boolean(process.env.OPENROUTER_API_KEY?.trim());

      if (isAiRecreateOnboardingPost && sourceBytes) {
        try {
          const { mapBrandIndustryToReferenceHint } = await import(
            "@/lib/templates/auto-curate-references"
          );
          const industryBucket = mapBrandIndustryToReferenceHint(brand.industry);

          // 1. Prefer curated high-scoring references (>= 80) matching this industry or "general"
          const { data: industryCurated } = await admin
            .from("template_references")
            .select("id,storage_path,industry_hint,quality_score")
            .not("storage_path", "is", null)
            .gte("quality_score", 80)
            .in("industry_hint", [industryBucket, "general"])
            .order("quality_score", { ascending: false, nullsFirst: false })
            .limit(16);

          let refRows = industryCurated ?? [];

          // 2. If fewer than 4 industry matches exist, broaden to all curated (>= 80)
          if (refRows.length < 4) {
            const { data: allCurated } = await admin
              .from("template_references")
              .select("id,storage_path,industry_hint,quality_score")
              .not("storage_path", "is", null)
              .gte("quality_score", 80)
              .order("quality_score", { ascending: false, nullsFirst: false })
              .limit(20);
            if (allCurated && allCurated.length >= 2) {
              refRows = allCurated;
            }
          }

          // 3. Fallback pool if curation hasn't been run yet
          if (refRows.length < 2) {
            const { data: fallbackRefs } = await admin
              .from("template_references")
              .select("id,storage_path,industry_hint,quality_score")
              .not("storage_path", "is", null)
              .order("quality_score", { ascending: false, nullsFirst: false })
              .limit(24);
            refRows = fallbackRefs ?? [];
          }

          // Guarantee Post 1 (PRIMARY) and Post 2 (SECONDARY) pick TWO DIFFERENT reference layouts
          const primaryRefIdx = refRows.length ? brandSeed % refRows.length : 0;
          const secondaryRefIdx =
            refRows.length > 1
              ? (primaryRefIdx + Math.max(1, Math.floor(refRows.length / 2))) %
                refRows.length
              : 0;
          const chosenRef = refRows.length
            ? refRows[tier === "PRIMARY" ? primaryRefIdx : secondaryRefIdx]
            : null;
          const preferredTier = tier === "PRIMARY" ? "flagship" : "fast";

          if (chosenRef?.storage_path) {
            const { data: refBlob } = await admin.storage
              .from("template-references")
              .download(chosenRef.storage_path);
            if (refBlob) {
              const refBytes = new Uint8Array(await refBlob.arrayBuffer());
              const { recreateAdFromReference } = await import(
                "@/lib/studio/ai-reference-recreate"
              );
              const recreated = await recreateAdFromReference({
                referenceAdBytes: refBytes,
                brandPhotoBytes: new Uint8Array(sourceBytes),
                brandName: brand.name,
                headline: displayHeadline,
                subheadline: brief.supportingCopy ?? undefined,
                primaryColor: brand.primary_colour || "#18181B",
                accentColor: brand.accent_colour || "#EA5837",
                aspectRatio,
                preferredTier,
              });
              const normalizedPng = await sharp(recreated.bytes).png().toBuffer();
              const meta = await sharp(normalizedPng).metadata();
              heroRecreateRendered = {
                bytes: normalizedPng,
                mimeType: "image/png",
                width: meta.width ?? recreated.width,
                height: meta.height ?? recreated.height,
                modelUsed: recreated.modelUsed,
                referenceId: chosenRef.id,
              };

              // Post-render AI Creative Director QA: inspect the finished PNG
              // and auto-fix once if text is garbled or photo mismatches headline.
              const { reviewRenderedPostWithVision } = await import(
                "@/lib/onboarding/vision-creative-director"
              );
              const qa = await reviewRenderedPostWithVision({
                renderedPngBytes: new Uint8Array(normalizedPng),
                brandName: brand.name,
                headline: displayHeadline,
                cta: brief.callToAction,
                primaryColor: brand.primary_colour,
                accentColor: brand.accent_colour,
                brandTone: [brand.tone_of_voice, brand.industry].filter(Boolean).join(" — ") || null,
                engine: "ai_reference_recreate",
              });
              console.info("[onboarding-vision-qa]", {
                projectId: project.id,
                tier,
                modelUsed: recreated.modelUsed,
                referenceId: chosenRef.id,
                pass: qa.pass,
                score: qa.score,
                issues: qa.issues,
                recommendedFix: qa.recommendedFix,
              });
              if (!qa.pass) {
                if (
                  qa.recommendedFix === "retry_recreate_with_alt_photo" &&
                  altPhotoBytes
                ) {
                  try {
                    const retryRecreated = await recreateAdFromReference({
                      referenceAdBytes: refBytes,
                      brandPhotoBytes: new Uint8Array(altPhotoBytes),
                      brandName: brand.name,
                      headline: displayHeadline,
                      subheadline: brief.supportingCopy ?? undefined,
                      primaryColor: brand.primary_colour || "#18181B",
                      accentColor: brand.accent_colour || "#EA5837",
                      aspectRatio,
                      preferredTier,
                    });
                    const retryPng = await sharp(retryRecreated.bytes)
                      .png()
                      .toBuffer();
                    const retryQa = await reviewRenderedPostWithVision({
                      renderedPngBytes: new Uint8Array(retryPng),
                      brandName: brand.name,
                      headline: displayHeadline,
                      cta: brief.callToAction,
                      primaryColor: brand.primary_colour,
                      accentColor: brand.accent_colour,
                      brandTone: [brand.tone_of_voice, brand.industry].filter(Boolean).join(" — ") || null,
                      engine: "ai_reference_recreate",
                    });
                    console.info("[onboarding-vision-qa-retry]", {
                      projectId: project.id,
                      pass: retryQa.pass,
                      score: retryQa.score,
                      issues: retryQa.issues,
                    });
                    if (retryQa.pass || retryQa.score > qa.score) {
                      const retryMeta = await sharp(retryPng).metadata();
                      heroRecreateRendered = {
                        bytes: retryPng,
                        mimeType: "image/png",
                        width: retryMeta.width ?? retryRecreated.width,
                        height: retryMeta.height ?? retryRecreated.height,
                        modelUsed: retryRecreated.modelUsed,
                        referenceId: chosenRef.id,
                      };
                    } else {
                      heroRecreateRendered = null;
                    }
                  } catch {
                    heroRecreateRendered = null;
                  }
                } else {
                  // Garbled text or layout failure -> cleanly fall back to crisp Playwright editorial
                  heroRecreateRendered = null;
                }
              }
            }
          }
        } catch (recreateErr) {
          console.warn(
            "Onboarding AI Reference Recreate failed; falling back to Playwright editorial",
            {
              projectId: project.id,
              tier,
              message:
                recreateErr instanceof Error ? recreateErr.message : "unknown",
            },
          );
        }

        // Kick off strictly non-blocking Modal GPU I2V + AI vision QA bonus reel (PRIMARY only)
        if (tier === "PRIMARY" && sourceAssetId) {
          void import("@/lib/onboarding/bonus-gpu-reel")
            .then(({ tryGenerateBonusOnboardingGpuReel }) =>
              tryGenerateBonusOnboardingGpuReel({
                database: admin,
                workspaceId: project.workspace_id,
                brandId: brand.id,
                userId: input.userId,
                brandName: brand.name,
                industry: brand.industry,
                sourceAssetId: sourceAssetId!,
                headline: brief.headline,
                caption: brief.caption,
              }),
            )
            .catch(() => {});
        }
      }

      let playwrightRendered: {
        bytes: Buffer;
        mimeType: "image/png";
        width: number;
        height: number;
      } | null = null;
      if (!heroRecreateRendered) {
        try {
          const { renderStaticAdWithPlaywright } = await import(
            "@/lib/studio/playwright-ad-renderer"
          );
          const pwResult = await renderStaticAdWithPlaywright({
            layoutKey: selectedLayoutKey,
            aspectRatio,
            brandName: brand.name,
            badge:
              project.content_pillar?.trim() ||
              brand.industry?.trim() ||
              brand.name,
            headline: displayHeadline,
            subheadline: brief.supportingCopy ?? "",
            bullets: rawBullets,
            cta: brief.callToAction ?? "Learn more",
            accentColor: brand.accent_colour || "#EA5837",
            primaryColor: brand.primary_colour || "#18181B",
            headingFont: brand.heading_font,
            bodyFont: brand.body_font,
            tone: [brand.tone_of_voice, brand.industry].filter(Boolean).join(" "),
            photoDataUri,
          });
          playwrightRendered = {
            bytes: pwResult.bytes,
            mimeType: pwResult.mimeType,
            width: pwResult.width,
            height: pwResult.height,
          };
        } catch (pwError) {
          console.warn(
            "Onboarding Playwright editorial render failed; falling back to stored template",
            {
              projectId: project.id,
              message: pwError instanceof Error ? pwError.message : "unknown",
            },
          );
        }
      }

      if (heroRecreateRendered) {
        rendered = {
          bytes: heroRecreateRendered.bytes,
          mimeType: heroRecreateRendered.mimeType,
          width: heroRecreateRendered.width,
          height: heroRecreateRendered.height,
        };
        imageProvider = "brandforge-ai-reference-recreate";
        imageModel = heroRecreateRendered.modelUsed;
        templateRenderMetadata = {
          rendererVersion: "onboarding-ai-reference-recreate-v2",
          tier,
          templateKey: "ai-reference-recreate",
          referenceId: heroRecreateRendered.referenceId,
        };
        renderRecipeContext = {
          onboardingVisualSource: onboardingVisualSourcePlan?.kind ?? "NONE",
          onboardingVisualTier: tier,
          sourceSelection: {
            type: "ai_reference_recreate",
            assetId: sourceAssetId,
            referenceAssetId: heroRecreateRendered.referenceId,
            aiAttemptModel: heroRecreateRendered.modelUsed,
          },
          finishingLayer: "ai-reference-recreate-v2",
        };
        organicFallbackApplied = true;
      } else if (playwrightRendered) {
        rendered = playwrightRendered;
        imageProvider = "brandforge-playwright-editorial";
        imageModel = selectedLayoutKey;
        templateRenderMetadata = {
          rendererVersion: "onboarding-playwright-editorial-v2",
          tier,
          templateKey: selectedLayoutKey,
        };
        renderRecipeContext = {
          onboardingVisualSource: onboardingVisualSourcePlan?.kind ?? "NONE",
          onboardingVisualTier: tier,
          sourceSelection: {
            type: "playwright_editorial",
            assetId: sourceAssetId,
            referenceAssetId,
          },
          finishingLayer: "playwright-editorial-v2",
        };
        organicFallbackApplied = true;
      } else {
        const templateKey = READY_TO_USE_STORED_TEMPLATES[0].templateKey;
        const corrected = await renderStoredLayeredTemplate({
          templateKey,
          format: project.output_format as OutputFormat,
          brand: {
            name: brand.name,
            primaryColour: brand.primary_colour,
            accentColour: brand.accent_colour,
            backgroundColour: brand.dark_background_colour,
            foregroundColour: brand.light_background_colour,
          },
          copy: {
            headline: brief.headline,
            supportingText: brief.supportingCopy ?? undefined,
            cta: brief.callToAction,
          },
          primaryAsset: fallbackPrimaryAsset,
          documentId: randomUUID(),
          workspaceId: project.workspace_id,
          brandId: brand.id,
          projectId: project.id,
          creativeVersionId: randomUUID(),
          createdBy: input.userId,
          assets: assetMap,
          output: "png",
        });
        rendered = {
          bytes: corrected.rendered.bytes,
          mimeType: corrected.rendered.mimeType,
          width: corrected.rendered.width,
          height: corrected.rendered.height,
        };
        forcedStoredLayeredDocument = corrected.document;
        imageProvider = "brandforge-stored-layered";
        imageModel = templateKey;
        templateRenderMetadata = {
          rendererVersion: "onboarding-stored-layered-fallback-v2",
          tier,
          templateKey,
        };
        renderRecipeContext = {
          onboardingVisualSource: onboardingVisualSourcePlan?.kind ?? "NONE",
          onboardingVisualTier: tier,
          sourceSelection: {
            type: "stored_layered_fallback",
            assetId: sourceAssetId,
            referenceAssetId,
          },
          finishingLayer: "stored-layered-fallback",
        };
        organicFallbackApplied = true;
      }
    }
    // Never let the legacy Sharp/SVG compositor create a free onboarding
    // preview. It depends on worker-installed fonts, which can turn normal
    // copy into missing-glyph boxes while still passing its metadata QA.
    const useLayeredHtmlRenderer =
      isLayeredHtmlRendererEnabled() ||
      /free onboarding preview/i.test(project.additional_instructions ?? "");
    if (
      !organicFallbackApplied &&
      useLayeredHtmlRenderer &&
      creativeStrategy?.creativeFormat === "asset_led" &&
      project.output_format === "INSTAGRAM_PORTRAIT" &&
      productionSourceResolution?.selectedSources[0]?.id &&
      productionAssetData?.length
    ) {
      const selectedRecord = productionAssetData.find(
        (asset) =>
          asset.id === productionSourceResolution?.selectedSources[0]?.id,
      );
      if (
        selectedRecord?.storage_path &&
        selectedRecord.type !== "SCREENSHOT" &&
        selectedRecord.type !== "WEBSITE_CAPTURE"
      ) {
        sourceAssetId = selectedRecord.id;
        const layered = await renderLayeredHtmlProductionCreative({
          sourceImage: await fetchAsset(selectedRecord.storage_path),
          headline: brief.headline,
          supportingCopy: brief.supportingCopy,
          contentGoal: creativeStrategy.contentGoal,
          creativeFormat: creativeStrategy.creativeFormat,
          brand: {
            name: brand.name,
            primaryColour: brand.primary_colour,
            accentColour: brand.accent_colour,
            backgroundColour: brand.dark_background_colour,
            foregroundColour: brand.light_background_colour,
            detectedHeadingFont: brand.heading_font,
            detectedBodyFont: brand.body_font,
            visualStyle: brandVisualStyle,
            industry: brand.industry,
          },
          protectedRegions: protectedRegionsFromAsset(selectedRecord),
          analysis: visualAnalysisFromAssetMetadata(selectedRecord.metadata),
          recentTemplateIds: previousTemplateIdFromGenerationMetadata(
            previous?.generation_metadata,
          ).concat(productionRecentTemplateIds),
        });
        const existingProtectedRegions =
          protectedRegionsFromAsset(selectedRecord);
        const analysedProtectedRegions =
          layered.metadata.imageAnalysis?.estimatedProtectedRegions ?? [];
        const { error: analysisPersistError } = await admin
          .from("assets")
          .update({
            metadata: {
              ...(selectedRecord.metadata ?? {}),
              visualAnalysisVersion: 1,
              visualAnalysis: layered.metadata.imageAnalysis,
              protectedRegions: existingProtectedRegions.length
                ? existingProtectedRegions
                : analysedProtectedRegions,
            },
          })
          .eq("id", selectedRecord.id)
          .eq("workspace_id", project.workspace_id)
          .eq("brand_id", brand.id);
        if (analysisPersistError)
          console.warn(
            "Asset visual analysis metadata could not be persisted",
            {
              assetId: selectedRecord.id,
              message: analysisPersistError.message,
            },
          );
        rendered = layered;
        imageProvider = "brandforge-layered-html";
        imageModel = "layered-html-v1";
        templateRenderMetadata = layered.metadata;
        renderRecipeContext = {
          strategyId: persistedStrategy?.id,
          creativeFormat: creativeStrategy.creativeFormat,
          sourceSelection: {
            type: "brand_asset",
            assetId: selectedRecord.id,
          },
          sourceResolution: sourceResolutionRenderMetadata(
            productionSourceResolution,
          ),
          template: {
            id: layered.metadata.templateId,
            version: 1,
          },
        };
        organicFallbackApplied = true;
      }
    }
    if (
      !organicFallbackApplied &&
      useLayeredHtmlRenderer &&
      project.output_format === "INSTAGRAM_PORTRAIT" &&
      creativeStrategy &&
      ["typography", "checklist", "process", "comparison"].includes(
        creativeStrategy.creativeFormat,
      )
    ) {
      sourceAssetId = null;
      const layered = await renderLayeredHtmlProductionCreative({
        headline: brief.headline,
        supportingCopy: brief.supportingCopy ?? brief.caption,
        contentGoal: creativeStrategy.contentGoal,
        creativeFormat: creativeStrategy.creativeFormat,
        brand: {
          name: brand.name,
          primaryColour: brand.primary_colour,
          accentColour: brand.accent_colour,
          backgroundColour: brand.dark_background_colour,
          foregroundColour: brand.light_background_colour,
          detectedHeadingFont: brand.heading_font,
          detectedBodyFont: brand.body_font,
          visualStyle: brandVisualStyle,
          industry: brand.industry,
        },
        recentTemplateIds: previousTemplateIdFromGenerationMetadata(
          previous?.generation_metadata,
        ).concat(productionRecentTemplateIds),
      });
      rendered = layered;
      imageProvider = "brandforge-layered-html";
      imageModel = "layered-html-v1";
      templateRenderMetadata = layered.metadata;
      renderRecipeContext = {
        strategyId: persistedStrategy?.id,
        creativeFormat: creativeStrategy.creativeFormat,
        sourceSelection: { type: "deterministic_html" },
        sourceResolution: sourceResolutionRenderMetadata(
          productionSourceResolution,
        ),
        template: {
          id: layered.metadata.templateId,
          version: 1,
        },
      };
      organicFallbackApplied = true;
    }
    if (
      !organicFallbackApplied &&
      creativeStrategy &&
      /free onboarding preview/i.test(project.additional_instructions ?? "") &&
      ["asset_led", "product_screenshot"].includes(
        creativeStrategy.creativeFormat,
      ) &&
      productionSourceResolution?.selectedSources[0]?.id &&
      productionAssetData?.length
    ) {
      const onboardingPath = resolveOnboardingRenderPath({
        strategy: creativeStrategy.creativeFormat as Parameters<
          typeof resolveOnboardingRenderPath
        >[0]["strategy"],
        hasRequiredAssets: true,
      });
      const selectedRecord = productionAssetData.find(
        (asset) =>
          asset.id === productionSourceResolution?.selectedSources[0]?.id,
      );
      const outputFormat = [
        "INSTAGRAM_PORTRAIT",
        "INSTAGRAM_SQUARE",
        "FACEBOOK_LANDSCAPE",
      ].includes(project.output_format)
        ? (project.output_format as
            | "INSTAGRAM_PORTRAIT"
            | "INSTAGRAM_SQUARE"
            | "FACEBOOK_LANDSCAPE")
        : null;
      if (
        onboardingPath.route === "PHOTO_ONLY" &&
        selectedRecord?.storage_path &&
        outputFormat
      ) {
        const organic = await renderOrganicPhoto({
          presentationStrategy: "PHOTO_ONLY",
          assets: [selectedRecord],
          loadAsset: async () => fetchAsset(selectedRecord.storage_path!),
          outputFormat,
          relevanceTags: creativeRelevanceTags(project, brief),
          requestedPostType: templateCategoryForObjective(project.objective),
        });
        if (organic.rendered) {
          sourceAssetId = organic.provenance.selectedAssetId;
          rendered = organic;
          imageProvider = "organic-photo-renderer";
          imageModel = "sharp-organic-photo-v1";
          templateRenderMetadata = {
            rendererVersion: "organic-photo-v1",
            ...organic.provenance,
          };
          renderRecipeContext = {
            creativeFormat: creativeStrategy.creativeFormat,
            presentationStrategy: organic.provenance.presentationStrategy,
            sourceSelection: {
              type: "organic_photo",
              assetId: organic.provenance.selectedAssetId,
              assetSource: organic.provenance.assetSource,
              resolverScore: organic.provenance.resolverScore,
              cropMode: organic.provenance.cropMode,
            },
            fallbackReason: "NO_APPROVED_COMPATIBLE_TEMPLATE",
          };
          organicFallbackApplied = true;
        } else {
          creativeStrategy = evidenceFreeFallbackStrategy(
            creativeStrategy,
            "The selected real asset could not be rendered as a safe photo; switched to an evidence-free route.",
          );
        }
      }
    }
    const templatePipelineEnabled =
      isTemplateImagePipelineV1Enabled() || Boolean(creativeStrategy);
    if (organicFallbackApplied) {
      // The real-photo route has already produced a validated image.
    } else if (
      creativeStrategy &&
      ["comparison", "checklist", "process"].includes(
        creativeStrategy.creativeFormat,
      )
    ) {
      let structuredBackground:
        | {
            assetId: string;
            bytes: Uint8Array;
            provider: string;
            model: string;
          }
        | undefined;
      if (project.creative_type === "IMAGE_POST") {
        await admin
          .from("creative_projects")
          .update({ status: "GENERATING_IMAGE" })
          .eq("id", project.id);
        const approvedBackground = await loadStructuredBackgroundAsset({
          workspaceId: project.workspace_id,
          brandId: brand.id,
          requestedSourceAssetId: input.requestedSourceAssetId,
          requestedFormat: project.output_format,
          relevanceTags: creativeRelevanceTags(project, brief),
          requestedPostType: templateCategoryForObjective(project.objective),
        });
        if (approvedBackground) {
          structuredBackground = {
            ...approvedBackground,
            provider: "approved-brand-asset",
            model: "approved-brand-asset",
          };
        } else {
          const isOnboardingPreview = /free onboarding preview/i.test(
            project.additional_instructions ?? "",
          );
          if (
            !isOnboardingPreview &&
            !aiBackgroundDisallowed &&
            productionSettings.ai_visual_mode !== "disabled"
          ) {
            const generatedBackground =
              await generateAndStoreSupportingBackground({
                workspaceId: project.workspace_id,
                brandId: brand.id,
                projectId: project.id,
                strategyId: persistedStrategy!.id,
                idempotencyKey: `${effectiveIdempotencyKey}:structured-background`,
                objective: project.objective,
                outputFormat: project.output_format,
                brand,
                settings: productionSettings,
                restrictions: nonFactualBackgroundRestrictions,
                requestedImageModel: input.requestedImageModel,
              });
            structuredBackground = {
              assetId: generatedBackground.assetId,
              bytes: generatedBackground.generated.imageBuffer,
              provider: generatedBackground.generated.provider,
              model: generatedBackground.generated.providerModel,
            };
          }
        }
      }
      sourceAssetId = structuredBackground?.assetId ?? null;
      const structured = await renderStructuredVisual({
        visual: structuredVisualFromBrief(creativeStrategy, brief),
        brand: {
          primaryColour: brand.primary_colour,
          accentColour: brand.accent_colour,
          backgroundColour: brand.dark_background_colour,
          foregroundColour: brand.light_background_colour,
        },
        format: project.output_format,
        ...(structuredBackground
          ? { backgroundImage: structuredBackground.bytes }
          : {}),
      });
      rendered = structured;
      imageProvider = structuredBackground?.provider ?? "structured-visual-v1";
      imageModel =
        structuredBackground?.model ?? creativeStrategy.creativeFormat;
      templateRenderMetadata = {
        rendererVersion: "structured-visual-v1",
        creativeFormat: creativeStrategy.creativeFormat,
        strategyId: persistedStrategy!.id,
        backgroundImage: structured.backgroundImageUsed
          ? {
              assetId: sourceAssetId,
              provider: structuredBackground?.provider,
              role: "supporting_background",
            }
          : null,
      };
      renderRecipeContext = {
        strategyId: persistedStrategy!.id,
        creativeFormat: creativeStrategy.creativeFormat,
        sourceSelection: structuredBackground
          ? {
              type: "structured_visual_with_background",
              assetId: sourceAssetId,
              provider: structuredBackground.provider,
            }
          : { type: "structured_visual" },
        sourceResolution: sourceResolutionRenderMetadata(
          productionSourceResolution,
        ),
      };
    } else if (creativeStrategy?.creativeFormat === "ai_supporting_visual") {
      await admin
        .from("creative_projects")
        .update({ status: "GENERATING_IMAGE" })
        .eq("id", project.id);
      const generatedBackground = await generateAndStoreSupportingBackground({
        workspaceId: project.workspace_id,
        brandId: brand.id,
        projectId: project.id,
        strategyId: persistedStrategy!.id,
        idempotencyKey: `${effectiveIdempotencyKey}:supporting-visual`,
        objective: project.objective,
        outputFormat: project.output_format,
        brand,
        settings: productionSettings,
        restrictions: creativeStrategy.aiGeneration.restrictions,
        imagePrompt: brief.imagePrompt,
        requestedImageModel: input.requestedImageModel,
      });
      const generated = generatedBackground.generated;
      imageProvider = generated.provider;
      imageModel = generated.providerModel;
      sourceAssetId = generatedBackground.assetId;
      if (
        useLayeredHtmlRenderer &&
        project.output_format === "INSTAGRAM_PORTRAIT"
      ) {
        const layered = await renderLayeredHtmlProductionCreative({
          sourceImage: generated.imageBuffer,
          headline: brief.headline,
          supportingCopy: brief.supportingCopy,
          contentGoal: creativeStrategy.contentGoal,
          creativeFormat: creativeStrategy.creativeFormat,
          brand: {
            name: brand.name,
            primaryColour: brand.primary_colour,
            accentColour: brand.accent_colour,
            backgroundColour: brand.dark_background_colour,
            foregroundColour: brand.light_background_colour,
            detectedHeadingFont: brand.heading_font,
            detectedBodyFont: brand.body_font,
            visualStyle: brandVisualStyle,
            industry: brand.industry,
          },
          recentTemplateIds: previousTemplateIdFromGenerationMetadata(
            previous?.generation_metadata,
          ).concat(productionRecentTemplateIds),
        });
        rendered = layered;
        templateRenderMetadata = {
          ...layered.metadata,
          visualSource: "ai_supporting_visual",
          visualProvider: generated.provider,
          visualModel: generated.providerModel,
        };
        renderRecipeContext = {
          strategyId: persistedStrategy!.id,
          creativeFormat: creativeStrategy.creativeFormat,
          sourceSelection: {
            type: "ai_supporting_visual",
            assetId: generatedBackground.assetId,
            provider: generated.provider,
          },
          sourceResolution: sourceResolutionRenderMetadata(
            productionSourceResolution,
          ),
          finishingLayer: "layered-html-v1",
          template: {
            id: layered.metadata.templateId,
            version: 1,
          },
        };
      } else {
        const templates = qualifiedDefinitions(
          productionTemplateDefinitions,
          qualifyTemplateDefinitions(productionTemplateDefinitions),
        );
        let selectedTemplate = selectTemplate(templates, {
          category: templateCategoryForObjective(project.objective),
          assetCount: 1,
          tone: "EDITORIAL",
          format: project.output_format,
          platform: "INSTAGRAM",
          creativeFormat: creativeStrategy.creativeFormat,
        }).template;
        let approvedImages = [generated.imageBuffer];
        let onboardingAiTemplateFallback: string | null = null;
        const isFreeOnboardingPreview = /free onboarding preview/i.test(
          project.additional_instructions ?? "",
        );
        if (!selectedTemplate && isFreeOnboardingPreview) {
          const fallback = selectOnboardingAiVisualFallback(templates, {
            category: templateCategoryForObjective(project.objective),
            tone: "EDITORIAL",
            format: project.output_format,
            platform: "INSTAGRAM",
          });
          selectedTemplate = fallback.template;
          onboardingAiTemplateFallback = fallback.fallbackType;
          if (!fallback.useGeneratedImage) approvedImages = [];
        }
        if (!selectedTemplate)
          throw new Error(
            "No qualified template supports AI supporting visuals for this output format.",
          );
        const fittedCopy = await fitCopyToTemplate({
          template: selectedTemplate,
          copy: {
            headline: brief.headline,
            supportingText: brief.supportingCopy ?? undefined,
            cta: brief.callToAction,
          },
          rewrite: async (request) => ({
            headline: boundedCopy(
              brief.headline,
              request.constraints.headline.maxCharacters,
            ),
            supportingText: brief.supportingCopy
              ? boundedCopy(
                  brief.supportingCopy,
                  request.constraints.supportingText.maxCharacters,
                )
              : undefined,
            cta: boundedCopy(
              brief.callToAction,
              request.constraints.cta.maxCharacters,
            ),
            factReferences: [],
          }),
        });
        if (!fittedCopy.success)
          throw new Error(
            "The generated copy could not be fitted to the AI supporting visual template.",
          );
        let logo: Buffer | undefined;
        if (brand.logo_asset_id) {
          const { data: logoAsset } = await admin
            .from("assets")
            .select("storage_path")
            .eq("id", brand.logo_asset_id)
            .eq("workspace_id", project.workspace_id)
            .maybeSingle();
          if (logoAsset?.storage_path)
            logo = await fetchAsset(logoAsset.storage_path);
        }
        await admin
          .from("creative_projects")
          .update({ status: "RENDERING" })
          .eq("id", project.id);
        const v2 = await new SharpSvgTemplateRendererV2().render({
          template: selectedTemplate,
          copy: fittedCopy.copy,
          format: project.output_format,
          platform: "INSTAGRAM",
          brand: {
            name: brand.name,
            primaryColour: brand.primary_colour,
            accentColour: brand.accent_colour,
            backgroundColour: brand.dark_background_colour,
            foregroundColour: brand.light_background_colour,
          },
          approvedImages,
          ...(logo ? { logo } : {}),
        });
        templateQa = await runTemplateRenderQa({
          rendered: v2,
          template: selectedTemplate,
          brand: {
            name: brand.name,
            primaryColour: brand.primary_colour,
            accentColour: brand.accent_colour,
            backgroundColour: brand.dark_background_colour,
            foregroundColour: brand.light_background_colour,
          },
          workspaceId: project.workspace_id,
          brandId: brand.id,
        });
        if (!templateQa.passed) {
          try {
            await persistTemplateRenderQaResult({
              workspaceId: project.workspace_id,
              brandId: brand.id,
              projectId: project.id,
              generationJobId: job.id,
              result: templateQa,
            });
          } catch (qaPersistError) {
            console.error(
              "BrandForge could not persist failed AI visual render QA",
              {
                projectId: project.id,
                jobId: job.id,
                message:
                  qaPersistError instanceof Error
                    ? qaPersistError.message
                    : "Unknown persistence error",
              },
            );
          }
          const renderQaError = new TemplateRenderQaError(templateQa);
          throw renderQaError;
        }
        rendered = v2;
        templateRenderMetadata = v2.metadata;
        renderRecipeContext = {
          strategyId: persistedStrategy!.id,
          creativeFormat: creativeStrategy.creativeFormat,
          sourceSelection: {
            type: "ai_supporting_visual",
            ...(onboardingAiTemplateFallback
              ? {
                  onboardingFallback: onboardingAiTemplateFallback,
                  reason: "NO_EXACT_AI_SUPPORTING_VISUAL_TEMPLATE",
                }
              : {}),
          },
          sourceResolution: sourceResolutionRenderMetadata(
            productionSourceResolution,
          ),
          template: {
            id: selectedTemplate.id,
            version: selectedTemplate.version,
          },
        };
      }
    } else if (templatePipelineEnabled) {
      let assetData: GenerationAssetRecord[] = productionAssetData ?? [];
      let recentAssetIds = productionRecentAssetIds;
      if (!productionAssetData) {
        const [assetsResult, brandProjectsResult] = await Promise.all([
          admin
            .from("assets")
            .select(
              "id,workspace_id,brand_id,source,type,mime_type,width,height,approval_status,eligibility_status,is_preferred,do_not_use,subject_tags,source_fingerprint,created_at,metadata,storage_path",
            )
            .eq("workspace_id", project.workspace_id)
            .eq("brand_id", brand.id),
          admin
            .from("creative_projects")
            .select("id")
            .eq("workspace_id", project.workspace_id)
            .eq("brand_id", brand.id),
        ]);
        if (assetsResult.error) throw assetsResult.error;
        if (brandProjectsResult.error) throw brandProjectsResult.error;
        assetData = (assetsResult.data ?? []) as GenerationAssetRecord[];
        const brandProjectIds = (brandProjectsResult.data ?? []).map(
          (item) => item.id,
        );
        const recentVersionsResult = brandProjectIds.length
          ? await admin
              .from("creative_versions")
              .select("source_image_asset_id")
              .in("project_id", brandProjectIds)
              .not("source_image_asset_id", "is", null)
              .order("created_at", { ascending: false })
              .limit(12)
          : { data: [], error: null };
        if (recentVersionsResult.error) throw recentVersionsResult.error;
        recentAssetIds = (recentVersionsResult.data ?? [])
          .map((version) => version.source_image_asset_id)
          .filter((assetId): assetId is string => Boolean(assetId));
      }
      const relevanceTags = creativeRelevanceTags(project, brief);
      const strategyAssetData = assetsForCreativeStrategy(
        assetData,
        creativeStrategy,
      );
      // Explicit emergency rollback only. New production routing must consume
      // the shared resolver result above; the legacy selector is retained
      // until the staged rollout and rollback exercise are complete.
      let assetResult = productionSourceResolution
        ? {
            assets: productionSourceResolution.selectedSources[0]?.id
              ? strategyAssetData.filter(
                  (asset) =>
                    asset.id ===
                    productionSourceResolution?.selectedSources[0]?.id,
                )
              : [],
            fallback: productionSourceResolution.fallbackApplied
              ? "STRATEGY"
              : "NONE",
            reasonCodes: productionSourceResolution.rejectedCandidates
              .filter((item) => item.reason === "policy_rejected")
              .map((item) => item.candidate.policyRejectionReason)
              .filter((reason): reason is string => Boolean(reason)),
            selectionReasonCodes: ["SHARED_SOURCE_RESOLVER"],
            excluded: productionSourceResolution.rejectedCandidates
              .filter((item) => Boolean(item.candidate.id))
              .map((item) => ({
                assetId: item.candidate.id!,
                reasonCode: item.reason,
              })),
          }
        : selectAssetsForRequest(strategyAssetData, {
            minimumWidth: 600,
            minimumHeight: 600,
            preferredAspectRatios: ["1:1", "4:5", "9:16"],
            allowFlexibleAspectRatio: true,
            allowedSourceTypes: [
              "CUSTOMER_UPLOAD",
              "WEBSITE",
              "BRAND_LIBRARY",
              "PRODUCT",
              "SCREENSHOT",
              "STOCK",
            ],
            requiredImageCount: 1,
            relevanceTags,
            requestedPostType: templateCategoryForObjective(project.objective),
            requireRelevantAsset: true,
            recentAssetIds,
          });
      let selectedAssets = assetResult.assets;
      sourceAssetId = selectedAssets[0]?.id ?? null;
      const requestedSourceAsset = input.requestedSourceAssetId
        ? assetData.find((asset) => asset.id === input.requestedSourceAssetId)
        : null;
      if (input.requestedSourceAssetId && !requestedSourceAsset)
        throw new Error("The selected image is not available for this brand.");
      if (
        requestedSourceAsset &&
        creativeStrategy &&
        !strategyAssetData.some((asset) => asset.id === requestedSourceAsset.id)
      )
        throw new Error(
          "The selected image does not support this creative strategy.",
        );
      if (requestedSourceAsset && !productionSourceResolution) {
        const requestedAssetCheck = selectAssetsForRequest(
          [requestedSourceAsset as AssetPolicyRecord],
          {
            minimumWidth: 600,
            minimumHeight: 600,
            preferredAspectRatios: ["1:1", "4:5", "9:16"],
            allowFlexibleAspectRatio: true,
            allowedSourceTypes: [
              "CUSTOMER_UPLOAD",
              "WEBSITE",
              "BRAND_LIBRARY",
              "PRODUCT",
              "SCREENSHOT",
              "STOCK",
            ],
            requiredImageCount: 1,
          },
        );
        if (!requestedAssetCheck.assets.length)
          throw new Error(
            "That image must be approved and ready to use before it can be used in a post.",
          );
        selectedAssets = requestedAssetCheck.assets;
        sourceAssetId = requestedSourceAsset.id;
        assetResult = {
          ...requestedAssetCheck,
          selectionReasonCodes: ["USER_SELECTED_ASSET"],
        };
      }
      const preserveExistingVisual =
        !requestedSourceAsset &&
        (input.mode === "REGENERATE_COPY" ||
          (input.mode === "EDIT" &&
            (input.editIntent === "COPY" ||
              input.editIntent === "DESIGN" ||
              input.editIntent === "COLOURS")));
      const previousAsset =
        preserveExistingVisual && previous?.source_image_asset_id
          ? assetData.find(
              (asset) => asset.id === previous.source_image_asset_id,
            )
          : null;
      if (
        !productionSourceResolution &&
        previousAsset &&
        previousAsset.approval_status === "APPROVED" &&
        previousAsset.eligibility_status === "READY_TO_USE" &&
        !previousAsset.do_not_use &&
        previousAsset.storage_path
      ) {
        selectedAssets = [previousAsset as AssetPolicyRecord];
        sourceAssetId = previousAsset.id;
        assetResult = {
          ...assetResult,
          assets: selectedAssets,
          fallback: "NONE",
          selectionReasonCodes: ["PRESERVED_FROM_PREVIOUS_VERSION"],
        };
      }
      const isFreeOnboardingPreview = /free onboarding preview/i.test(
        project.additional_instructions ?? "",
      );
      if (
        !selectedAssets.length &&
        project.creative_type === "IMAGE_POST" &&
        !isFreeOnboardingPreview &&
        (!creativeStrategy ||
          [
            "asset_led",
            "product_screenshot",
            "website_capture",
            "before_after",
            "quote_proof",
          ].includes(creativeStrategy.creativeFormat))
      )
        throw new Error(
          "BrandForge needs a real image or an enabled AI supporting visual for this post.",
        );
      const templates = qualifiedDefinitions(
        productionTemplateDefinitions,
        qualifyTemplateDefinitions(productionTemplateDefinitions),
      );
      const previousTemplateId = templateIdFromRecipe(
        previous?.generation_metadata,
      );
      const requestedTemplateId = input.requestedTemplateId
        ? input.requestedTemplateId
        : input.mode === "EDIT" && input.editIntent === "DESIGN"
          ? null
          : preserveExistingVisual
            ? previousTemplateId
            : null;
      const requestedTemplate = requestedTemplateId
        ? templates.find(
            (template) =>
              template.id === requestedTemplateId &&
              supportsFormat(template, project.output_format, "INSTAGRAM") &&
              supportsTemplateAssetCount(template, selectedAssets.length),
          )
        : null;
      let selectedTemplate =
        requestedTemplate ??
        selectTemplate(templates, {
          category: templateCategoryForObjective(project.objective),
          assetCount: selectedAssets.length,
          tone: "EDITORIAL",
          format: project.output_format,
          platform: "INSTAGRAM",
          creativeFormat: creativeStrategy?.creativeFormat,
          recentTemplateIds:
            input.mode === "EDIT" &&
            input.editIntent === "DESIGN" &&
            previousTemplateId
              ? [previousTemplateId]
              : undefined,
        }).template;
      let onboardingTemplateFallback: string | null = null;
      if (!selectedTemplate && isFreeOnboardingPreview) {
        const fallback = selectOnboardingTypographyFallback(templates, {
          category: templateCategoryForObjective(project.objective),
          tone: "EDITORIAL",
          format: project.output_format,
          platform: "INSTAGRAM",
        });
        if (fallback.template) {
          selectedTemplate = fallback.template;
          selectedAssets = [];
          sourceAssetId = null;
          onboardingTemplateFallback = fallback.template.id;
        }
      }
      if (!selectedTemplate)
        throw new Error(
          "No qualified template supports this approved asset and output format.",
        );
      renderRecipeContext = {
        ...(productionSourceResolution
          ? {
              sourceResolution: sourceResolutionRenderMetadata(
                productionSourceResolution,
              ),
            }
          : {}),
        assetSelection: {
          selectedAssetId: sourceAssetId,
          fallback: assetResult.fallback,
          exclusionReasonCodes: assetResult.reasonCodes,
          selectionReasonCodes: assetResult.selectionReasonCodes,
          relevanceTags,
          requestedPostType: templateCategoryForObjective(project.objective),
        },
        ...(onboardingTemplateFallback
          ? {
              onboardingFallback: {
                type: "TYPOGRAPHY_TEMPLATE",
                templateId: onboardingTemplateFallback,
                reason: "NO_COMPATIBLE_ASSET_TEMPLATE",
              },
            }
          : {}),
        template: {
          id: selectedTemplate.id,
          version: selectedTemplate.version,
        },
      };
      const fittedCopy = await fitCopyToTemplate({
        template: selectedTemplate,
        copy: {
          headline: brief.headline,
          supportingText: brief.supportingCopy ?? undefined,
          cta: brief.callToAction,
        },
        rewrite: async (request) => ({
          headline: boundedCopy(
            brief.headline,
            request.constraints.headline.maxCharacters,
          ),
          supportingText: brief.supportingCopy
            ? boundedCopy(
                brief.supportingCopy,
                request.constraints.supportingText.maxCharacters,
              )
            : undefined,
          cta: boundedCopy(
            brief.callToAction,
            request.constraints.cta.maxCharacters,
          ),
          factReferences: [],
        }),
      });
      if (!fittedCopy.success)
        throw new Error(
          "The generated copy could not be fitted to the selected template.",
        );
      let logo: Buffer | undefined;
      if (brand.logo_asset_id) {
        const { data: logoAsset } = await admin
          .from("assets")
          .select("storage_path")
          .eq("id", brand.logo_asset_id)
          .eq("workspace_id", project.workspace_id)
          .maybeSingle();
        if (logoAsset?.storage_path)
          logo = await fetchAsset(logoAsset.storage_path);
      }
      const selectedAssetRecord = assetData.find(
        (asset) => asset.id === sourceAssetId,
      );
      if (sourceAssetId && !selectedAssetRecord?.storage_path)
        throw new Error(
          "The selected approved asset is unavailable in private storage.",
        );
      const imageBytes = selectedAssetRecord?.storage_path
        ? [await fetchAsset(selectedAssetRecord.storage_path)]
        : undefined;
      await admin
        .from("creative_projects")
        .update({ status: "RENDERING" })
        .eq("id", project.id);
      const v2 = await new SharpSvgTemplateRendererV2().render({
        template: selectedTemplate,
        copy: fittedCopy.copy,
        format: project.output_format,
        platform: "INSTAGRAM",
        brand: {
          name: brand.name,
          primaryColour: brand.primary_colour,
          accentColour: brand.accent_colour,
          backgroundColour: brand.dark_background_colour,
          foregroundColour: brand.light_background_colour,
        },
        ...(imageBytes ? { approvedImages: imageBytes } : {}),
        ...(selectedAssetRecord?.type === "SCREENSHOT"
          ? { imageFit: "contain" as const }
          : {}),
        ...(logo ? { logo } : {}),
      });
      templateQa = await runTemplateRenderQa({
        rendered: v2,
        template: selectedTemplate,
        brand: {
          name: brand.name,
          primaryColour: brand.primary_colour,
          accentColour: brand.accent_colour,
          backgroundColour: brand.dark_background_colour,
          foregroundColour: brand.light_background_colour,
        },
        workspaceId: project.workspace_id,
        brandId: brand.id,
        sourceAssets: selectedAssets,
      });
      if (!templateQa.passed) {
        console.warn("BrandForge template render QA failed", {
          projectId: project.id,
          jobId: job.id,
          issueCodes: templateQa.issues.map((issue) => issue.code),
        });
        try {
          await persistTemplateRenderQaResult({
            workspaceId: project.workspace_id,
            brandId: brand.id,
            projectId: project.id,
            generationJobId: job.id,
            result: templateQa,
          });
        } catch (qaPersistError) {
          console.error(
            "BrandForge could not persist failed template render QA",
            {
              projectId: project.id,
              jobId: job.id,
              message:
                qaPersistError instanceof Error
                  ? qaPersistError.message
                  : "Unknown persistence error",
            },
          );
        }
        throw new TemplateRenderQaError(templateQa);
      }
      rendered = v2;
      templateRenderMetadata = v2.metadata;
      imageProvider = "asset-first-template-pipeline";
      imageModel = "sharp-svg-v2";
    } else if (
      (input.mode === "EDIT" ||
        input.mode === "REGENERATE_COPY" ||
        input.mode === "RESTORE") &&
      previous?.source_image_asset_id
    ) {
      const { data: sourceAsset, error } = await admin
        .from("assets")
        .select("storage_path")
        .eq("id", previous.source_image_asset_id)
        .single();
      if (error) throw error;
      sourceAssetId = previous.source_image_asset_id;
      sourceImage = await fetchAsset(sourceAsset.storage_path);
    } else {
      await admin
        .from("creative_projects")
        .update({ status: "GENERATING_IMAGE" })
        .eq("id", project.id);
      const generated = await providers.image.generateImage({
        gpuContext: { workspaceId: project.workspace_id, brandId: project.brand_id, userId: input.userId },
        idempotencyKey: `creative:${job.id}:image`,
        brief,
        format: project.output_format,
        colours: [brand.primary_colour, brand.accent_colour],
      });
      imageProvider = generated.provider;
      imageModel = generated.model;
      sourceAssetId = randomUUID();
      const storage = new SupabaseAssetStorage();
      const stored = await storage.upload({
        workspaceId: project.workspace_id,
        projectId: project.id,
        assetId: sourceAssetId,
        kind: "generated",
        bytes: generated.bytes,
        mimeType: generated.mimeType,
        fileName: ".png",
      });
      const { error } = await admin.from("assets").insert({
        id: sourceAssetId,
        workspace_id: project.workspace_id,
        brand_id: brand.id,
        type: "GENERATED_IMAGE",
        source: "AI_GENERATED",
        storage_bucket: stored.bucket,
        storage_path: stored.path,
        mime_type: generated.mimeType,
        width: generated.width,
        height: generated.height,
        file_size_bytes: generated.bytes.byteLength,
        metadata: generated.metadata ?? {},
      });
      if (error) throw error;
      sourceImage = generated.bytes;
      renderRecipeContext = {
        assetSelection: {
          selectedAssetId: sourceAssetId,
          fallback: "NONE",
          selectionReasonCodes: ["AI_GENERATED_LEGACY"],
        },
        template: { id: brief.templateFamily, version: 1 },
      };
    }

    if (!templatePipelineEnabled) {
      await admin
        .from("creative_projects")
        .update({ status: "RENDERING" })
        .eq("id", project.id);
      let logo: Buffer | undefined;
      if (brand.logo_asset_id) {
        const { data: logoAsset } = await admin
          .from("assets")
          .select("storage_path")
          .eq("id", brand.logo_asset_id)
          .eq("workspace_id", project.workspace_id)
          .maybeSingle();
        if (logoAsset?.storage_path)
          logo = await fetchAsset(logoAsset.storage_path);
      }
      rendered = await new TemplateStaticCreativeRenderer().render({
        brand,
        brief,
        sourceImage,
        logo,
        outputFormat: project.output_format,
        options: {
          templateKey: brief.templateFamily,
          logoVisible: true,
          textAlignment: "left",
          focalPosition: "center",
        },
      });
    }

    // Content Quality Agent (CQA): inspect the final rendered creative before
    // showing it to the customer and auto-recover once if it is not publish-ready.
    const { reviewCreativeWithCqa } = await import("./content-quality-agent");
    const failedTemplateId = templateRenderMetadata?.templateId
      ? String(templateRenderMetadata.templateId)
      : null;
    const initialCqa = await reviewCreativeWithCqa({
      imageBytes: rendered.bytes,
      mimeType: rendered.mimeType,
      brandName: brand.name,
      platform: project.platform,
      headline: brief.headline,
      supportingCopy: brief.supportingCopy,
      caption: brief.caption,
      userRequest: project.offer ?? project.title,
      templateId: failedTemplateId,
      hadVisualAsset: Boolean(sourceImage || sourceAssetId),
    });
    let finalCqa = initialCqa;
    let cqaRetried = false;

    if (!initialCqa.passed) {
      console.warn("Content Quality Agent rejected initial creative render", {
        projectId: project.id,
        templateId: failedTemplateId,
        score: initialCqa.score,
        recommendedAction: initialCqa.recommendedAction,
        issues: initialCqa.issues,
      });
      try {
        const shouldGenerateAiVisual =
          (initialCqa.recommendedAction === "SWITCH_TO_AI_VISUAL" ||
            !sourceImage) &&
          !aiBackgroundDisallowed;

        let candidateRendered: typeof rendered | null = null;
        let candidateTemplateMeta = templateRenderMetadata;
        let candidateSourceAssetId = sourceAssetId;
        let candidateImageProvider = imageProvider;
        let candidateImageModel = imageModel;

        if (shouldGenerateAiVisual) {
          const recoveredBackground = await generateAndStoreSupportingBackground({
            workspaceId: project.workspace_id,
            brandId: brand.id,
            projectId: project.id,
            strategyId: persistedStrategy?.id,
            idempotencyKey: `${effectiveIdempotencyKey}:cqa-recovery-visual`,
            objective: project.objective,
            outputFormat: project.output_format,
            brand,
            settings: productionSettings,
            restrictions:
              creativeStrategy?.aiGeneration.restrictions ??
              nonFactualBackgroundRestrictions,
            imagePrompt: brief.imagePrompt,
            requestedImageModel: input.requestedImageModel,
          });
          candidateSourceAssetId = recoveredBackground.assetId;
          candidateImageProvider = recoveredBackground.generated.provider;
          candidateImageModel = recoveredBackground.generated.providerModel;
          const recoveredLayered = await renderLayeredHtmlProductionCreative({
            sourceImage: recoveredBackground.generated.imageBuffer,
            headline: brief.headline,
            supportingCopy: brief.supportingCopy,
            contentGoal: creativeStrategy?.contentGoal ?? "awareness",
            creativeFormat: "ai_supporting_visual",
            brand: {
              name: brand.name,
              primaryColour: brand.primary_colour,
              accentColour: brand.accent_colour,
              backgroundColour: brand.dark_background_colour,
              foregroundColour: brand.light_background_colour,
              detectedHeadingFont: brand.heading_font,
              detectedBodyFont: brand.body_font,
              visualStyle: brandVisualStyle,
              industry: brand.industry,
            },
            recentTemplateIds: [
              ...(failedTemplateId
                ? [failedTemplateId as HtmlSocialTemplateId]
                : []),
              ...productionRecentTemplateIds,
            ],
          });
          candidateRendered = recoveredLayered;
          candidateTemplateMeta = {
            ...recoveredLayered.metadata,
            visualSource: "cqa_recovered_ai_visual",
            visualProvider: recoveredBackground.generated.provider,
            visualModel: recoveredBackground.generated.providerModel,
          };
        } else if (project.output_format === "INSTAGRAM_PORTRAIT") {
          const recoveredLayered = await renderLayeredHtmlProductionCreative({
            sourceImage,
            headline: brief.headline,
            supportingCopy: brief.supportingCopy,
            contentGoal: creativeStrategy?.contentGoal ?? "awareness",
            creativeFormat: "typography",
            brand: {
              name: brand.name,
              primaryColour: brand.primary_colour,
              accentColour: brand.accent_colour,
              backgroundColour: brand.dark_background_colour,
              foregroundColour: brand.light_background_colour,
              detectedHeadingFont: brand.heading_font,
              detectedBodyFont: brand.body_font,
              visualStyle: brandVisualStyle,
              industry: brand.industry,
            },
            recentTemplateIds: [
              ...(failedTemplateId
                ? [failedTemplateId as HtmlSocialTemplateId]
                : []),
              ...productionRecentTemplateIds,
            ],
          });
          candidateRendered = recoveredLayered;
          candidateTemplateMeta = {
            ...recoveredLayered.metadata,
            visualSource: "cqa_recovered_template",
          };
        }

        if (candidateRendered) {
          cqaRetried = true;
          const secondCqa = await reviewCreativeWithCqa({
            imageBytes: candidateRendered.bytes,
            mimeType: candidateRendered.mimeType,
            brandName: brand.name,
            platform: project.platform,
            headline: brief.headline,
            supportingCopy: brief.supportingCopy,
            caption: brief.caption,
            userRequest: project.offer ?? project.title,
            templateId: candidateTemplateMeta?.templateId
              ? String(candidateTemplateMeta.templateId)
              : null,
            hadVisualAsset: Boolean(
              shouldGenerateAiVisual || sourceImage || candidateSourceAssetId,
            ),
          });
          if (secondCqa.passed || secondCqa.score >= initialCqa.score) {
            rendered = candidateRendered;
            templateRenderMetadata = candidateTemplateMeta;
            sourceAssetId = candidateSourceAssetId;
            imageProvider = candidateImageProvider;
            imageModel = candidateImageModel;
            finalCqa = secondCqa;
          }
        }
      } catch (cqaRecoveryError) {
        console.warn("Content Quality Agent recovery render failed", {
          projectId: project.id,
          reason:
            cqaRecoveryError instanceof Error
              ? cqaRecoveryError.message
              : "UNKNOWN",
        });
      }
    }

    const cqaReport = {
      ...finalCqa,
      retried: cqaRetried,
      ...(cqaRetried
        ? {
            initialScore: initialCqa.score,
            initialIssues: initialCqa.issues,
          }
        : {}),
    };
    if (
      productionSourceResolution &&
      persistedStrategy &&
      isCreativeSourceAuditEnabled()
    )
      await persistCreativeSourceResolution({
        workspaceId: project.workspace_id,
        brandId: brand.id,
        creativeStrategyId: persistedStrategy.id,
        resolution: productionSourceResolution,
        selectedSourceId: sourceAssetId,
        provider: imageProvider,
        providerModel: imageModel,
        generationId: job.id,
        metadata: {
          projectId: project.id,
          generationJobId: job.id,
          mode: input.mode,
        },
      });
    const sourceRecord = sourceAssetId
      ? productionAssetData?.find((asset) => asset.id === sourceAssetId)
      : null;
    const source = sourceRecord
      ? sourceRecord.source === "UPLOAD"
        ? "CUSTOMER_UPLOAD"
        : sourceRecord.source === "WEBSITE_IMPORT"
          ? "WEBSITE"
          : sourceRecord.source === "STOCK"
            ? "STOCK"
            : sourceRecord.source === "AI_GENERATED"
              ? "AI"
              : "WEBSITE"
      : aiGeneratedSourceAsset
        ? "AI"
        : undefined;
    const templateId = templateRenderMetadata?.templateId;
    const evidenceFreeFallback = Boolean(
      productionSourceResolution?.selectedSources[0]?.metadata?.decision ===
      "evidence_free_before_ai",
    );
    const provenance = createCreativeProvenance({
      presentationStrategy: evidenceFreeFallback
        ? "TYPOGRAPHY_TEMPLATE"
        : templateId
          ? "ORGANIC_TEMPLATE"
          : imageProvider === "structured-visual-v1"
            ? "TYPOGRAPHY_TEMPLATE"
            : sourceAssetId
              ? "PHOTO_ONLY"
              : "AI_FULL_VISUAL",
      creativeContext: "ORGANIC_SOCIAL",
      ...(source ? { assetSource: source } : {}),
      ...(sourceAssetId ? { assetIds: [sourceAssetId] } : {}),
      ...(templateId
        ? {
            templateProvider: "INTERNAL" as const,
            templateId: String(templateId),
          }
        : {}),
      ...(sourceAssetId && productionSourceResolution?.selectedSources[0]
        ? {
            resolverScore:
              productionSourceResolution.selectedSources[0].relevance,
          }
        : {}),
      aiUsed:
        source === "AI" ||
        imageProvider === "riverflow" ||
        imageProvider === "gemini" ||
        imageProvider === "openai",
      ...(source === "AI" ||
      imageProvider === "riverflow" ||
      imageProvider === "gemini" ||
      imageProvider === "openai"
        ? { aiProvider: imageProvider }
        : {}),
      ...(evidenceFreeFallback
        ? { fallbackReason: "evidence_free_before_ai" }
        : {}),
      cropMode: templateRenderMetadata?.focalPosition
        ? "TEMPLATE"
        : sourceAssetId
          ? "COVER"
          : undefined,
    });
    const renderRecipe = {
      schemaVersion: "render-recipe-v1",
      creativeBrief: brief,
      copy: {
        headline: brief.headline,
        supportingCopy: brief.supportingCopy,
        callToAction: brief.callToAction,
        caption: brief.caption,
        hashtags: brief.hashtags,
      },
      brandTokens: {
        name: brand.name,
        primaryColour: brand.primary_colour,
        accentColour: brand.accent_colour,
        backgroundColour: brand.dark_background_colour,
        foregroundColour: brand.light_background_colour,
      },
      crop: templateRenderMetadata?.focalPosition ?? { position: "center" },
      renderer: {
        version:
          templateRenderMetadata?.rendererVersion ??
          "legacy-static-renderer-v1",
        ...(templateRenderMetadata ? { metadata: templateRenderMetadata } : {}),
      },
      output: {
        format: project.output_format,
        width: rendered.width,
        height: rendered.height,
        mimeType: rendered.mimeType,
      },
      qa: templateQa
        ? {
            passed: templateQa.passed,
            score: templateQa.score,
            issues: templateQa.issues,
          }
        : null,
      edit: {
        mode: input.mode,
        intent: input.editIntent ?? null,
        parentVersionId: previous?.id ?? null,
      },
      provenance,
      ...renderRecipeContext,
    };
    const finalAssetId = randomUUID();
    const storage = new SupabaseAssetStorage();
    const finalStored = await storage.upload({
      workspaceId: project.workspace_id,
      projectId: project.id,
      assetId: finalAssetId,
      kind: "final",
      bytes: Buffer.from(rendered.bytes),
      mimeType: rendered.mimeType,
      fileName: ".png",
    });
    const { error: assetError } = await admin.from("assets").insert({
      id: finalAssetId,
      workspace_id: project.workspace_id,
      brand_id: brand.id,
      type: "FINAL_CREATIVE",
      source: "RENDERED",
      storage_bucket: finalStored.bucket,
      storage_path: finalStored.path,
      mime_type: rendered.mimeType,
      width: rendered.width,
      height: rendered.height,
      file_size_bytes: rendered.bytes.byteLength,
      metadata: {
        templateKey: brief.templateFamily,
        ...(templateRenderMetadata
          ? { templateRender: templateRenderMetadata }
          : {}),
        provenance,
        renderRecipe,
      },
    });
    if (assetError) throw assetError;

    const versionNumber =
      await new SupabaseCreativeRepository().nextVersionNumber(project.id);
    const { data: createdVersion, error: versionError } = await admin
      .from("creative_versions")
      .insert({
        project_id: project.id,
        version_number: versionNumber,
        change_type: input.mode,
        parent_version_id: previous?.id ?? null,
        headline: brief.headline,
        supporting_copy: brief.supportingCopy,
        call_to_action: brief.callToAction,
        caption: brief.caption,
        hashtags: brief.hashtags,
        creative_brief: brief,
        template_key: brief.templateFamily,
        render_options: {
          logoVisible: true,
          textAlignment: "left",
          focalPosition: "center",
          renderRecipe,
        },
        source_image_asset_id: sourceAssetId,
        source_asset_ids: sourceAssetId ? [sourceAssetId] : [],
        final_asset_id: finalAssetId,
        output_asset_ids: [finalAssetId],
        recipe_key: `${project.id}:${effectiveIdempotencyKey}`,
        generation_provider: imageProvider,
        text_model: getServerEnvironment().OPENAI_TEXT_MODEL,
        image_model: imageModel,
        image_prompt: brief.imagePrompt,
        generation_metadata: {
          idempotencyKey: effectiveIdempotencyKey,
          ...(templateRenderMetadata
            ? { templateRender: templateRenderMetadata }
            : {}),
          provenance,
          renderRecipe,
          cqa: cqaReport,
        },
        created_by_user_id: input.userId,
      })
      .select("id")
      .single();
    if (versionError) throw versionError;

    // Free onboarding should never end as an image-only experience. Preserve a
    // source asset and separate editable copy layers alongside the preview so
    // Create a layered editable document for every generated Instagram image post
    // so "Edit design" opens a real Fabric.js document with separate photo and text
    // layers (zero AI image-gen cost on future edits).
    if (
      project.creative_type === "IMAGE_POST" &&
      ["INSTAGRAM_PORTRAIT", "INSTAGRAM_SQUARE"].includes(project.output_format)
    ) {
      if (forcedStoredLayeredDocument) {
        try {
          const row = onboardingEditorDocumentRow({
            document: {
              ...forcedStoredLayeredDocument,
              baseCreativeVersionId: createdVersion.id,
              savedCreativeVersionId: createdVersion.id,
            },
          });
          if (row) {
            const { error: editorDocumentError } = await admin
              .from("editable_creative_documents")
              .insert(row);
            if (editorDocumentError) throw editorDocumentError;
          }
        } catch (error) {
          console.error("creative_editor_document_handoff_failed", {
            projectId: project.id,
            creativeVersionId: createdVersion.id,
            forcedStoredLayered: true,
            error,
          });
        }
      } else {
        const editorSource =
          aiGeneratedSourceAsset ??
          (sourceRecord &&
          typeof sourceRecord.width === "number" &&
          typeof sourceRecord.height === "number"
            ? {
                id: sourceRecord.id,
                width: sourceRecord.width,
                height: sourceRecord.height,
              }
            : undefined);
        if (editorSource) {
          try {
            const document = await createOnboardingEditorDocument({
              workspaceId: project.workspace_id,
              brandId: brand.id,
              projectId: project.id,
              creativeVersionId: createdVersion.id,
              createdBy: input.userId,
              outputFormat: project.output_format as OutputFormat,
              brief: {
                ...brief,
                headline: brief.headline?.trim() || project.title || brand.name,
                callToAction:
                  brief.callToAction?.trim() ||
                  brand.default_call_to_action?.trim() ||
                  "Learn more",
              },
              sourceAsset: editorSource,
              brand: {
                name: brand.name,
                primaryColour: brand.primary_colour,
                accentColour: brand.accent_colour,
                backgroundColour: brand.dark_background_colour,
                foregroundColour: brand.light_background_colour,
              },
            });
            const row = onboardingEditorDocumentRow({ document });
            if (row) {
              const { error: editorDocumentError } = await admin
                .from("editable_creative_documents")
                .insert(row);
              if (editorDocumentError) throw editorDocumentError;
            }
          } catch (error) {
            // A post should remain viewable even if the optional editor
            // handoff is unavailable. The error is intentionally loud in logs
            // so this never becomes a silent image-only regression.
            console.error("creative_editor_document_handoff_failed", {
              projectId: project.id,
              creativeVersionId: createdVersion.id,
              isFreeOnboardingPreview,
              error,
            });
          }
        }
      }
    }
    if (project.creative_type === "TIKTOK_SLIDESHOW")
      await produceInitialTikTokSlideshow({
        workspaceId: project.workspace_id,
        brand,
        projectId: project.id,
        creativeVersionId: createdVersion.id,
        creativeStrategyId: persistedStrategy?.id,
        brief,
        userId: input.userId,
        idempotencyKey: `${effectiveIdempotencyKey}:tiktok-slideshow`,
        visualPreferenceOverride:
          project.slideshow_visual_override ?? "workspace_default",
        templateId: input.requestedSlideshowTemplateId,
        visualMode: input.requestedSlideshowVisualMode,
      });
    else if (project.creative_type === "CAROUSEL")
      await persistCarouselSlides({
        workspaceId: project.workspace_id,
        brandId: brand.id,
        projectId: project.id,
        versionId: createdVersion.id,
        firstAssetId: finalAssetId,
        firstSourceAssetId: sourceAssetId,
        outputFormat: project.output_format as OutputFormat,
        brief,
        brand,
      });
    if (templateQa)
      await persistTemplateRenderQaResult({
        workspaceId: project.workspace_id,
        brandId: brand.id,
        creativeVersionId: createdVersion.id,
        projectId: project.id,
        generationJobId: job.id,
        result: templateQa,
      });
    const { data: testAttempt } = await admin
      .from("internal_test_attempts")
      .select("id,simulated_credit_estimate")
      .eq("project_id", project.id)
      .maybeSingle();
    if (testAttempt) {
      await admin
        .from("internal_test_attempts")
        .update({
          creative_version_id: createdVersion.id,
          asset_id: sourceAssetId,
          output_asset_id: finalAssetId,
          template_id: brief.templateFamily,
          generation_job_id: job.id,
          renderer_version: templateRenderMetadata
            ? "template-image-pipeline-v1"
            : "legacy",
          render_metadata: templateRenderMetadata ?? {},
          qa_result: templateQa ?? {},
          simulated_credit_final: testAttempt.simulated_credit_estimate,
        })
        .eq("id", testAttempt.id);
    }

    let socialPostId: string;
    let socialPostMetadata: Record<string, unknown> = {};
    if (input.campaignExecutionSlotId) {
      const forceCreativeApproval = Boolean(
        project.creative_type !== "IMAGE_POST" ||
        (creativeStrategy &&
          (evidenceRequirementForStrategy(creativeStrategy) !== "none" ||
            (["riverflow", "openai", "modal"].includes(imageProvider) &&
              productionSettings.ai_visual_mode !== "autopilot_allowed"))),
      );
      const result = await ensureCampaignSocialPostForVersion({
        slotId: input.campaignExecutionSlotId,
        projectId: project.id,
        versionId: createdVersion.id,
        caption: brief.caption,
        hashtags: brief.hashtags,
        userId: input.userId,
        forceApproval: forceCreativeApproval,
      });
      socialPostId = result.socialPostId;
    } else {
      const socialPost = await ensureSocialPostForVersion({
        workspaceId: project.workspace_id,
        projectId: project.id,
        versionId: createdVersion.id,
        caption: brief.caption,
        hashtags: brief.hashtags,
        userId: input.userId,
        forceApproval: Boolean(
          project.creative_type !== "IMAGE_POST" ||
          (creativeStrategy &&
            (evidenceRequirementForStrategy(creativeStrategy) !== "none" ||
              (["riverflow", "openai", "modal"].includes(imageProvider) &&
                productionSettings.ai_visual_mode !== "autopilot_allowed"))),
        ),
      });
      socialPostId = socialPost.id;
      socialPostMetadata =
        socialPost.metadata && typeof socialPost.metadata === "object"
          ? (socialPost.metadata as Record<string, unknown>)
          : {};
    }

    if (creativeStrategy && isCreativeHistoryEnabled()) {
      const assignment = creativeVarietyAssignmentFromInstructions(
        project.additional_instructions,
      );
      const structuredFormats: CreativeFormat[] = [
        "comparison",
        "before_after",
        "checklist",
        "process",
        "data_visual",
        "quote_proof",
      ];
      const platformOutputFormat =
        assignment?.platformOutputFormat ??
        (project.creative_type === "CAROUSEL"
          ? "instagram_carousel"
          : project.creative_type === "REEL"
            ? "reel"
            : project.creative_type === "TEXT_POST"
              ? "text_post"
              : "single_image");
      await persistCreativeHistory({
        workspaceId: project.workspace_id,
        brandId: brand.id,
        campaignId: project.campaign_id,
        weeklyPlanId:
          typeof socialPostMetadata.autopilotPlanId === "string"
            ? socialPostMetadata.autopilotPlanId
            : null,
        postId: socialPostId,
        record: {
          platform: String(project.platform ?? "INSTAGRAM"),
          platformOutputFormat,
          creativeFormat: creativeStrategy.creativeFormat,
          narrativeType: assignment?.narrativeType,
          templateFamily: brief.templateFamily,
          visualMode: ["riverflow", "openai"].includes(imageProvider)
            ? "ai_supporting_visual"
            : structuredFormats.includes(creativeStrategy.creativeFormat)
              ? "structured_visual"
              : creativeStrategy.creativeFormat === "typography"
                ? "typography"
                : "real_asset",
          primaryAssetId: sourceAssetId,
          assetIds: sourceAssetId ? [sourceAssetId] : [],
          visualSubject: creativeStrategy.visualSubject,
          contentPillar: creativeStrategy.contentPillar,
          hookStyle: assignment?.hookStyle,
          ctaType: assignment?.ctaType,
          usesAiVisual: ["riverflow", "openai"].includes(imageProvider),
          usesScreenshot: [
            "product_screenshot",
            "screenshot_walkthrough",
          ].includes(creativeStrategy.creativeFormat),
          usesWebsiteCapture:
            creativeStrategy.creativeFormat === "website_capture",
          usesStructuredVisual: structuredFormats.includes(
            creativeStrategy.creativeFormat,
          ),
          slideCount: project.creative_type === "CAROUSEL" ? 5 : null,
          slideSourceMix: productionSourceResolution
            ? {
                selectedTypes: productionSourceResolution.selectedSources.map(
                  (source) => source.type,
                ),
              }
            : null,
        },
      });
    }

    if (eventType && countsTowardDailyLimit)
      await admin.from("usage_events").insert({
        workspace_id: project.workspace_id,
        user_id: input.userId,
        project_id: project.id,
        event_type: eventType,
        provider: imageProvider,
        quantity: 1,
      });
    const requiresOnboardingPreviewWriteBack = /free onboarding preview/i.test(
      project.additional_instructions ?? "",
    );
    // A free onboarding preview is not finished until its final media and copy
    // are written to the preview item. Do this before marking the project READY
    // so a missing write-back cannot become a false-positive successful job.
    if (requiresOnboardingPreviewWriteBack) {
      const {
        requireOnboardingPreviewWriteBack,
        writeBackOnboardingPreviewItem,
      } = await import("@/lib/onboarding/preview-writeback");
      requireOnboardingPreviewWriteBack(
        await writeBackOnboardingPreviewItem(admin, {
          projectId: project.id,
          versionId: createdVersion.id,
          finalAssetId,
          headline: brief.headline,
          caption: brief.caption,
          cta: brief.callToAction,
          generationStatus: "MEDIA_READY",
        }),
        project.id,
      );
    }
    await admin
      .from("creative_projects")
      .update({ status: "READY" })
      .eq("id", project.id);
    if (project.campaign_id)
      await admin
        .from("campaign_items")
        .update({ status: "READY" })
        .eq("project_id", project.id);
    if (input.mode !== "INITIAL")
      await admin.from("brand_learning_events").insert({
        brand_id: brand.id,
        project_id: project.id,
        creative_version_id: createdVersion.id,
        event_type:
          input.mode === "EDIT" || input.mode === "RESTORE"
            ? "EDITED"
            : "REGENERATED",
        before_value: previous?.creative_brief ?? null,
        after_value: brief,
        metadata: { mode: input.mode },
        created_by_user_id: input.userId,
      });
    await admin.from("notifications").insert({
      workspace_id: project.workspace_id,
      user_id: input.userId,
      notification_type: "CREATIVE_READY",
      title: "Creative ready for review",
      message: project.title,
      action_url: `/app/projects/${project.id}`,
    });
    if (!input.existingJobId)
      await admin
        .from("generation_jobs")
        .update({ status: "SUCCEEDED", completed_at: new Date().toISOString() })
        .eq("id", job.id);
    return { versionNumber };
  } catch (error) {
    console.error("BrandForge generation failed", {
      projectId: project.id,
      jobId: job.id,
      error,
    });
    await admin
      .from("creative_projects")
      .update({ status: "FAILED" })
      .eq("id", project.id);
    try {
      const { writeBackOnboardingPreviewItem } =
        await import("@/lib/onboarding/preview-writeback");
      await writeBackOnboardingPreviewItem(admin, {
        projectId: project.id,
        generationStatus: "FAILED",
      });
    } catch {
      // best-effort
    }
    await admin
      .from("internal_test_attempts")
      .update({
        generation_job_id: job.id,
        fallback_path: "GENERATION_FAILED",
        qa_result: {
          errorCode: error instanceof Error ? error.name : "UNKNOWN",
        },
      })
      .eq("project_id", project.id);
    if (project.campaign_id)
      await admin
        .from("campaign_items")
        .update({ status: "FAILED" })
        .eq("project_id", project.id);
    if (input.campaignExecutionSlotId)
      await admin
        .from("campaign_execution_slots")
        .update({
          status: "FAILED",
          failure_code:
            error instanceof Error ? error.name : "GENERATION_FAILED",
        })
        .eq("id", input.campaignExecutionSlotId)
        .eq("project_id", project.id);
    if (!input.existingJobId)
      await admin
        .from("generation_jobs")
        .update({
          status: "FAILED",
          error_code: error instanceof Error ? error.name : "UNKNOWN",
          user_error_message:
            error instanceof Error
              ? error.message
              : "The creative could not be completed.",
          internal_error_message:
            error instanceof Error
              ? error.stack?.slice(0, 3000)
              : "Unknown error",
          completed_at: new Date().toISOString(),
        })
        .eq("id", job.id);
    throw error;
  }
}

export async function runCreativeGeneration(input: Parameters<typeof runCreativeGenerationInternal>[0]) {
  return withGpuUser(input.userId, () => runCreativeGenerationInternal(input));
}
