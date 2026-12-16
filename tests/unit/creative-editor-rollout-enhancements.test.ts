import { afterEach, describe, expect, it } from "vitest";

import {
  isCreativeEditorAiChatEnabled,
  isCreativeEditorAutosaveEnabled,
  isCreativeEditorDirectManipulationEnabled,
  isCreativeEditorLocalizedImageEditEnabled,
  isCreativeEditorSaveEnabled,
  isCreativeEditorVersionHistoryEnabled,
} from "@/lib/config/features";
import { resolveLocalCreativeEditorCommand } from "@/lib/creative-editor/chat-local";
import { layoutToEditableDocument } from "@/lib/creative-editor/document";
import { extractEditLearningSignals } from "@/lib/creative-editor/edit-learning";
import { evaluateCreativeEditorEligibility } from "@/lib/creative-editor/eligibility";
import { resolvePedestalTemplateLayout } from "@/lib/creative-editor/pedestal-resolver";

const IDS = {
  document: "90000000-0000-4000-8000-000000000001",
  workspace: "90000000-0000-4000-8000-000000000002",
  brand: "90000000-0000-4000-8000-000000000003",
  project: "90000000-0000-4000-8000-000000000004",
  version: "90000000-0000-4000-8000-000000000005",
  user: "90000000-0000-4000-8000-000000000006",
  product: "90000000-0000-4000-8000-000000000007",
  logo: "90000000-0000-4000-8000-000000000008",
};

async function buildSampleDocument(overrides?: {
  headline?: string;
  supportingText?: string;
  cta?: string;
}) {
  const layout = await resolvePedestalTemplateLayout({
    templateVersion: 2,
    format: "INSTAGRAM_PORTRAIT",
    platform: "INSTAGRAM",
    copy: {
      headline: overrides?.headline ?? "Heavenly cinnamon buns baked fresh! ✨",
      supportingText:
        overrides?.supportingText ?? "Warm from the oven every morning at £4.",
      cta: overrides?.cta ?? "Visit the bakery",
      factReferences: [],
    },
    selectedAsset: { id: IDS.product, width: 1280, height: 1280 },
    logoAsset: { id: IDS.logo, width: 260, height: 100 },
    brand: {
      name: "Oslo Bakehouse",
      primaryColour: "#9A422C",
      accentColour: "#D8A56D",
      backgroundColour: "#241A17",
      foregroundColour: "#FFF8F0",
    },
  });
  return layoutToEditableDocument({
    layout,
    id: IDS.document,
    workspaceId: IDS.workspace,
    brandId: IDS.brand,
    projectId: IDS.project,
    baseCreativeVersionId: IDS.version,
    savedCreativeVersionId: IDS.version,
    generatedDocumentId: IDS.document,
    createdBy: IDS.user,
    createdAt: "2026-12-16T10:00:00.000Z",
    status: "SAVED",
  });
}

