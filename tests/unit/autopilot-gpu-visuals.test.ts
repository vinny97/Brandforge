import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { isAutopilotGpuVisualsEnabled } from "@/lib/config/features";

const readSource = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8");

describe("Autopilot batch GPU visuals", () => {
  const flag = "AUTOPILOT_GPU_VISUALS_V1";

  afterEach(() => {
    delete process.env[flag];
  });

  it("is opt-in via AUTOPILOT_GPU_VISUALS_V1", () => {
    delete process.env[flag];
    expect(isAutopilotGpuVisualsEnabled()).toBe(false);
    process.env[flag] = "false";
    expect(isAutopilotGpuVisualsEnabled()).toBe(false);
    process.env[flag] = "true";
    expect(isAutopilotGpuVisualsEnabled()).toBe(true);
  });

  it("planner gates on the flag and a configured GPU fleet", () => {
    const planner = readSource("../../lib/content/autopilot-planner.ts");
    expect(planner).toContain("isAutopilotGpuVisualsEnabled()");
    expect(planner).toContain('gpuConfigured("qwen-image-modal")');
    expect(planner).toContain('"ai-media:qwen-image-modal:modal"');
    // The batch override must never be reachable from user-facing input.
    expect(planner).not.toContain("requestedImageModel: input.");
  });

  it("planner keeps the no-AI-visuals instruction when GPU is unavailable", () => {
    const planner = readSource("../../lib/content/autopilot-planner.ts");
    expect(planner).toContain(
      "AI supporting visuals are disabled for this Autopilot slot",
    );
    expect(planner).toContain("autopilotVisualInstruction(gpuVisualsEnabled)");
  });

  it("queues the batch model override in the generation job payload", () => {
    const job = readSource("../../lib/content/autopilot-generation-job.ts");
    expect(job).toContain("requestedImageModel?: string;");
    expect(job).toContain("input.requestedImageModel");
  });

  it("falls back to the API chain when an override provider fails", () => {
    const generation = readSource("../../lib/creatives/generation-service.ts");
    expect(generation).toContain(
      "AI Media override failed; using the production image chain",
    );
    expect(generation).toContain("generated = undefined;");
    expect(generation).toContain("if (!generated) {");
    // GPU prompts are truncated to the deployed contract instead of failing.
    expect(generation).toContain("GPU_MODELS[modelKey].promptLimit");
  });

  it("treats GPU visuals like other AI visuals for review policy", () => {
    const generation = readSource("../../lib/creatives/generation-service.ts");
    expect(generation).toContain(
      '["riverflow", "openai", "modal"].includes(imageProvider)',
    );
  });
});