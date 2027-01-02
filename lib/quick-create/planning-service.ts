import "server-only";

import { z } from "zod";

import {dnaToPrompt,emptyDNA} from "@/lib/creative-dna/schemas";
import { createCreativeProviders } from "@/lib/ai/providers";
import { AssetSelectionService } from "@/lib/assets/asset-selection-service";
import { creditCost } from "@/lib/billing/credit-costs";
import { getWorkspaceCreditBalance } from "@/lib/billing/credits";
import { BrandService } from "@/lib/brand-knowledge/brand-service";
import { isBrandKnowledgeV2Enabled } from "@/lib/config/features";
import { generatedCreativeBriefSchema } from "@/lib/domain/schemas";
import { outputDimensions, type OutputFormat } from "@/lib/domain/types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { TIKTOK_SLIDESHOW_VISUAL_MODES } from "@/lib/creatives/tiktok-slideshow/types";
import { productionTemplateDefinitions } from "@/lib/templates/production-template-definitions";
import {
  qualifiedDefinitions,
  qualifyTemplateDefinitions,
} from "@/lib/templates/qualification";
import { selectTemplate } from "@/lib/templates/selection";
import {
  categoryForPatternFamily,
  variationInstruction,
} from "@/lib/creative-intelligence/pattern-templates";
import { planManualGeneration } from "@/lib/content-generation";
import {
  isDeferredAiMediaGenerationEnabled,
  isManualCompareThreeConceptsEnabled,
  isManualConceptGenerationEnabled,
} from "@/lib/config/features";

const planInputSchema = z.object({
  workspaceId: z.string().uuid(),
  brandId: z.string().uuid().optional(),
  userId: z.string().uuid(),
  source: z.enum([
    "HEADER",
    "HOME",
    "CALENDAR",
    "POSTS",
    "IDEAS",
    "CAMPAIGN",
    "OPPORTUNITY",
    "CREATIVE_PATTERN",
    "STUDIO",
  ]),
  prompt: z.string().trim().min(3).max(500),
  platform: z.string().trim().min(2).max(40).default("INSTAGRAM"),
  format: z.enum([
    "AUTO",
    "IMAGE",
    "CAROUSEL",
    "SLIDESHOW",
    "REEL",
    "UPLOAD_VIDEO",
  ]),
  selectedAssetIds: z.array(z.string().uuid()).max(20).default([]),
  /** Optional Manual Create multi-concept comparison (lightweight, no triple render). */
  compareThreeConcepts: z.boolean().optional().default(false),
  context: z
    .object({
      campaignId: z.string().uuid().optional(),
      campaignItemId: z.string().uuid().optional(),
      ideaId: z.string().uuid().optional(),
      opportunityId: z.string().uuid().optional(),
      suggestedDate: z.string().datetime().optional(),
      productOrServiceId: z.string().uuid().optional(),
      creativePatternId: z.string().uuid().optional(),
      patternVariationAngle: z
        .enum(["education", "problem_solution", "proof_or_offer"])
        .optional(),
      selectedConceptId: z.string().uuid().optional(),
      slideshowTemplateId: z.string().max(80).optional(),
      slideshowVisualMode: z.enum(TIKTOK_SLIDESHOW_VISUAL_MODES).optional(),
    })
    .default({}),
});

function objectiveForPrompt(prompt: string) {
  const value = prompt.toLowerCase();
  if (/(book|booking|appointment|reserve)/.test(value))
    return "Increase bookings";
  if (/(offer|sale|discount|deal)/.test(value)) return "Promote an offer";
  if (/(launch|announce|new)/.test(value)) return "Announce something";
  if (/(lead|enquir|trial|demo)/.test(value)) return "Generate leads";
  if (/(sell|buy|shop|product)/.test(value)) return "Sell a product";
  if (/(tip|educat|guide|learn)/.test(value)) return "Educate customers";
  return "Build awareness";
}

