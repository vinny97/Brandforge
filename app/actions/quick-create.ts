"use server";

import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { isInternalAdminEmail } from "@/lib/brandforge/page-context";
import { isInternalTestAdmin } from "@/lib/internal-testing/access";
import {
  isValidAdminImageModel,
  isValidAdminVideoModel,
} from "@/lib/quick-create/admin-models";
import { AssetSelectionService } from "@/lib/assets/asset-selection-service";
import { sourceTypeForAsset } from "@/lib/assets/asset-policy";
import {
  isQuickCreateFollowUpEnabled,
  isQuickCreateInlineMediaEnabled,
  isQuickCreateModalEnabled,
  isQuickCreateProposalEnabled,
  isQuickCreateResultsEnabled,
  isSlideshowPerPostVisualOverrideEnabled,
} from "@/lib/config/features";
import { scheduleProjectPostForUser } from "@/lib/content/manual-post-service";
import {
  confirmQuickCreateProposal,
  getQuickCreateGenerationStatus,
} from "@/lib/quick-create/generation-service";
import { createQuickCreateProposal } from "@/lib/quick-create/planning-service";
import { parseQuickCreateRevisionCommand } from "@/lib/quick-create/revision-command";
import { queueQuickCreateRevision } from "@/lib/quick-create/revision-service";
import { isQuickCreateCapabilityAvailable } from "@/lib/quick-create/rollout";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { TIKTOK_SLIDESHOW_VISUAL_MODES } from "@/lib/creatives/tiktok-slideshow/types";
import type {
  QuickCreateBrandIdentity,
  QuickCreateMediaAsset,
  QuickCreateMediaSource,
} from "@/components/quick-create/quick-create-types";

function profileImageUrl(metadata: unknown) {
  if (!metadata || typeof metadata !== "object") return undefined;
  const value = (metadata as Record<string, unknown>).profileImageUrl;
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol)
      ? url.toString()
      : undefined;
  } catch {
    return undefined;
  }
}

const mediaRequestSchema = z.object({
  workspaceId: z.string().uuid(),
  prompt: z.string().max(500).default(""),
  format: z
    .enum(["AUTO", "IMAGE", "CAROUSEL", "SLIDESHOW", "REEL", "UPLOAD_VIDEO"])
    .default("AUTO"),
});

const planRequestSchema = z.object({
  workspaceId: z.string().uuid(),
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
  platform: z.string().trim().min(2).max(40),
  format: z.enum([
    "AUTO",
    "IMAGE",
    "CAROUSEL",
    "SLIDESHOW",
    "REEL",
    "UPLOAD_VIDEO",
  ]),
  visualPreferenceOverride: z
    .enum(["workspace_default", "real_assets", "balanced", "general_images"])
    .default("workspace_default"),
  selectedAssetIds: z.array(z.string().uuid()).max(20),
  /** When true, plan three lightweight concepts (one render later). */
  compareThreeConcepts: z.boolean().optional().default(false),
  adminImageModel: z.string().max(120).optional(),
  adminVideoModel: z.string().max(120).optional(),
  context: z.object({
    campaignId: z.string().uuid().optional(),
    campaignItemId: z.string().uuid().optional(),
    ideaId: z.string().uuid().optional(),
    opportunityId: z.string().uuid().optional(),
    suggestedDate: z.string().datetime().optional(),
    productOrServiceId: z.string().uuid().optional(),
    creativePatternId: z.string().uuid().optional(),
    selectedConceptId: z.string().uuid().optional(),
    slideshowTemplateId: z.string().max(80).optional(),
    slideshowVisualMode: z.enum(TIKTOK_SLIDESHOW_VISUAL_MODES).optional(),
  }),
});

async function requireQuickCreateCapability(input: {
  userId: string;
  globallyEnabled: boolean;
  unavailableMessage: string;
  workspaceId?: string;
}) {
  const membership = await getCurrentWorkspace(input.userId);
  if (
    !membership ||
    (input.workspaceId && membership.workspace_id !== input.workspaceId)
  )
    throw new Error("This workspace is no longer available.");
  if (
    !(await isQuickCreateCapabilityAvailable(
      membership.workspace_id,
      input.globallyEnabled,
    ))
  )
    throw new Error(input.unavailableMessage);
  return membership;
}