describe("creative editor rollout enhancements", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("enables zero/low-cost editor sub-features when FEATURE_CREATIVE_EDITOR=true while keeping pixel inpainting opt-in", () => {
    process.env.FEATURE_CREATIVE_EDITOR = "true";
    delete process.env.FEATURE_CREATIVE_EDITOR_DIRECT_MANIPULATION;
    delete process.env.FEATURE_CREATIVE_EDITOR_AUTOSAVE;
    delete process.env.FEATURE_CREATIVE_EDITOR_SAVE;
    delete process.env.FEATURE_CREATIVE_EDITOR_AI_CHAT;
    delete process.env.FEATURE_CREATIVE_EDITOR_VERSION_HISTORY;
    delete process.env.FEATURE_CREATIVE_EDITOR_LOCALIZED_IMAGE_EDIT;

    expect(isCreativeEditorDirectManipulationEnabled()).toBe(true);
    expect(isCreativeEditorAutosaveEnabled()).toBe(true);
    expect(isCreativeEditorSaveEnabled()).toBe(true);
    expect(isCreativeEditorAiChatEnabled()).toBe(true);
    expect(isCreativeEditorVersionHistoryEnabled()).toBe(true);
    expect(isCreativeEditorLocalizedImageEditEnabled()).toBe(false);

    process.env.FEATURE_CREATIVE_EDITOR_AI_CHAT = "false";
    expect(isCreativeEditorAiChatEnabled()).toBe(false);
  });

  it("reflects aiChat and localizedImageEdit in eligibility capabilities", async () => {
    const doc = await buildSampleDocument();
    const eligibility = evaluateCreativeEditorEligibility({
      document: doc,
      referencedAssetIds: doc.sourceAssetIds,
      directManipulation: true,
      aiChat: true,
      localizedImageEdit: false,
    });
    expect(eligibility.eligible).toBe(true);
    expect(eligibility.capabilities.aiChat).toBe(true);
    expect(eligibility.capabilities.localizedImageEdit).toBe(false);
  });

  it("resolves corner placement, quoted text updates, and brand colour swaps locally at 0 credits", async () => {
    const doc = await buildSampleDocument();
    const headlineLayer = doc.layers.find((l) => l.semanticRole === "HEADLINE")!;
    const logoLayer = doc.layers.find(
      (l) => l.semanticRole === "LOGO" && l.type === "IMAGE",
    )!;

    const cornerRes = resolveLocalCreativeEditorCommand({
      instruction: "Move the logo to the bottom right corner",
      document: doc,
      selectedLayerId: null,
    });
    expect(cornerRes.kind).toBe("PLAN");
    if (cornerRes.kind === "PLAN") {
      expect(cornerRes.plan.estimatedCredits).toBe(0);
      expect(cornerRes.plan.operations).toEqual([
        expect.objectContaining({
          type: "MOVE_LAYER",
          layerId: logoLayer.id,
        }),
      ]);
    }

    const textRes = resolveLocalCreativeEditorCommand({
      instruction: 'Change headline to "Fresh sourdough daily"',
      document: doc,
      selectedLayerId: null,
    });
    expect(textRes.kind).toBe("PLAN");
    if (textRes.kind === "PLAN") {
      expect(textRes.plan.estimatedCredits).toBe(0);
      expect(textRes.plan.operations).toEqual([
        {
          type: "UPDATE_TEXT",
          layerId: headlineLayer.id,
          value: "Fresh sourdough daily",
        },
      ]);
    }

    const ctaLayer = doc.layers.find((l) => l.semanticRole === "CTA")!;
    const colourRes = resolveLocalCreativeEditorCommand({
      instruction: "Make cta white",
      document: doc,
      selectedLayerId: null,
    });
    expect(colourRes.kind).toBe("PLAN");
    if (colourRes.kind === "PLAN") {
      expect(colourRes.plan.estimatedCredits).toBe(0);
      expect(colourRes.plan.operations).toEqual([
        {
          type: "CHANGE_COLOUR_TOKEN",
          layerId: ctaLayer.id,
          target: "TEXT",
          colourToken: "fixed.white",
        },
      ]);
    }
  });

  it("extracts reusable brand signals from edit diffs and ignores one-off price edits", async () => {
    const before = await buildSampleDocument({
      headline: "Heavenly buns baked fresh each day! ✨",
      supportingText: "Warm from the oven every morning at £4.",
    });
    const afterReusable = structuredClone(before);
    const headlineLayer = afterReusable.layers.find(
      (l) => l.semanticRole === "HEADLINE",
    );
    if (headlineLayer?.type === "TEXT") {
      headlineLayer.text.value = "Fresh cinnamon buns";
    }

    const signals = extractEditLearningSignals({
      previousDocument: before,
      nextDocument: afterReusable,
    });
    const keys = signals.map((s) => s.key);
    expect(keys).toContain("avoid_emojis");
    expect(keys).toContain("avoid_exclamation_marks");
    expect(keys).toContain("avoid_word:heavenly");
    expect(keys).toContain("prefer_short_headlines");

    // One-off price change should produce no learned preference signals
    const afterPriceOnly = structuredClone(before);
    const bodyLayer = afterPriceOnly.layers.find(
      (l) => l.semanticRole === "BODY_TEXT",
    );
    if (bodyLayer?.type === "TEXT") {
      bodyLayer.text.value = "Warm from the oven every morning at £5.";
    }
    expect(
      extractEditLearningSignals({
        previousDocument: before,
        nextDocument: afterPriceOnly,
      }),
    ).toEqual([]);
  });
});
