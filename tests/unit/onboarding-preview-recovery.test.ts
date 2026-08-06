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
  it("does not allow payment upgrade with 0–2 finished posts", () => {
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

    const two = canShowUpgradeMoment([
      {
        access_state: "FREE_PREVIEW",
        image_url: "https://cdn.example/1.jpg",
        headline: "Send money home with confidence",
        caption:
          "Remitly helps families send money internationally with clear fees.",
        cta: "Send money",
        project_status: "READY",
      },
      {
        access_state: "FREE_PREVIEW",
        image_url: "https://cdn.example/2.jpg",
        headline: "Track every transfer",
        caption:
          "Real-time tracking so you know when money arrives for loved ones.",
        cta: "Open app",
        project_status: "READY",
      },
      {
        access_state: "FREE_PREVIEW",
        image_url: null,
        headline: "Failed third",
        caption: "Pending",
        project_status: "FAILED",
      },
    ]);
    expect(two.ready).toBe(false);
    expect(two.renderedCount).toBe(2);
  });

  it("allows upgrade only when three posts pass quality", () => {
    const three = canShowUpgradeMoment([
      {
        access_state: "FREE_PREVIEW",
        image_url: "https://cdn.example/1.jpg",
        headline: "Send money home with confidence",
        caption:
          "Remitly helps families send money internationally with clear fees.",
        cta: "Send money",
        project_status: "READY",
      },
      {
        access_state: "FREE_PREVIEW",
        image_url: "https://cdn.example/2.jpg",
        headline: "Track every transfer",
        caption:
          "Real-time tracking so you know when money arrives for loved ones.",
        cta: "Open app",
        project_status: "READY",
      },
      {
        access_state: "FREE_PREVIEW",
        image_url: "https://cdn.example/3.jpg",
        headline: "Great rates, no surprises",
        caption:
          "Compare delivery options and see the total cost before you send.",
        cta: "Get started",
        project_status: "READY",
      },
    ]);
    expect(three.ready).toBe(true);
    expect(three.renderedCount).toBe(3);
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

    const queued = evaluateOnboardingPreviewQuality({
      generatedPostId: "b",
      headline: "A solid brand headline here",
      caption: "A solid brand caption with enough detail for quality checks.",
      imageUrl: null,
      projectStatus: "QUEUED",
    });
    expect(queued.result).not.toBe("PASS");
  });

  it("retry mode selection: failed-only targets failures; all targets non-ready", () => {
    const free = [
      { id: "ready", state: "ready" as const },
      { id: "failed", state: "failed" as const },
      { id: "pending", state: "pending" as const },
    ];
    const readySet = new Set(
      free.filter((item) => item.state === "ready").map((item) => item.id),
    );
    const failedSet = new Set(
      free.filter((item) => item.state === "failed").map((item) => item.id),
    );

    const failedOnly =
      failedSet.size > 0
        ? free.filter((item) => failedSet.has(item.id))
        : free.filter((item) => !readySet.has(item.id));
    expect(failedOnly.map((item) => item.id)).toEqual(["failed"]);

    const allNonReady = free.filter((item) => !readySet.has(item.id));
    expect(allNonReady.map((item) => item.id)).toEqual(["failed", "pending"]);
  });
});