const quickCreateEventSchema = z.object({
  workspaceId: z.string().uuid(),
  eventType: z.enum([
    "QUICK_CREATE_OPENED",
    "QUICK_CREATE_REOPENED",
    "QUICK_CREATE_CLOSED",
    "QUICK_CREATE_ABANDONED",
    "QUICK_CREATE_CONTINUED_IN_BACKGROUND",
    "QUICK_CREATE_UPLOAD_FAILED",
    "QUICK_CREATE_PLAN_FAILED",
    "QUICK_CREATE_GENERATION_FAILED",
    "QUICK_CREATE_RESULT_READY",
    "QUICK_CREATE_RECOMMENDATION_OVERRIDDEN",
    "QUICK_CREATE_COMPARE_THREE_REQUESTED",
    "QUICK_CREATE_CONCEPT_SELECTED",
  ]),
  metadata: z
    .record(
      z.string().max(60),
      z.union([
        z.string().max(120),
        z.number().finite(),
        z.boolean(),
        z.null(),
      ]),
    )
    .default({}),
});

export async function recordQuickCreateEvent(
  rawInput: z.input<typeof quickCreateEventSchema>,
) {
  const input = quickCreateEventSchema.parse(rawInput);
  const user = await requireUser();
  await requireQuickCreateCapability({
    userId: user.id,
    globallyEnabled: isQuickCreateModalEnabled(),
    unavailableMessage: "Quick Create is not enabled.",
    workspaceId: input.workspaceId,
  });
  const result = await createSupabaseAdminClient().from("usage_events").insert({
    workspace_id: input.workspaceId,
    user_id: user.id,
    event_type: input.eventType,
    quantity: 1,
    metadata: input.metadata,
  });
  if (result.error) throw result.error;
  return { recorded: true };
}

export async function planQuickCreate(
  rawInput: z.input<typeof planRequestSchema>,
) {
  const input = planRequestSchema.parse(rawInput);
  const user = await requireUser();
  await requireQuickCreateCapability({
    userId: user.id,
    globallyEnabled: isQuickCreateProposalEnabled(),
    unavailableMessage: "Quick Create planning is not enabled.",
    workspaceId: input.workspaceId,
  });
  const isAdmin =
    isInternalAdminEmail(user.email) || (await isInternalTestAdmin(user.id));
  const adminImageModel =
    isAdmin &&
    input.adminImageModel &&
    input.adminImageModel !== "auto" &&
    isValidAdminImageModel(input.adminImageModel)
      ? input.adminImageModel
      : undefined;
  const adminVideoModel =
    isAdmin &&
    input.adminVideoModel &&
    input.adminVideoModel !== "auto" &&
    isValidAdminVideoModel(input.adminVideoModel)
      ? input.adminVideoModel
      : undefined;
  const requestedOverride = isSlideshowPerPostVisualOverrideEnabled()
    ? input.visualPreferenceOverride
    : "workspace_default";
  const isTikTokSlideshow = input.format === "SLIDESHOW";
  const planningFormat:
    | "AUTO"
    | "IMAGE"
    | "CAROUSEL"
    | "REEL"
    | "UPLOAD_VIDEO" = input.format === "SLIDESHOW" ? "CAROUSEL" : input.format;
  const proposal = await createQuickCreateProposal({
    ...input,
    platform: isTikTokSlideshow ? "INSTAGRAM" : input.platform,
    format: planningFormat,
    userId: user.id,
  });
  const database = createSupabaseAdminClient();
  let updatedContext: Record<string, unknown> | undefined;
  if (adminImageModel || adminVideoModel) {
    const { data: existingProposal } = await database
      .from("quick_create_proposals")
      .select("context")
      .eq("id", proposal.id)
      .maybeSingle();
    const baseContext =
      existingProposal?.context && typeof existingProposal.context === "object"
        ? (existingProposal.context as Record<string, unknown>)
        : {};
    updatedContext = {
      ...baseContext,
      ...(adminImageModel ? { adminImageModel } : {}),
      ...(adminVideoModel ? { adminVideoModel } : {}),
    };
  }
  const { error } = await database
    .from("quick_create_proposals")
    .update({
      visual_preference_override: requestedOverride,
      ...(updatedContext ? { context: updatedContext } : {}),
      ...(isTikTokSlideshow
        ? {
            platform: "TIKTOK",
            requested_format: "SLIDESHOW",
            output_format: "INSTAGRAM_STORY",
          }
        : {}),
    })
    .eq("id", proposal.id)
    .eq("workspace_id", input.workspaceId)
    .eq("created_by_user_id", user.id);
  if (error) throw error;
  if (requestedOverride !== "workspace_default") {
    const event = await database.from("usage_events").insert({
      workspace_id: input.workspaceId,
      user_id: user.id,
      event_type: "slideshow.visual_preference_overridden",
      quantity: 1,
      metadata: {
        proposal_id: proposal.id,
        requested_preference: requestedOverride,
        format: input.format,
      },
    });
    if (event.error) throw event.error;
  }
  return isTikTokSlideshow
    ? {
        ...proposal,
        platform: "TIKTOK" as const,
        format: "SLIDESHOW" as const,
        outputFormat: "INSTAGRAM_STORY" as const,
        dimensions: { width: 1080, height: 1920 },
      }
    : proposal;
}

