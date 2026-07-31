import "server-only";
import { randomUUID } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getServerEnvironment } from "@/lib/config/env";
import { BrandNotReadyError } from "@/lib/domain/errors";
import { generatedCreativeBriefSchema } from "@/lib/domain/schemas";
import type { GeneratedCreativeBrief } from "@/lib/domain/types";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createCreativeProviders } from "@/lib/ai/providers";
import { TemplateStaticCreativeRenderer } from "@/lib/rendering/renderer";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { SupabaseCreativeRepository } from "@/lib/repositories/supabase";
import { assertWithinGenerationLimit } from "@/lib/domain/policies";
import { ensureSocialPostForVersion } from "@/lib/content/post-service";
import { ensureCampaignSocialPostForVersion } from "@/lib/campaigns/post-service";
import { BrandService } from "@/lib/brand-knowledge/brand-service";
import {
  isBrandKnowledgeV2Enabled,
  isCreativeStrategyPipelineEnabled,
  isTemplateImagePipelineV1Enabled,
} from "@/lib/config/features";
import {
  generateCreativeStrategy,
  persistCreativeStrategy,
  summariseAvailableAssets,
  type CreativeFormat,
} from "@/lib/creatives/strategy";
import {
  selectAssetsForRequest,
  type AssetPolicyRecord,
} from "@/lib/assets/asset-policy";
import { internalTemplateDefinitions } from "@/lib/templates/internal-template-definitions";
import {
  qualifiedDefinitions,
  qualifyTemplateDefinitions,
} from "@/lib/templates/qualification";
import { selectTemplate } from "@/lib/templates/selection";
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

