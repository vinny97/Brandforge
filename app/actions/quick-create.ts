"use server";

import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { AssetSelectionService } from "@/lib/assets/asset-selection-service";
import { sourceTypeForAsset } from "@/lib/assets/asset-policy";
import {
  isQuickCreateFollowUpEnabled,
  isQuickCreateProposalEnabled,
  isQuickCreateResultsEnabled,
} from "@/lib/config/features";
import { scheduleProjectPostForUser } from "@/lib/content/manual-post-service";
import {
  confirmQuickCreateProposal,
  getQuickCreateGenerationStatus,
} from "@/lib/quick-create/generation-service";
import { createQuickCreateProposal } from "@/lib/quick-create/planning-service";
import { parseQuickCreateRevisionCommand } from "@/lib/quick-create/revision-command";
import { queueQuickCreateRevision } from "@/lib/quick-create/revision-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type {
  QuickCreateMediaAsset,
  QuickCreateMediaSource,
} from "@/components/quick-create/quick-create-types";

const mediaRequestSchema = z.object({
  workspaceId: z.string().uuid(),
  prompt: z.string().max(500).default(""),
  format: z
    .enum(["AUTO", "IMAGE", "CAROUSEL", "REEL", "UPLOAD_VIDEO"])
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
  ]),
  prompt: z.string().trim().min(3).max(500),
  platform: z.string().trim().min(2).max(40),
  format: z.enum(["AUTO", "IMAGE", "CAROUSEL", "REEL", "UPLOAD_VIDEO"]),
  selectedAssetIds: z.array(z.string().uuid()).max(20),
  context: z.object({
    campaignId: z.string().uuid().optional(),
    campaignItemId: z.string().uuid().optional(),
    ideaId: z.string().uuid().optional(),
    opportunityId: z.string().uuid().optional(),
    suggestedDate: z.string().datetime().optional(),
    productOrServiceId: z.string().uuid().optional(),
  }),
});

export async function planQuickCreate(
  rawInput: z.input<typeof planRequestSchema>,
) {
  if (!isQuickCreateProposalEnabled())
    throw new Error("Quick Create planning is not enabled.");
  const input = planRequestSchema.parse(rawInput);
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership || membership.workspace_id !== input.workspaceId)
    throw new Error("This workspace is no longer available.");
  return createQuickCreateProposal({ ...input, userId: user.id });
}

const generationStatusSchema = z.object({
  proposalId: z.string().uuid(),
  projectId: z.string().uuid(),
  generationJobId: z.string().uuid(),
});

export async function confirmQuickCreateGeneration(proposalId: string) {
  if (!isQuickCreateResultsEnabled())
    throw new Error("Quick Create generation is not enabled.");
  const id = z.string().uuid().parse(proposalId);
  const user = await requireUser();
  return confirmQuickCreateProposal({ proposalId: id, userId: user.id });
}

export async function pollQuickCreateGeneration(
  rawInput: z.input<typeof generationStatusSchema>,
) {
  if (!isQuickCreateResultsEnabled())
    throw new Error("Quick Create results are not enabled.");
  const input = generationStatusSchema.parse(rawInput);
  const user = await requireUser();
  return getQuickCreateGenerationStatus({ ...input, userId: user.id });
}

export async function scheduleQuickCreateResult(input: {
  projectId: string;
  scheduledFor: string;
}) {
  if (!isQuickCreateResultsEnabled())
    throw new Error("Quick Create results are not enabled.");
  const parsed = z
    .object({
      projectId: z.string().uuid(),
      scheduledFor: z.string().min(10).max(40),
    })
    .parse(input);
  const user = await requireUser();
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
  if (!isQuickCreateResultsEnabled())
    throw new Error("Quick Create results are not enabled.");
  const id = z.string().uuid().parse(projectId);
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) throw new Error("This workspace is no longer available.");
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
  if (!isQuickCreateFollowUpEnabled())
    throw new Error("Quick Create revisions are not enabled.");
  const input = revisionRequestSchema.parse(rawInput);
  const user = await requireUser();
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
  format?: "AUTO" | "IMAGE" | "CAROUSEL" | "REEL" | "UPLOAD_VIDEO";
}) {
  const parsed = mediaRequestSchema.parse(input);
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership || membership.workspace_id !== parsed.workspaceId)
    throw new Error("This workspace is no longer available.");

  const database = createSupabaseAdminClient();
  const { data: brand, error: brandError } = await database
    .from("brands")
    .select("id")
    .eq("workspace_id", parsed.workspaceId)
    .in("onboarding_status", ["REVIEW_REQUIRED", "COMPLETE"])
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (brandError) throw brandError;
  if (!brand) return { assets: [], recommendedAssetIds: [] };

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
  if (!ids.length) return { assets: [], recommendedAssetIds: [] };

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
  };
}
