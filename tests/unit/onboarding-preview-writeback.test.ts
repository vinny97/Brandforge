import { describe, expect, it } from "vitest";
import {
  buildPreviewWriteBackPatch,
  OnboardingPreviewWriteBackError,
  preferFinalPreviewCopy,
  previewLoadingLabel,
  requireOnboardingPreviewWriteBack,
} from "@/lib/onboarding/preview-writeback";
import {
  canShowUpgradeMoment,
  evaluateOnboardingPreviewQuality,
  isFallbackPreviewCopy,
} from "@/lib/onboarding/conversion/quality-gate";
import { isBrandReadyForContentPreview } from "@/lib/business-research/synthesis";
import { previewVisualVarietyForModel } from "@/lib/onboarding/preview-visual-variety";

describe("preview write-back payload", () => {
  it("rejects a successful render when its preview write-back did not persist", () => {
    expect(() =>
      requireOnboardingPreviewWriteBack({ updated: false }, "project-123"),
    ).toThrow(OnboardingPreviewWriteBackError);
  });

  it("accepts a persisted preview write-back", () => {
    expect(
      requireOnboardingPreviewWriteBack(
        { updated: true, previewItemId: "preview-123" },
        "project-123",
      ),
    ).toEqual({ updated: true, previewItemId: "preview-123" });
  });

  it("writes final copy, asset and MEDIA_READY on success", () => {
    expect(
      buildPreviewWriteBackPatch({
        projectId: "p1",
        versionId: "v1",
        finalAssetId: "a1",
        headline: "Send money home with confidence",
        caption: "Remitly helps families transfer internationally.",
        cta: "Send money",
        generationStatus: "MEDIA_READY",
      }),
    ).toEqual({
      headline: "Send money home with confidence",
      caption: "Remitly helps families transfer internationally.",
      cta: "Send money",
      creative_version_id: "v1",
      rendered_media_id: "a1",
      asset_id: "a1",
      generation_status: "MEDIA_READY",
    });
  });

  it("marks FAILED without inventing copy", () => {
    expect(
      buildPreviewWriteBackPatch({
        projectId: "p1",
        generationStatus: "FAILED",
      }),
    ).toEqual({ generation_status: "FAILED" });
  });

  it("prefers final creative version over seed copy", () => {
    const preferred = preferFinalPreviewCopy({
      generationStatus: "MEDIA_READY",
      itemHeadline: "A question for the people you serve",
      itemCaption: "Remitly and its work. Learn more.",
      itemCta: "Learn more",
      versionHeadline: "Send money home with confidence",
      versionCaption: "Clear fees and tracking for every transfer.",
      versionCta: "Send money",
    });
    expect(preferred.isFinal).toBe(true);
    expect(preferred.headline).toBe("Send money home with confidence");
    expect(preferred.caption).toMatch(/Clear fees/);
    expect(isFallbackPreviewCopy(preferred)).toBe(false);
  });

  it("keeps seed copy only before generation finishes", () => {
    const preferred = preferFinalPreviewCopy({
      generationStatus: "PLANNED",
      itemHeadline: "A question for the people you serve",
      itemCaption: "Remitly and its work.",
      itemCta: "Learn more",
    });
    expect(preferred.isFinal).toBe(false);
    expect(preferred.headline).toMatch(/people you serve/);
  });
});

