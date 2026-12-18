import { describe, expect, it } from "vitest";
import {
  getOnboardingStepMeta,
  PREPAY_PROGRESS,
  POSTPAY_PROGRESS,
  shellMaxWidthClass,
} from "@/lib/onboarding/shell-config";

describe("onboarding shell config", () => {
  it("maps pre-pay steps to progress indices in order", () => {
    expect(getOnboardingStepMeta("workspace").progressIndex).toBe(0);
    expect(getOnboardingStepMeta("review").progressIndex).toBe(1);
    expect(getOnboardingStepMeta("intelligence").progressIndex).toBe(1);
    expect(getOnboardingStepMeta("intelligence").width).toBe("review");
    expect(getOnboardingStepMeta("intelligence").hideHeader).toBe(true);
    expect(getOnboardingStepMeta("photos").progressIndex).toBe(2);
    expect(getOnboardingStepMeta("preferences").progressIndex).toBe(3);
    expect(getOnboardingStepMeta("creating").progressIndex).toBe(4);
    expect(getOnboardingStepMeta("preview").progressIndex).toBe(5);
    expect(PREPAY_PROGRESS).toHaveLength(6);
  });

  it("maps post-pay steps separately", () => {
    expect(getOnboardingStepMeta("channels").phase).toBe("postpay");
    expect(getOnboardingStepMeta("mode").phase).toBe("postpay");
    expect(getOnboardingStepMeta("channels").progressIndex).toBe(0);
    expect(getOnboardingStepMeta("mode").progressIndex).toBe(1);
    expect(POSTPAY_PROGRESS).toHaveLength(3);
  });

  it("uses wider max width for preview", () => {
    expect(shellMaxWidthClass("preview")).toContain("70rem");
    expect(shellMaxWidthClass("form")).toContain("40rem");
  });
});
