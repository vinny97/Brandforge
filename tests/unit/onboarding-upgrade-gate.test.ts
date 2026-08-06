import { describe, expect, it } from "vitest";
import {
  canShowUpgradeMoment,
  isFallbackPreviewCopy,
} from "@/lib/onboarding/conversion/quality-gate";

describe("onboarding upgrade gate", () => {
  it("treats template Remitly-style captions as fallback copy", () => {
    expect(
      isFallbackPreviewCopy({
        headline: "A question for the people you serve",
        caption:
          "A question for the people you serve. Remitly and its work. Learn more.",
        cta: "Learn more",
      }),
    ).toBe(true);
  });

  it("requires three posts with media and non-fallback copy for upgrade", () => {
    const weak = canShowUpgradeMoment([
      {
        access_state: "FREE_PREVIEW",
        image_url: null,
        headline: "A question for the people you serve",
        caption: "Remitly and its work. Learn more.",
        cta: "Learn more",
      },
      {
        access_state: "FREE_PREVIEW",
        image_url: null,
        headline: "A timely reason to revisit",
        caption: "Remitly and its work.",
        cta: "Learn more",
      },
      {
        access_state: "FREE_PREVIEW",
        image_url: null,
        headline: "What to look for",
        caption: "Remitly and its work.",
        cta: "Learn more",
      },
    ]);
    expect(weak.ready).toBe(false);
    expect(weak.renderedCount).toBe(0);

    const ready = canShowUpgradeMoment([
      {
        access_state: "FREE_PREVIEW",
        image_url: "https://cdn.example/1.jpg",
        headline: "Send money home with confidence",
        caption:
          "Remitly helps families send money internationally with clear fees and tracking.",
        cta: "Send money",
        project_status: "READY",
      },
      {
        access_state: "FREE_PREVIEW",
        image_url: "https://cdn.example/2.jpg",
        headline: "Track every transfer",
        caption:
          "Real-time tracking so you know when money arrives for the people who count on you.",
        cta: "Open Remitly",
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
    expect(ready.ready).toBe(true);
    expect(ready.renderedCount).toBe(3);
  });
});