async function generateShadowCreativeStrategy(input: {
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
  const strategy = await generateCreativeStrategy({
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
    instructions: input.project.additional_instructions ?? undefined,
    brand: {
      name: input.brand.name,
      industry: input.brand.industry,
      description: input.brand.short_description,
      visualStyle: input.brand.visual_style,
    },
    availableAssets: summariseAvailableAssets(assets ?? []),
    recentFormats: (recent ?? [])
      .map((item) => item.creative_format)
      .filter((value): value is CreativeFormat => typeof value === "string"),
    aiVisualPolicy: {
      mode:
        process.env.AI_IMAGE_SUPPORTING_VISUALS_ENABLED === "true"
          ? "supporting_visuals_only"
          : "disabled",
      supportingVisualsEnabled:
        process.env.AI_IMAGE_SUPPORTING_VISUALS_ENABLED === "true",
      autopilotAllowed: process.env.AI_IMAGE_AUTOPILOT_ALLOWED === "true",
    },
  });
  return persistCreativeStrategy({
    workspaceId: input.project.workspace_id,
    brandId: input.project.brand_id,
    projectId: input.project.id,
    campaignId: input.project.campaign_id,
    strategy,
  });
}

export async function runCreativeGeneration(input: {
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
  if (!["REVIEW_REQUIRED", "COMPLETE"].includes(brand.onboarding_status))
    throw new BrandNotReadyError();
  const brandKnowledge = isBrandKnowledgeV2Enabled()
    ? await new BrandService(admin).getBrandKnowledge(brand.id)
    : undefined;

  const eventType =
    input.mode === "REGENERATE_COPY"
      ? "COPY_REGENERATION"
      : input.mode === "REGENERATE_VISUAL"
        ? "VISUAL_REGENERATION"
        : input.mode === "INITIAL" || input.mode === "REGENERATE_ALL"
          ? "FULL_GENERATION"
          : null;
  if (eventType) await enforceGenerationLimit(project.workspace_id, eventType);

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
        instructions: input.editInstructions,
      });
    else
      brief = await providers.intelligence.generateCreativeBrief({
        brand,
        brandKnowledge,
        objective: project.objective,
        offer: project.offer ?? project.title,
        audience: project.audience_override ?? undefined,
        additionalInstructions: project.additional_instructions ?? undefined,
      });

    // PR 1 intentionally does not affect source selection or rendering. It
    // captures the strategy alongside the existing output for safe comparison.
    if (isCreativeStrategyPipelineEnabled()) {
      try {
        await generateShadowCreativeStrategy({ project, brand });
      } catch (strategyError) {
        console.error("Creative strategy shadow generation failed", {
          projectId: project.id,
          jobId: job.id,
          message:
            strategyError instanceof Error
              ? strategyError.message
              : "Unknown strategy error",
        });
      }
    }

    let sourceAssetId: string | null;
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
    const templatePipelineEnabled = isTemplateImagePipelineV1Enabled();
    if (templatePipelineEnabled) {
      const [
        { data: assetData, error: assetsError },
        { data: brandProjects, error: brandProjectsError },
      ] = await Promise.all([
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
      if (assetsError) throw assetsError;
      if (brandProjectsError) throw brandProjectsError;
      const brandProjectIds = (brandProjects ?? []).map((item) => item.id);
      const { data: recentVersions, error: recentVersionsError } =
        brandProjectIds.length
          ? await admin
              .from("creative_versions")
              .select("source_image_asset_id")
              .in("project_id", brandProjectIds)
              .not("source_image_asset_id", "is", null)
              .order("created_at", { ascending: false })
              .limit(12)
          : { data: [], error: null };
      if (recentVersionsError) throw recentVersionsError;
      const relevanceTags = creativeRelevanceTags(project, brief);
      let assetResult = selectAssetsForRequest(
        (assetData ?? []) as AssetPolicyRecord[],
        {
          minimumWidth: 600,
          minimumHeight: 600,
          preferredAspectRatios: ["1:1", "4:5", "9:16"],
          allowedSourceTypes: [
            "CUSTOMER_UPLOAD",
            "WEBSITE",
            "BRAND_LIBRARY",
            "PRODUCT",
            "SCREENSHOT",
          ],
          requiredImageCount: 1,
          relevanceTags,
          requestedPostType: templateCategoryForObjective(project.objective),
          requireRelevantAsset: true,
          recentAssetIds: (recentVersions ?? [])
            .map((version) => version.source_image_asset_id)
            .filter((assetId): assetId is string => Boolean(assetId)),
        },
      );
      let selectedAssets = assetResult.assets;
      sourceAssetId = selectedAssets[0]?.id ?? null;
      const requestedSourceAsset = input.requestedSourceAssetId
        ? (assetData ?? []).find(
            (asset) => asset.id === input.requestedSourceAssetId,
          )
        : null;
      if (input.requestedSourceAssetId && !requestedSourceAsset)
        throw new Error("The selected image is not available for this brand.");
      if (requestedSourceAsset) {
        const requestedAssetCheck = selectAssetsForRequest(
          [requestedSourceAsset as AssetPolicyRecord],
          {
            minimumWidth: 600,
            minimumHeight: 600,
            preferredAspectRatios: ["1:1", "4:5", "9:16"],
            allowedSourceTypes: [
              "CUSTOMER_UPLOAD",
              "WEBSITE",
              "BRAND_LIBRARY",
              "PRODUCT",
              "SCREENSHOT",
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
          ? (assetData ?? []).find(
              (asset) => asset.id === previous.source_image_asset_id,
            )
          : null;
      if (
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
      const templates = qualifiedDefinitions(
        internalTemplateDefinitions,
        qualifyTemplateDefinitions(internalTemplateDefinitions),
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
      const selectedTemplate =
        requestedTemplate ??
        selectTemplate(templates, {
          category: templateCategoryForObjective(project.objective),
          assetCount: selectedAssets.length,
          tone: "EDITORIAL",
          format: project.output_format,
          platform: "INSTAGRAM",
          recentTemplateIds:
            input.mode === "EDIT" &&
            input.editIntent === "DESIGN" &&
            previousTemplateId
              ? [previousTemplateId]
              : undefined,
        }).template;
      if (!selectedTemplate)
        throw new Error(
          "No qualified template supports this approved asset and output format.",
        );
      renderRecipeContext = {
        assetSelection: {
          selectedAssetId: sourceAssetId,
          fallback: assetResult.fallback,
          exclusionReasonCodes: assetResult.reasonCodes,
          selectionReasonCodes: assetResult.selectionReasonCodes,
          relevanceTags,
          requestedPostType: templateCategoryForObjective(project.objective),
        },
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
      const selectedAssetRecord = (assetData ?? []).find(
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
          renderRecipe,
        },
        created_by_user_id: input.userId,
      })
      .select("id")
      .single();
    if (versionError) throw versionError;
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

    if (input.campaignExecutionSlotId) {
      await ensureCampaignSocialPostForVersion({
        slotId: input.campaignExecutionSlotId,
        projectId: project.id,
        versionId: createdVersion.id,
        caption: brief.caption,
        hashtags: brief.hashtags,
        userId: input.userId,
      });
    } else {
      await ensureSocialPostForVersion({
        workspaceId: project.workspace_id,
        projectId: project.id,
        versionId: createdVersion.id,
        caption: brief.caption,
        hashtags: brief.hashtags,
        userId: input.userId,
      });
    }

    if (eventType)
      await admin.from("usage_events").insert({
        workspace_id: project.workspace_id,
        user_id: input.userId,
        project_id: project.id,
        event_type: eventType,
        provider: imageProvider,
        quantity: 1,
      });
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