const generationStatusSchema = z.object({
  proposalId: z.string().uuid(),
  projectId: z.string().uuid(),
  generationJobId: z.string().uuid(),
});

export async function confirmQuickCreateGeneration(proposalId: string) {
  const id = z.string().uuid().parse(proposalId);
  const user = await requireUser();
  await requireQuickCreateCapability({
    userId: user.id,
    globallyEnabled: isQuickCreateResultsEnabled(),
    unavailableMessage: "Quick Create generation is not enabled.",
  });
  return confirmQuickCreateProposal({ proposalId: id, userId: user.id });
}

const selectConceptSchema = z.object({
  proposalId: z.string().uuid(),
  conceptId: z.string().uuid(),
});

/**
 * Persist the customer's concept choice before render (Compare 3).
 * Does not charge credits; only updates proposal context.
 */
export async function selectQuickCreateConcept(
  rawInput: z.input<typeof selectConceptSchema>,
) {
  const input = selectConceptSchema.parse(rawInput);
  const user = await requireUser();
  await requireQuickCreateCapability({
    userId: user.id,
    globallyEnabled: isQuickCreateProposalEnabled(),
    unavailableMessage: "Quick Create planning is not enabled.",
  });
  const database = createSupabaseAdminClient();
  const { data: proposal, error } = await database
    .from("quick_create_proposals")
    .select("id,workspace_id,created_by_user_id,context,creative_brief")
    .eq("id", input.proposalId)
    .eq("created_by_user_id", user.id)
    .maybeSingle();
  if (error) throw error;
  if (!proposal) throw new Error("That plan is no longer available.");

  const context =
    proposal.context && typeof proposal.context === "object"
      ? (proposal.context as Record<string, unknown>)
      : {};
  const concepts = Array.isArray(context.concepts) ? context.concepts : [];
  const selected = concepts.find(
    (item) =>
      item &&
      typeof item === "object" &&
      (item as { id?: unknown }).id === input.conceptId,
  ) as Record<string, unknown> | undefined;
  if (!selected) throw new Error("That creative direction is no longer available.");

  const brief =
    proposal.creative_brief && typeof proposal.creative_brief === "object"
      ? (proposal.creative_brief as Record<string, unknown>)
      : {};
  const nextBrief = {
    ...brief,
    visualConcept:
      typeof selected.angle === "string" ? selected.angle : brief.visualConcept,
    headline:
      typeof selected.hook === "string" ? selected.hook : brief.headline,
    callToAction:
      typeof selected.callToAction === "string"
        ? selected.callToAction
        : brief.callToAction,
  };

  const { error: updateError } = await database
    .from("quick_create_proposals")
    .update({
      creative_brief: nextBrief,
      context: {
        ...context,
        selectedConceptId: input.conceptId,
        conceptSelectionReason:
          Array.isArray(selected.fitReasons) && selected.fitReasons[0]
            ? selected.fitReasons[0]
            : context.conceptSelectionReason ?? null,
        customerSelectedConcept: true,
      },
    })
    .eq("id", proposal.id)
    .eq("created_by_user_id", user.id);
  if (updateError) throw updateError;

  try {
    await database.from("usage_events").insert({
      workspace_id: proposal.workspace_id,
      user_id: user.id,
      event_type: "QUICK_CREATE_CONCEPT_SELECTED",
      quantity: 1,
      metadata: {
        proposal_id: proposal.id,
        concept_id: input.conceptId,
        compare_three: Boolean(context.compareThreeConcepts),
      },
    });
  } catch {
    // analytics must never break selection
  }

  return { selectedConceptId: input.conceptId };
}

