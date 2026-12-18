import { describe, expect, it } from "vitest";
import {
  canShowUpgradeMoment,
  evaluateOnboardingPreviewQuality,
} from "@/lib/onboarding/conversion/quality-gate";

/**
 * Recovery / payment eligibility rules for free preview posts.
 * (Service-level retry logic is covered via integration; these tests lock the gate.)
 */
describe("onboarding preview recovery rules", () => {
  it("does not allow payment upgrade with 0–1 finished posts", () => {
    const zero = canShowUpgradeMoment([
      {
        access_state: "FREE_PREVIEW",
        image_url: null,
        headline: "A",
        caption: "B",
        project_status: "FAILED",
      },
    ]);
    expect(zero.ready).toBe(false);
    expect(zero.renderedCount).toBe(0);

    const one = canShowUpgradeMoment([
      {
        access_state: "FREE_PREVIEW",
        image_url: "https://cdn.example/1.jpg",
        headline: "Send money home with confidence",
        caption:
          "Remitly helps families send money internationally with clear fees.",
        cta: "Send money",
        project_status: "READY",
        generation_status: "MEDIA_READY",
      },
      {
        access_state: "FREE_PREVIEW",
        image_url: null,
        headline: "Failed second",
        caption: "Pending",
        project_status: "FAILED",
        generation_status: "FAILED",
      },
    ]);
    expect(one.ready).toBe(false);
    expect(one.renderedCount).toBe(1);
  });

  it("allows upgrade when the free-preview threshold of posts pass quality", () => {
    const two = canShowUpgradeMoment([
      {
        access_state: "FREE_PREVIEW",
        image_url: "https://cdn.example/1.jpg",
        headline: "Send money home with confidence",
        caption:
          "Remitly helps families send money internationally with clear fees.",
        cta: "Send money",
        project_status: "READY",
        generation_status: "MEDIA_READY",
      },
      {
        access_state: "FREE_PREVIEW",
        image_url: "https://cdn.example/2.jpg",
        headline: "Track every transfer",
        caption:
          "Real-time tracking so you know when money arrives for loved ones.",
        cta: "Open app",
        project_status: "READY",
        generation_status: "MEDIA_READY",
      },
      {
        access_state: "FREE_PREVIEW",
        image_url: "https://cdn.example/3.jpg",
        headline: "Fees you can see upfront",
        caption:
          "Transparent pricing means no surprises when you send money abroad.",
        cta: "See fees",
        project_status: "READY",
        generation_status: "MEDIA_READY",
      },
    ]);
    expect(two.ready).toBe(true);
    expect(two.renderedCount).toBe(3);
  });

  it("classifies failed project and missing media as non-pass", () => {
    const failed = evaluateOnboardingPreviewQuality({
      generatedPostId: "a",
      headline: "A solid brand headline here",
      caption: "A solid brand caption with enough detail for quality checks.",
      imageUrl: null,
      projectStatus: "FAILED",
    });
    expect(failed.result).not.toBe("PASS");
    expect(failed.hasBrokenMedia).toBe(true);
  });

  it("rejects generic seed copy even with a media URL", () => {
    const weak = evaluateOnboardingPreviewQuality({
      generatedPostId: "b",
      headline: "A question for the people you serve",
      caption: "Remitly and its work. Learn more.",
      cta: "Learn more",
      imageUrl: "https://cdn.example/x.jpg",
      projectStatus: "READY",
      generationStatus: "MEDIA_READY",
    });
    expect(weak.hasPlaceholderCopy).toBe(true);
    expect(weak.result).not.toBe("PASS");
  });
});
