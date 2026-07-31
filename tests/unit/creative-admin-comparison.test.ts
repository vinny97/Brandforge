import { describe, expect, it } from "vitest";
import { toComparisonRows } from "@/lib/creatives/admin-comparison";
describe("creative admin comparison", () =>
  it("keeps failure and provenance visible", () =>
    expect(
      toComparisonRows([
        {
          strategy: {
            creativeFormat: "ai_supporting_visual",
            contentGoal: "educate",
            confidence: 0.8,
          },
          provider: "riverflow",
          failureCode: "OPENROUTER_TIMEOUT",
        },
      ])[0],
    ).toMatchObject({
      status: "FAILED",
      provider: "riverflow",
      failureCode: "OPENROUTER_TIMEOUT",
    })));