export async function pollQuickCreateGeneration(
  rawInput: z.input<typeof generationStatusSchema>,
) {
  const input = generationStatusSchema.parse(rawInput);
  const user = await requireUser();
  await requireQuickCreateCapability({
    userId: user.id,
    globallyEnabled: isQuickCreateResultsEnabled(),
    unavailableMessage: "Quick Create results are not enabled.",
  });
  return getQuickCreateGenerationStatus({ ...input, userId: user.id });
}

export async function scheduleQuickCreateResult(input: {
  projectId: string;
  scheduledFor: string;
}) {
  const parsed = z
    .object({
      projectId: z.string().uuid(),
      scheduledFor: z.string().min(10).max(40),
    })
    .parse(input);
  const user = await requireUser();
  await requireQuickCreateCapability({
    userId: user.id,
    globallyEnabled: isQuickCreateResultsEnabled(),
    unavailableMessage: "Quick Create results are not enabled.",
  });
  const scheduled = await scheduleProjectPostForUser({
    userId: user.id,
    projectId: parsed.projectId,
    scheduledFor: parsed.scheduledFor,
  });
  const event = await createSupabaseAdminClient()
    .from("usage_events")
    .insert({
      workspace_id: scheduled.workspaceId,
      user_id: user.id,
      project_id: parsed.projectId,
      event_type: "QUICK_CREATE_SCHEDULED",
      quantity: 1,
      metadata: { scheduled_for: scheduled.scheduledFor },
    });
  if (event.error) throw event.error;
  return scheduled;
}

export async function saveQuickCreateDraft(projectId: string) {
  const id = z.string().uuid().parse(projectId);
  const user = await requireUser();
  const membership = await requireQuickCreateCapability({
    userId: user.id,
    globallyEnabled: isQuickCreateResultsEnabled(),
    unavailableMessage: "Quick Create results are not enabled.",
  });
  const database = createSupabaseAdminClient();
  const { data: project, error } = await database
    .from("creative_projects")
    .select("id,workspace_id")
    .eq("id", id)
    .eq("workspace_id", membership.workspace_id)
    .maybeSingle();
  if (error) throw error;
  if (!project) throw new Error("This post is no longer available.");
  const event = await database.from("usage_events").insert({
    workspace_id: project.workspace_id,
    user_id: user.id,
    project_id: project.id,
    event_type: "QUICK_CREATE_SAVED",
    quantity: 1,
    metadata: {},
  });
  if (event.error) throw event.error;
  return { saved: true };
}

const revisionRequestSchema = z.object({
  proposalId: z.string().uuid(),
  projectId: z.string().uuid(),
  revision: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("REWRITE_COPY"),
      instructions: z.string().trim().min(3).max(300).optional(),
    }),
    z.object({
      kind: z.literal("CHANGE_IMAGE"),
      assetId: z.string().uuid(),
    }),
    z.object({ kind: z.literal("ANOTHER_DESIGN") }),
    z.object({
      kind: z.literal("CHANGE_CTA"),
      callToAction: z.string().trim().min(2).max(40),
    }),
    z.object({
      kind: z.literal("FOLLOW_UP"),
      command: z.string().trim().min(3).max(300),
      candidateAssetIds: z.array(z.string().uuid()).max(20),
    }),
  ]),
});

export async function reviseQuickCreateResult(
  rawInput: z.input<typeof revisionRequestSchema>,
) {
  const input = revisionRequestSchema.parse(rawInput);
  const user = await requireUser();
  await requireQuickCreateCapability({
    userId: user.id,
    globallyEnabled: isQuickCreateFollowUpEnabled(),
    unavailableMessage: "Quick Create revisions are not enabled.",
  });
  const revision =
    input.revision.kind === "FOLLOW_UP"
      ? parseQuickCreateRevisionCommand(
          input.revision.command,
          input.revision.candidateAssetIds,
        )
      : input.revision;
  return queueQuickCreateRevision({
    userId: user.id,
    proposalId: input.proposalId,
    projectId: input.projectId,
    revision,
  });
}

