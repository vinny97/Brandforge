import { describe, expect, it } from "vitest";
import {
  canAutopilotAiVisual,
  resolveCreativePipeline,
} from "@/lib/creatives/rollout";
describe("creative rollout", () =>
  it("keeps legacy available until a workspace opts in", () => {
    const settings = {
      creativeStrategyEnabled: false,
      creativeVarietyEnabled: false,
      aiVisualMode: "disabled" as const,
      legacyCreativePipelineEnabled: true,
    };
    expect(resolveCreativePipeline(settings)).toBe("legacy");
    expect(canAutopilotAiVisual(settings)).toBe(false);
  }));
