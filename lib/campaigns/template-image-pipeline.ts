import type { OutputFormat } from "@/lib/domain/types";
import type { SocialProvider } from "@/lib/social/capability-types";
import type { AssetPolicyRecord } from "@/lib/assets/asset-policy";
import type { TemplateCopyInput } from "@/lib/templates/copy-contract";
import type {
  CreativeTemplateDefinition,
  TemplateCategory,
  TemplateTone,
} from "@/lib/templates/contract";
import {
  createManualImageDraft,
  finaliseManualImageDraft,
  type ManualImageDraft,
} from "@/lib/templates/manual-image-flow";
import type {
  TemplateBrandTokens,
  TemplateRenderV2Result,
} from "@/lib/templates/sharp-svg-renderer-v2";

export type CampaignTemplateSlot = {
  id: string;
  campaignId: string;
  campaignItemId?: string | null;
  projectId?: string | null;
  provider: SocialProvider;
  format: OutputFormat;
  effectivePublishingMode: "DRAFT" | "REVIEW_REQUIRED" | "AUTO_PUBLISH";
  topic: string;
  hook?: string;
  copy?: string;
};

export type CampaignTemplateDraft = {
  slotId: string;
  campaignId: string;
  campaignItemId?: string | null;
  projectId?: string | null;
  approvalRequired: boolean;
  draft: ManualImageDraft;
};

export function campaignCategoryForTopic(topic: string): TemplateCategory {
  const value = topic.toLowerCase();
  if (/(offer|save|sale|discount|book now)/.test(value)) return "OFFER";
  if (/(tip|guide|how to|learn)/.test(value)) return "EDUCATIONAL_TIP";
  if (/(review|testimonial|customer|result)/.test(value)) return "TESTIMONIAL";
  if (/(founder|behind the scenes|our story)/.test(value))
    return "FOUNDER_INSIGHT";
  if (/(new|launch|introducing)/.test(value)) return "NEW_PRODUCT";
  return "PRODUCT_SHOWCASE";
}

export function createCampaignTemplateDraft(input: {
  slot: CampaignTemplateSlot;
  templates: readonly CreativeTemplateDefinition[];
  selectedAssets: AssetPolicyRecord[];
  copy?: TemplateCopyInput;
  tone?: TemplateTone;
  recentTemplateIds?: string[];
}): CampaignTemplateDraft {
  const topic = input.slot.topic.trim();
  const copy = input.copy ?? {
    headline: (input.slot.hook || topic).slice(0, 84),
    supportingText: input.slot.copy?.slice(0, 180),
    cta: "Learn more",
  };
  const draft = createManualImageDraft({
    topic,
    copy,
    templates: input.templates,
    selectedAssets: input.selectedAssets,
    category: campaignCategoryForTopic(topic),
    tone: input.tone ?? "EDITORIAL",
    format: input.slot.format,
    platform: input.slot.provider,
    recentTemplateIds: input.recentTemplateIds,
  });
  return {
    slotId: input.slot.id,
    campaignId: input.slot.campaignId,
    ...(input.slot.campaignItemId
      ? { campaignItemId: input.slot.campaignItemId }
      : {}),
    ...(input.slot.projectId ? { projectId: input.slot.projectId } : {}),
    approvalRequired:
      input.slot.effectivePublishingMode !== "AUTO_PUBLISH" ||
      draft.fallback === "USER_INPUT_REQUIRED",
    draft,
  };
}

export async function renderCampaignTemplateDraft(input: {
  campaignDraft: CampaignTemplateDraft;
  brand: TemplateBrandTokens;
  format: OutputFormat;
  platform: SocialProvider;
  approvedImageBytes?: Uint8Array[];
  logo?: Uint8Array;
}): Promise<TemplateRenderV2Result> {
  return finaliseManualImageDraft({
    draft: input.campaignDraft.draft,
    brand: input.brand,
    format: input.format,
    platform: input.platform,
    ...(input.approvedImageBytes
      ? { approvedImageBytes: input.approvedImageBytes }
      : {}),
    ...(input.logo ? { logo: input.logo } : {}),
  });
}
