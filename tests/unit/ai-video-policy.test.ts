import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { creditCost } from "@/lib/billing/credit-costs";
import { getFormatCapability } from "@/lib/social/capabilities";

const root = resolve(process.cwd());

describe("AI video policy", () => {
  it("keeps the published credit menu explicit", () => {
    expect(creditCost("AI_VIDEO_STANDARD_CLIP")).toBe(10);
    expect(creditCost("AI_VIDEO_STANDARD_REEL")).toBe(20);
    expect(creditCost("AI_VIDEO_BETTER_CLIP")).toBe(20);
    expect(creditCost("AI_VIDEO_BETTER_REEL")).toBe(35);
  });

  it("does not make generated AI video an Autopilot Campaign format", () => {
    expect(getFormatCapability("INSTAGRAM", "GENERATED_AI_VIDEO")).toMatchObject({
      canPlan: false,
      allowsAutopilot: false,
    });
  });

  it("keeps provider model names off the customer video controls", async () => {
    const page = await readFile(
      resolve(root, "app/app/projects/[projectId]/page.tsx"),
      "utf8",
    );
    expect(page).toContain("Standard AI video");
    expect(page).toContain("Better quality");
    expect(page).not.toContain("gen4_turbo");
    expect(page).not.toContain("gen4.5");
  });
});