function categoryForObjective(objective: string) {
  const value = objective.toLowerCase();
  if (/(offer|sale|discount|book)/.test(value)) return "OFFER" as const;
  if (/(educate|learn|tip)/.test(value)) return "EDUCATIONAL_TIP" as const;
  if (/(announce|launch)/.test(value)) return "ANNOUNCEMENT" as const;
  return "PRODUCT_SHOWCASE" as const;
}

function totalBalance(
  balance: Awaited<ReturnType<typeof getWorkspaceCreditBalance>>,
) {
  return (
    balance.monthly_credits_remaining + balance.purchased_credits_remaining
  );
}

export async function createQuickCreateProposal(
  rawInput: z.input<typeof planInputSchema>,
) {
  const input = planInputSchema.parse(rawInput);
  const normalizedPlatform =
    input.format === "SLIDESHOW" ? "TIKTOK" : input.platform.toUpperCase();
  if (!["INSTAGRAM", "TIKTOK"].includes(normalizedPlatform))
    throw new Error(
      "Quick Create currently supports Instagram and TikTok posts. Choose Instagram or TikTok to continue.",
    );
  const effectivePlatform = normalizedPlatform as "INSTAGRAM" | "TIKTOK";
  if (
    !["AUTO", "IMAGE", "CAROUSEL", "SLIDESHOW", "REEL"].includes(input.format)
  )
    throw new Error(
      "Upload a video is not available in Quick Create yet. Choose Auto, Image, Carousel, Slideshow or Reel.",
    );

  const database = createSupabaseAdminClient();
  const brandQuery = database
    .from("brands")
    .select("*")
    .eq("workspace_id", input.workspaceId)
    .in("onboarding_status", ["REVIEW_REQUIRED", "COMPLETE"])
    .order("updated_at", { ascending: false });
  if (input.brandId) brandQuery.eq("id", input.brandId);
  const { data: brand, error: brandError } = await brandQuery
    .limit(1)
    .maybeSingle();
  if (brandError) throw brandError;
  if (!brand)
    throw new Error("Finish setting up your brand before planning a post.");

  let prompt = input.prompt;
  let canonicalContext = input.context;
  let patternFamily: string | undefined;
  let patternFormat: string | undefined;
  if (input.source !== "CREATIVE_PATTERN" && input.context.creativePatternId)
    throw new Error(
      "Creative patterns must be started from approved inspiration.",
    );
  if (input.source === "CREATIVE_PATTERN") {
    if (!input.context.creativePatternId)
      throw new Error("Choose an approved inspiration pattern first.");
    const { data: match, error: matchError } = await database
      .from("pattern_matches")
      .select("creative_pattern_id")
      .eq("workspace_id", input.workspaceId)
      .eq("brand_id", brand.id)
      .eq("creative_pattern_id", input.context.creativePatternId)
      .maybeSingle();
    if (matchError) throw matchError;
    if (!match)
      throw new Error(
        "This inspiration pattern is not available for this brand.",
      );
    const { data: pattern, error: patternError } = await database
      .from("creative_patterns")
      .select(
        "id,name,description,hook_formula,narrative_structure,format,family",
      )
      .eq("id", match.creative_pattern_id)
      .eq("status", "APPROVED")
      .maybeSingle();
    if (patternError) throw patternError;
    if (!pattern)
      throw new Error("This inspiration pattern is no longer approved.");
    patternFamily = pattern.family ?? undefined;
    patternFormat = pattern.format ?? undefined;
    const angleInstruction = input.context.patternVariationAngle
      ? variationInstruction(input.context.patternVariationAngle)
      : "Produce one strong, original variation.";
    prompt = [
      `Create an original Instagram ${pattern.format === "CAROUSEL" ? "carousel" : "post"} using the approved ${pattern.name} pattern.`,
      `Structure only: ${pattern.description}`,
      `Hook approach: ${pattern.hook_formula}`,
      `Flow: ${(pattern.narrative_structure ?? []).join(" → ")}`,
      angleInstruction,
      "Use only this brand's facts, approved assets and visual identity. Do not reuse, mention or infer any competitor, source ad, distinctive source wording, claim, asset, colour system or composition.",
    ]
      .join("\n")
      .slice(0, 500);
    canonicalContext = {
      creativePatternId: pattern.id,
      patternVariationAngle: input.context.patternVariationAngle,
    };
  }
  if (input.source === "OPPORTUNITY") {
    if (!input.context.opportunityId)
      throw new Error("This recommendation is no longer available.");
    const { data: opportunity, error: opportunityError } = await database
      .from("opportunities")
      .select("id,title,summary,metadata,status,expires_at")
      .eq("id", input.context.opportunityId)
      .eq("brand_id", brand.id)
      .in("status", ["NEW", "VIEWED"])
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    if (opportunityError) throw opportunityError;
    if (!opportunity)
      throw new Error("This recommendation is no longer available.");
    const metadata = (opportunity.metadata ?? {}) as {
      reasons?: Array<{ label?: string }>;
      supports?: Array<{ id?: string; label?: string; type?: string }>;
      startsAt?: string;
    };
    const support = (metadata.supports ?? [])
      .map((item) => item.label)
      .filter((item): item is string => Boolean(item));
    const whyNow = (metadata.reasons ?? [])
      .map((item) => item.label)
      .filter((item): item is string => Boolean(item));
    prompt = [
      opportunity.title,
      opportunity.summary,
      whyNow.length ? `Why now: ${whyNow.join("; ")}` : "",
      support.length ? `Verified support: ${support.join("; ")}` : "",
    ]
      .filter(Boolean)
      .join("\n")
      .slice(0, 500);
    canonicalContext = {
      opportunityId: opportunity.id,
      suggestedDate: metadata.startsAt,
      productOrServiceId: (metadata.supports ?? []).find((item) =>
        ["PRODUCT", "SERVICE"].includes(item.type ?? ""),
      )?.id,
    };
  }

  const requestedEvent = await database.from("usage_events").insert({
    workspace_id: input.workspaceId,
    user_id: input.userId,
    event_type: "QUICK_CREATE_PLAN_REQUESTED",
    quantity: 1,
    metadata: {
      source: input.source,
      format: input.format,
      platform: input.platform,
      selected_asset_count: input.selectedAssetIds.length,
      opportunity_id: canonicalContext.opportunityId ?? null,
      creative_pattern_id: canonicalContext.creativePatternId ?? null,
    },
  });
  if (requestedEvent.error) throw requestedEvent.error;

  // Pattern-backed posts prefer the pattern format when the user left format on AUTO.
  // TikTok posts on AUTO default to native Photo Mode slideshows.
  const effectiveFormat =
    input.format === "AUTO" && effectivePlatform === "TIKTOK"
      ? ("SLIDESHOW" as const)
      : input.format === "AUTO" && patternFormat === "CAROUSEL"
        ? ("CAROUSEL" as const)
        : input.format === "AUTO" && patternFormat === "STATIC"
          ? ("IMAGE" as const)
          : input.format;
  const templateCategory = patternFamily
    ? categoryForPatternFamily(patternFamily)
    : categoryForObjective(objectiveForPrompt(prompt));
  const objective = patternFamily
    ? templateCategory === "OFFER"
      ? "Promote an offer"
      : templateCategory === "TESTIMONIAL"
        ? "Build awareness"
        : templateCategory === "LIST" || templateCategory === "EDUCATIONAL_TIP"
          ? "Educate customers"
          : objectiveForPrompt(prompt)
    : objectiveForPrompt(prompt);
  const [brandKnowledge, recentPostsResult] = await Promise.all([
    isBrandKnowledgeV2Enabled()
      ? new BrandService(database).getBrandKnowledge(brand.id)
      : Promise.resolve(undefined),
    database
      .from("social_posts")
      .select("caption")
      .eq("workspace_id", input.workspaceId)
      .order("updated_at", { ascending: false })
      .limit(8),
  ]);
  if (recentPostsResult.error) throw recentPostsResult.error;
  const recentCaptions = (recentPostsResult.data ?? [])
    .map((post) => post.caption?.trim())
    .filter((caption): caption is string => Boolean(caption))
    .map((caption) => caption.slice(0, 240));
  // Shared Manual Create strategy: optional three lightweight concepts.
  // Concepts never call image generation APIs (deferred AI media).
  const compareThree =
    Boolean(input.compareThreeConcepts) &&
    isManualCompareThreeConceptsEnabled();
  const manualPlan = isManualConceptGenerationEnabled()
    ? planManualGeneration({
        workspaceId: input.workspaceId,
        brandId: brand.id,
        userId: input.userId,
        prompt,
        platform: effectivePlatform,
        format: effectiveFormat,
        preferredAssetIds: input.selectedAssetIds,
        approvedAssetCount: input.selectedAssetIds.length,
        aiMediaAllowed: false,
        compareThreeConcepts: compareThree,
        recentTopics: recentCaptions,
        recentHooks: recentCaptions,
      })
    : null;
  const selectedConcept = manualPlan?.selected;
  const conceptInstructions = selectedConcept
    ? [
        `Selected concept angle: ${selectedConcept.angle}.`,
        `Hook direction: ${selectedConcept.hook}.`,
        `Summary: ${selectedConcept.summary}.`,
        `CTA direction: ${selectedConcept.callToAction}.`,
        selectedConcept.visualBrief.requiresAiGeneration &&
        isDeferredAiMediaGenerationEnabled()
          ? "AI media is deferred: plan copy first; generate supporting imagery only after this concept is confirmed for render."
          : "Prefer approved brand assets or template layouts over new AI imagery.",
      ].join(" ")
    : "";

  const brief = generatedCreativeBriefSchema.parse(
    await createCreativeProviders().intelligence.generateCreativeBrief({
      brand,
      brandKnowledge,
      objective,
      offer: prompt,
      additionalInstructions: [
        effectiveFormat === "SLIDESHOW" || effectivePlatform === "TIKTOK"
          ? "Write a punchy, scroll-stopping TikTok Photo Mode slideshow hook and natural caption. Keep the voice authentic and specific rather than corporate."
          : "Write a fresh Instagram caption for this exact post. Do not use an em dash. Keep the voice natural and specific rather than polished-but-generic.",
        recentCaptions.length
          ? `Avoid repeating wording or openings from these recent captions:\n${recentCaptions.map((caption, index) => `${index + 1}. ${caption}`).join("\n")}`
          : "",
        conceptInstructions,
        dnaToPrompt({...emptyDNA,...brand.creative_dna}),
        input.selectedAssetIds.length?"Keep the selected subject, packaging, labels and product colours intact. Direct the layout around the original photo.":"",
      ]
        .filter(Boolean)
        .join("\n\n"),
    }),
  );
  const outputFormat: OutputFormat =
    effectiveFormat === "REEL" || effectiveFormat === "SLIDESHOW"
      ? "INSTAGRAM_STORY"
      : "INSTAGRAM_PORTRAIT";
  const assetSelection = await new AssetSelectionService().select({
    workspaceId: input.workspaceId,
    brandId: brand.id,
    requestedFormat: outputFormat,
    requiredImageCount: 8,
    preferredAspectRatios: ["4:5", "1:1", "9:16"],
    relevanceTags: [prompt, brief.imageSubject, brief.visualConcept],
    requestedPostType: templateCategory,
    requireRelevantAsset: false,
  });
  const eligibleIds = new Set(assetSelection.assets.map((asset) => asset.id));
  const invalidSelected = input.selectedAssetIds.filter(
    (assetId) => !eligibleIds.has(assetId),
  );
  if (invalidSelected.length)
    throw new Error(
      "One of the selected images is no longer approved for this brand.",
    );
  const selectedAssetIds = (
    input.selectedAssetIds.length
      ? input.selectedAssetIds
      : assetSelection.assets.slice(0, 1).map((asset) => asset.id)
  ).slice(0, 1);

  const templates = qualifiedDefinitions(
    productionTemplateDefinitions,
    qualifyTemplateDefinitions(productionTemplateDefinitions),
  );
  const template = selectTemplate(templates, {
    category: templateCategory,
    // When no approved asset is available, generation uses the AI supporting
    // visual fallback. Plan an image-capable template rather than a text-only
    // layout so the proposal and final render stay aligned.
    assetCount: selectedAssetIds.length || 1,
    tone: "EDITORIAL",
    format: outputFormat,
    platform: "INSTAGRAM",
    ...(selectedAssetIds.length
      ? {}
      : { creativeFormat: "ai_supporting_visual" as const }),
  }).template;
  if (!template)
    throw new Error(
      "BrandForge could not find a qualified design for this plan. Try another image.",
    );

  const [{ data: settings, error: settingsError }, balance] = await Promise.all(
    [
      database
        .from("workspace_settings")
        .select("approval_required")
        .eq("workspace_id", input.workspaceId)
        .maybeSingle(),
      getWorkspaceCreditBalance(input.workspaceId),
    ],
  );
  if (settingsError) throw settingsError;
  const estimatedCredits =
    effectiveFormat === "CAROUSEL" || effectiveFormat === "SLIDESHOW"
      ? creditCost("CAROUSEL_GENERATION")
      : effectiveFormat === "REEL"
        ? creditCost("SINGLE_IMAGE_POST") + creditCost("AI_VIDEO_STANDARD_REEL")
        : creditCost("SINGLE_IMAGE_POST");
  const approvalRequired = settings?.approval_required ?? true;
  const { data: proposal, error: proposalError } = await database
    .from("quick_create_proposals")
    .insert({
      workspace_id: input.workspaceId,
      brand_id: brand.id,
      created_by_user_id: input.userId,
      source: input.source,
      prompt,
      platform: effectivePlatform,
      requested_format: effectiveFormat === "AUTO" ? "IMAGE" : effectiveFormat,
      output_format: outputFormat,
      selected_asset_ids: selectedAssetIds,
      recommended_asset_ids: assetSelection.assets.map((asset) => asset.id),
      creative_brief: brief,
      template_id: template.id,
      template_version: template.version,
      production_style: "BRANDFORGE_DESIGN",
      estimated_credits: estimatedCredits,
      approval_required: approvalRequired,
      context: {
        ...canonicalContext,
        ...(input.context.slideshowTemplateId
          ? { slideshowTemplateId: input.context.slideshowTemplateId }
          : {}),
        ...(input.context.slideshowVisualMode
          ? { slideshowVisualMode: input.context.slideshowVisualMode }
          : {}),
        contentGenerationMode: "MANUAL",
        compareThreeConcepts: compareThree,
        selectedConceptId: selectedConcept?.id ?? null,
        conceptSelectionReason: manualPlan?.selectionReason ?? null,
        deferredAiMedia: manualPlan?.deferredAiMedia ?? true,
        concepts: (manualPlan?.concepts ?? []).map((concept) => ({
          id: concept.id,
          conceptType: concept.conceptType,
          title: concept.title,
          hook: concept.hook,
          angle: concept.angle,
          summary: concept.summary,
          callToAction: concept.callToAction,
          mediaStrategy: concept.mediaStrategy,
          templateFamily: concept.templateFamily,
          requiredAssetRoles: concept.requiredAssetRoles,
          assignedAssetIds: concept.assignedAssetIds ?? [],
          estimatedCostClass: concept.estimatedCostClass,
          fitReasons: concept.fitReasons,
          totalScore: concept.totalScore,
          status: concept.status,
          requiresAiGeneration: concept.visualBrief.requiresAiGeneration,
          visualDirection: concept.visualDirection,
        })),
        adsumoConceptLayer: true,
      },
      creative_pattern_id: canonicalContext.creativePatternId ?? null,
    })
    .select("id,expires_at")
    .single();
  if (proposalError) throw proposalError;

  const completedEvent = await database.from("usage_events").insert({
    workspace_id: input.workspaceId,
    user_id: input.userId,
    event_type: "QUICK_CREATE_PLAN_COMPLETED",
    quantity: 1,
    metadata: {
      source: input.source,
      format: effectiveFormat === "AUTO" ? "IMAGE" : effectiveFormat,
      platform: effectivePlatform,
      selected_asset_count: selectedAssetIds.length,
      recommendation_accepted: input.format === "AUTO",
      estimated_credits: estimatedCredits,
      opportunity_id: canonicalContext.opportunityId ?? null,
      creative_pattern_id: canonicalContext.creativePatternId ?? null,
      compare_three_concepts: compareThree,
      concept_count: manualPlan?.concepts?.length ?? 0,
      selected_concept_id: selectedConcept?.id ?? null,
    },
  });
  if (completedEvent.error) throw completedEvent.error;

  // Best-effort concept analytics — never fail planning.
  if (manualPlan?.concepts?.length) {
    try {
      await database.from("usage_events").insert({
        workspace_id: input.workspaceId,
        user_id: input.userId,
        event_type: "CONTENT_CONCEPTS_GENERATED",
        quantity: manualPlan.concepts.length,
        metadata: {
          mode: "MANUAL",
          proposal_id: proposal.id,
          compare_three: compareThree,
          selected_concept_id: selectedConcept?.id ?? null,
        },
      });
    } catch {
      // ignore
    }
  }

  return {
    id: proposal.id,
    expiresAt: proposal.expires_at,
    interpretedGoal: brief.objective,
    platform: effectivePlatform,
    format: (effectiveFormat === "AUTO" ? "IMAGE" : effectiveFormat) as
      | "IMAGE"
      | "CAROUSEL"
      | "SLIDESHOW"
      | "REEL",
    outputFormat,
    dimensions: outputDimensions[outputFormat],
    selectedAssetIds,
    recommendedAssetIds: assetSelection.assets.map((asset) => asset.id),
    productionStyle: "BRANDFORGE_DESIGN" as const,
    creativeAngle: brief.visualConcept,
    headlineDirection: brief.headline,
    caption: brief.caption,
    callToAction: brief.callToAction,
    approvalRequired,
    estimatedCredits,
    currentBalance: totalBalance(balance),
    concepts: (manualPlan?.concepts ?? []).map((concept) => ({
      id: concept.id,
      conceptType: concept.conceptType,
      title: concept.title,
      hook: concept.hook,
      angle: concept.angle,
      summary: concept.summary,
      mediaStrategy: concept.mediaStrategy,
      templateFamily: concept.templateFamily,
      estimatedCostClass: concept.estimatedCostClass,
      fitReasons: concept.fitReasons,
      assignedAssetIds: concept.assignedAssetIds ?? [],
      recommended: concept.status === "SELECTED",
      requiresAiGeneration: concept.visualBrief.requiresAiGeneration,
      visualDirection: concept.visualDirection,
    })),
    compareThreeConcepts: compareThree,
    selectedConceptId: selectedConcept?.id ?? null,
    conceptSelectionReason: manualPlan?.selectionReason ?? null,
    missingMediaRecommendation: selectedAssetIds.length
      ? undefined
      : "A relevant business photo would make this post stronger. You can still continue with a branded text design.",
    warnings:
      totalBalance(balance) < estimatedCredits
        ? ["Your workspace needs more credits before this post can be created."]
        : [],
  };
}
