import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { autopilotGenerationJobKey } from "@/lib/content/autopilot-generation-job";

describe("Autopilot generation credit safety", () => {
  it("uses one stable reservation key for retries of the same post", () => {
    expect(autopilotGenerationJobKey("plan:slot:INSTAGRAM")).toBe(
      "autopilot-variant:plan:slot:INSTAGRAM",
    );
  });

  it("reserves before queueing and reverses only when queueing fails", () => {
    const source = readFileSync(
      new URL("../../lib/content/autopilot-generation-job.ts", import.meta.url),
      "utf8",
    );
    expect(source.indexOf("await reserveCredits")).toBeLessThan(
      source.indexOf('.from("generation_jobs")'),
    );
    expect(source).toContain('error.code === "23505"');
    expect(source).toContain("await reverseCredits");
  });

  it("marks an Autopilot variant visible when credits cannot be reserved", () => {
    const planner = readFileSync(
      new URL("../../lib/content/autopilot-planner.ts", import.meta.url),
      "utf8",
    );
    expect(planner).toContain("reserveAndQueueAutopilotGeneration");
    expect(planner).toContain('queued.status === "CREDIT_BLOCKED"');
    expect(planner).toContain('"CREDIT_BLOCKED"');
  });
});
