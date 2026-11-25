import type { OutputFormat } from "@/lib/domain/types";
import type { SocialProvider } from "@/lib/social/capability-types";
import type {
  AssetPolicyRecord,
  AssetSelectionReasonCode,
} from "@/lib/assets/asset-policy";
import type { TypographySuitabilityResult } from "@/lib/creatives/strategy/typography-suitability";

import type { TemplateCopyInput } from "./copy-contract";
import type {
  CreativeTemplateDefinition,
  TemplateCategory,
  TemplateTone,
} from "./contract";
import {
  SharpSvgTemplateRendererV2,
  type TemplateBrandTokens,
  type TemplateRenderV2Result,
} from "./sharp-svg-renderer-v2";
import { selectTemplate, type TemplateSelectionReasonCode } from "./selection";
import {
  planTypographyFallback,
  type TypographyFallbackPlan,
} from "./typography-fallback";

export type ManualImageDraft = {
  topic: string;
  copy: TemplateCopyInput;
  template: CreativeTemplateDefinition | null;
  assetProposal: AssetPolicyRecord[];
  fallback: "NONE" | "USER_INPUT_REQUIRED" | "INTENTIONAL_TYPOGRAPHY";
  reasonCodes: Array<AssetSelectionReasonCode | TemplateSelectionReasonCode>;
};

export function createManualImageDraft(input: {
  topic: string;
  copy: TemplateCopyInput;
  templates: readonly CreativeTemplateDefinition[];
  selectedAssets: AssetPolicyRecord[];
  assetReasonCodes?: AssetSelectionReasonCode[];
  category: TemplateCategory;
  tone: TemplateTone;
  format: OutputFormat;
  platform: SocialProvider;
  recentTemplateIds?: string[];
  intentionalTypography?: {
    selectionReason:
      | "STRATEGY_SELECTED"
      | "USER_SELECTED"
      | "STRATEGIC_FALLBACK";
    suitability: TypographySuitabilityResult;
  };
}): ManualImageDraft {
  if (!input.topic.trim())
    throw new Error("Choose a topic before preparing an image.");
  if (!input.selectedAssets.length) {
    if (!input.intentionalTypography)
      return {
        topic: input.topic.trim(),
        copy: input.copy,
        template: null,
        assetProposal: [],
        fallback: "USER_INPUT_REQUIRED",
        reasonCodes: input.assetReasonCodes ?? ["NO_APPROVED_ASSETS"],
      };
    const fallback = planTypographyFallback({
      templates: input.templates,
      category: input.category,
      tone: input.tone,
      format: input.format,
      platform: input.platform,
      assetReasonCodes: input.assetReasonCodes,
      recentTemplateIds: input.recentTemplateIds,
      selectionReason: input.intentionalTypography.selectionReason,
      suitability: input.intentionalTypography.suitability,
    });
    return {
      topic: input.topic.trim(),
      copy: input.copy,
      template: fallback.template,
      assetProposal: [],
      fallback: "INTENTIONAL_TYPOGRAPHY",
      reasonCodes: [
        ...fallback.assetReasonCodes,
        ...fallback.selectionReasonCodes,
      ],
    };
  }
  const selection = selectTemplate(input.templates, {
    category: input.category,
    tone: input.tone,
    format: input.format,
    platform: input.platform,
    assetCount: input.selectedAssets.length,
    recentTemplateIds: input.recentTemplateIds,
  });
  if (!selection.template)
    return {
      topic: input.topic.trim(),
      copy: input.copy,
      template: null,
      assetProposal: input.selectedAssets,
      fallback: "USER_INPUT_REQUIRED",
      reasonCodes: selection.reasonCodes,
    };
  return {
    topic: input.topic.trim(),
    copy: input.copy,
    template: selection.template,
    assetProposal: input.selectedAssets,
    fallback: "NONE",
    reasonCodes: selection.reasonCodes,
  };
}

/** Finalisation receives byte buffers from a server-side storage read, never a client URL. */
export async function finaliseManualImageDraft(input: {
  draft: ManualImageDraft;
  format: OutputFormat;
  platform: SocialProvider;
  brand: TemplateBrandTokens;
  approvedImageBytes?: Uint8Array[];
  logo?: Uint8Array;
}): Promise<TemplateRenderV2Result> {
  if (!input.draft.template)
    throw new Error("No qualified template is available for this draft.");
  if (
    (input.approvedImageBytes?.length ?? 0) !== input.draft.assetProposal.length
  )
    throw new Error(
      "Final rendering must use exactly the approved assets in the proposal.",
    );
  return new SharpSvgTemplateRendererV2().render({
    template: input.draft.template,
    copy: input.draft.copy,
    format: input.format,
    platform: input.platform,
    brand: input.brand,
    ...(input.approvedImageBytes?.length
      ? { approvedImages: input.approvedImageBytes }
      : {}),
    ...(input.logo ? { logo: input.logo } : {}),
  });
}

export function reviseManualImageCopy(
  draft: ManualImageDraft,
  copy: TemplateCopyInput,
): ManualImageDraft {
  return { ...draft, copy };
}

export type { TypographyFallbackPlan };
