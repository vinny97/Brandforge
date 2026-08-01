import type { OutputFormat } from "@/lib/domain/types";
import type { SocialProvider } from "@/lib/social/capability-types";

import type { AssetSelectionReasonCode } from "@/lib/assets/asset-policy";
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

export type TypographyFallbackPlan = {
  kind: "TYPOGRAPHY";
  selectionReason: "STRATEGY_SELECTED" | "USER_SELECTED" | "STRATEGIC_FALLBACK";
  suitability: TypographySuitabilityResult;
  template: CreativeTemplateDefinition | null;
  assetReasonCodes: AssetSelectionReasonCode[];
  selectionReasonCodes: TemplateSelectionReasonCode[];
};

export function planTypographyFallback(input: {
  templates: readonly CreativeTemplateDefinition[];
  category: TemplateCategory;
  tone: TemplateTone;
  format: OutputFormat;
  platform: SocialProvider;
  assetReasonCodes?: AssetSelectionReasonCode[];
  recentTemplateIds?: string[];
  selectionReason: "STRATEGY_SELECTED" | "USER_SELECTED" | "STRATEGIC_FALLBACK";
  suitability: TypographySuitabilityResult;
}): TypographyFallbackPlan {
  if (!input.suitability.suitable)
    throw new Error(
      `Typography is not strategically suitable: ${input.suitability.reason}.`,
    );
  const selection = selectTemplate(input.templates, {
    category: input.category,
    tone: input.tone,
    format: input.format,
    platform: input.platform,
    assetCount: 0,
    recentTemplateIds: input.recentTemplateIds,
  });
  return {
    kind: "TYPOGRAPHY",
    selectionReason: input.selectionReason,
    suitability: input.suitability,
    template: selection.template,
    assetReasonCodes: input.assetReasonCodes ?? ["NO_APPROVED_ASSETS"],
    selectionReasonCodes: selection.reasonCodes,
  };
}

export async function renderTypographyFallback(input: {
  plan: TypographyFallbackPlan;
  copy: TemplateCopyInput;
  format: OutputFormat;
  platform: SocialProvider;
  brand: TemplateBrandTokens;
  logo?: Uint8Array;
}): Promise<TemplateRenderV2Result> {
  if (!input.plan.template)
    throw new Error(
      "No qualified typography template is available for this format.",
    );
  return new SharpSvgTemplateRendererV2().render({
    template: input.plan.template,
    copy: input.copy,
    format: input.format,
    platform: input.platform,
    brand: input.brand,
    ...(input.logo ? { logo: input.logo } : {}),
  });
}