describe("quality gate on final creative", () => {
  it("fails seed-only cards with no media", () => {
    const report = evaluateOnboardingPreviewQuality({
      generatedPostId: "i1",
      headline: "A question for the people you serve",
      caption: "Remitly and its work. Learn more.",
      cta: "Learn more",
      imageUrl: null,
      projectStatus: "QUEUED",
      generationStatus: "PLANNED",
    });
    expect(report.result).not.toBe("PASS");
    expect(report.hasBrokenMedia).toBe(true);
    expect(report.hasPlaceholderCopy).toBe(true);
  });

  it("passes after final image + generated copy hydration", () => {
    const report = evaluateOnboardingPreviewQuality({
      generatedPostId: "i1",
      headline: "Send money home with confidence",
      caption:
        "Remitly helps families send money internationally with clear fees.",
      cta: "Send money",
      imageUrl: "https://cdn.example/final.png",
      projectStatus: "READY",
      generationStatus: "MEDIA_READY",
      hasFinalCreativeCopy: true,
      finalAssetId: "asset-1",
      businessName: "Remitly",
    });
    expect(report.result).toBe("PASS");
    expect(report.hasBrokenMedia).toBe(false);
    expect(report.hasPlaceholderCopy).toBe(false);
  });

  it("does not pass completed job with missing final asset", () => {
    const report = evaluateOnboardingPreviewQuality({
      generatedPostId: "i1",
      headline: "Send money home with confidence",
      caption: "Remitly helps families send money internationally.",
      cta: "Send money",
      imageUrl: null,
      projectStatus: "READY",
      generationStatus: "MEDIA_READY",
      finalAssetId: null,
      businessName: "Remitly",
    });
    expect(report.hasBrokenMedia).toBe(true);
    expect(report.result).not.toBe("PASS");
  });

  it("reaches 3 of 3 after final creative hydration", () => {
    const gate = canShowUpgradeMoment([
      {
        access_state: "FREE_PREVIEW",
        image_url: "https://cdn.example/1.jpg",
        headline: "Send money home with confidence",
        caption: "Remitly helps families transfer with clear fees.",
        cta: "Send money",
        project_status: "READY",
        generation_status: "MEDIA_READY",
        is_final_copy: true,
      },
      {
        access_state: "FREE_PREVIEW",
        image_url: "https://cdn.example/2.jpg",
        headline: "Track every transfer",
        caption: "Know when money arrives for people who count on you.",
        cta: "Open Remitly",
        project_status: "READY",
        generation_status: "MEDIA_READY",
        is_final_copy: true,
      },
      {
        access_state: "FREE_PREVIEW",
        image_url: "https://cdn.example/3.jpg",
        headline: "Compare fees before you send",
        caption: "See the full cost up front so there are never surprises.",
        cta: "Start sending",
        project_status: "READY",
        generation_status: "MEDIA_READY",
        is_final_copy: true,
      },
    ]);
    expect(gate.ready).toBe(true);
    expect(gate.renderedCount).toBe(3);
  });

  it("queued project with no version is not ready", () => {
    const gate = canShowUpgradeMoment([
      {
        access_state: "FREE_PREVIEW",
        image_url: null,
        headline: "Seed headline",
        caption: "Seed caption that is longer than forty characters here.",
        cta: "Learn more",
        project_status: "QUEUED",
        generation_status: "PLANNED",
      },
    ]);
    expect(gate.renderedCount).toBe(0);
  });

  it("failed project with no version is not ready", () => {
    const gate = canShowUpgradeMoment([
      {
        access_state: "FREE_PREVIEW",
        image_url: null,
        headline: "Anything",
        caption: "Anything long enough to not look empty on its own here.",
        cta: "Try again",
        project_status: "FAILED",
        generation_status: "FAILED",
      },
    ]);
    expect(gate.renderedCount).toBe(0);
    expect(gate.ready).toBe(false);
  });
});

describe("loading labels", () => {
  it("uses customer-facing slot-specific loading copy", () => {
    expect(
      previewLoadingLabel({
        visualTreatmentLabel: "Real product screenshot",
      }),
    ).toMatch(/product screenshot/i);
    expect(
      previewLoadingLabel({ format: "CAROUSEL", contentPillar: "Educational tip" }),
    ).toMatch(/carousel/i);
    expect(
      previewLoadingLabel({ format: "IMAGE_POST", contentPillar: "Comparison" }),
    ).toMatch(/strongest angle|benefit|brand style/i);
    expect(
      previewLoadingLabel({ format: "IMAGE_POST", generationStatus: "RENDERING" }),
    ).toMatch(/designing/i);
  });
});

describe("brand readiness hardens weak profiles", () => {
  it("blocks Remitly-style fallback profile from preview creation", () => {
    expect(
      isBrandReadyForContentPreview({
        name: "Remitly",
        shortDescription: "Remitly and its work",
        targetAudience: "the people you serve",
        industry: "Financial Services",
        offerings: ["Get paid from clients around the world"],
      }).ready,
    ).toBe(false);
  });

  it("blocks missing audience", () => {
    expect(
      isBrandReadyForContentPreview({
        name: "Pulseboard",
        shortDescription:
          "Pulseboard is a campaign workspace for lean marketing teams.",
        targetAudience: null,
        industry: "SaaS",
        offerings: ["Campaign workspace"],
      }).ready,
    ).toBe(false);
  });

  it("allows a complete brand profile", () => {
    expect(
      isBrandReadyForContentPreview({
        name: "Treat Street",
        shortDescription:
          "Treat Street is a dessert shop known for waffles and crepes.",
        targetAudience: "local dessert fans",
        industry: "Restaurant",
        offerings: ["Waffles", "Crepes"],
      }).ready,
    ).toBe(true);
  });
});

describe("missing-asset soft fallbacks still apply", () => {
  it("SaaS without screenshot falls back safely", () => {
    const slots = previewVisualVarietyForModel("saas", {
      hasScreenshot: false,
      hasAnyApprovedAsset: false,
    });
    expect(slots[0]?.creativeFormat).toBe("process");
    expect(slots[0]?.allowAiBackground).toBe(false);
    expect(new Set(slots.map((s) => s.creativeFormat)).size).toBe(3);
  });
});
