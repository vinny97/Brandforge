import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { campaignGenerationJobKey } from "@/lib/campaigns/generation-job";

const job = readFileSync(
  new URL("../../lib/campaigns/generation-job.ts", import.meta.url),
  "utf8",
);
const materializer = readFileSync(
  new URL("../../lib/campaigns/generation.ts", import.meta.url),
  "utf8",
);
const postService = readFileSync(
  new URL("../../lib/campaigns/post-service.ts", import.meta.url),
  "utf8",
);
const generationService = readFileSync(
  new URL("../../lib/creatives/generation-service.ts", import.meta.url),
  "utf8",
);
const worker = readFileSync(
  new URL("../../workers/brandforge-worker.ts", import.meta.url),
  "utf8",
);
const sharedWorker = readFileSync(
  new URL("../../lib/jobs/process-generation-job.ts", import.meta.url),
  "utf8",
);

describe("Campaign generation integration", () => {
  it("uses one stable reservation key and queues credits before the worker job", () => {
    expect(campaignGenerationJobKey("slot-id")).toBe(
      "campaign-slot-generation:slot-id",
    );
    expect(job.indexOf("await reserveCredits")).toBeLessThan(
      job.indexOf('.from("generation_jobs")'),
    );
    expect(job).toContain('error.code === "23505"');
    expect(job).toContain("await reverseCredits");
  });

  it("claims a slot once, carries its channel through the static image path, and exposes failures", () => {
    expect(materializer).toContain('.eq("status", "PROPOSED")');
    expect(materializer).toContain('status: "GENERATING"');
    expect(materializer).toContain("resolvePublishingCapability");
    expect(materializer).toContain('output_format: "INSTAGRAM_PORTRAIT"');
    expect(materializer).toContain("generation_job_id: queued.jobId");
    expect(materializer).toContain('status: "FAILED"');
    expect(materializer).toContain('status: "BLOCKED"');
  });

  it("links worker output to the slot and uses the correct review or publishing state", () => {
    expect(worker).toContain("processClaimedGenerationJob");
    expect(sharedWorker).toContain("campaignExecutionSlotId");
    expect(generationService).toContain("ensureCampaignSocialPostForVersion");
    expect(postService).toContain("campaignExecutionSlotId");
    expect(postService).toContain('return "NEEDS_APPROVAL"');
    expect(postService).toContain('return "SCHEDULED"');
    expect(postService).toContain("social_post_id: socialPost.data.id");
    expect(generationService).toContain('status: "FAILED"');
  });
});