export async function loadQuickCreateMedia(input: {
  workspaceId: string;
  prompt?: string;
  format?:
    | "AUTO"
    | "IMAGE"
    | "CAROUSEL"
    | "SLIDESHOW"
    | "REEL"
    | "UPLOAD_VIDEO";
}) {
  const parsed = mediaRequestSchema.parse(input);
  const user = await requireUser();
  await requireQuickCreateCapability({
    userId: user.id,
    globallyEnabled: isQuickCreateInlineMediaEnabled(),
    unavailableMessage: "Quick Create media is not enabled.",
    workspaceId: parsed.workspaceId,
  });

  const database = createSupabaseAdminClient();
  const { data: brand, error: brandError } = await database
    .from("brands")
    .select("id,name")
    .eq("workspace_id", parsed.workspaceId)
    .in("onboarding_status", ["REVIEW_REQUIRED", "COMPLETE"])
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (brandError) throw brandError;
  if (!brand) return { assets: [], recommendedAssetIds: [] };

  const { data: instagram, error: instagramError } = await database
    .from("social_connections")
    .select("account_name,metadata")
    .eq("workspace_id", parsed.workspaceId)
    .eq("provider", "INSTAGRAM")
    .eq("status", "ACTIVE")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (instagramError) throw instagramError;
  const brandIdentity: QuickCreateBrandIdentity = {
    brandName: brand.name,
    instagramAccountName: instagram?.account_name ?? undefined,
    profileImageUrl: profileImageUrl(instagram?.metadata),
  };

  const service = new AssetSelectionService();
  const requestedFormat =
    parsed.format === "AUTO" ? "INSTAGRAM_PORTRAIT" : parsed.format;
  const [recommended, library] = await Promise.all([
    service.select({
      workspaceId: parsed.workspaceId,
      brandId: brand.id,
      requestedFormat,
      requiredImageCount: 8,
      preferredAspectRatios: ["1:1", "4:5", "9:16"],
      relevanceTags: parsed.prompt ? [parsed.prompt] : undefined,
      requireRelevantAsset: false,
    }),
    service.select({
      workspaceId: parsed.workspaceId,
      brandId: brand.id,
      requestedFormat,
      requiredImageCount: 50,
      preferredAspectRatios: [],
    }),
  ]);
  const ids = library.assets.map((asset) => asset.id);
  if (!ids.length)
    return { assets: [], recommendedAssetIds: [], brandIdentity };

  const { data: rows, error } = await database
    .from("assets")
    .select(
      "id,source,type,subject_tags,width,height,is_preferred,storage_bucket,storage_path",
    )
    .eq("workspace_id", parsed.workspaceId)
    .eq("brand_id", brand.id)
    .in("id", ids);
  if (error) throw error;
  const rowById = new Map((rows ?? []).map((row) => [row.id, row]));
  const assets = (
    await Promise.all(
      ids.map(async (id): Promise<QuickCreateMediaAsset | null> => {
        const row = rowById.get(id);
        if (
          !row?.storage_bucket ||
          !row.storage_path ||
          !row.width ||
          !row.height
        )
          return null;
        const { data } = await database.storage
          .from(row.storage_bucket)
          .createSignedUrl(row.storage_path, 900);
        if (!data?.signedUrl) return null;
        const policySource = sourceTypeForAsset({
          source: row.source,
          type: row.type,
        }) as QuickCreateMediaSource;
        return {
          id: row.id,
          label:
            row.subject_tags?.[0] ??
            (policySource === "CUSTOMER_UPLOAD"
              ? "Uploaded image"
              : policySource === "WEBSITE"
                ? "Website image"
                : "Brand image"),
          url: data.signedUrl,
          source: policySource,
          width: row.width,
          height: row.height,
          isPreferred: row.is_preferred,
        };
      }),
    )
  ).filter((asset): asset is QuickCreateMediaAsset => Boolean(asset));

  return {
    assets,
    recommendedAssetIds: recommended.assets.map((asset) => asset.id),
    brandIdentity,
  };
}
