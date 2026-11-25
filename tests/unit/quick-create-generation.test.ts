import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const quickGeneration = readFileSync(
  "lib/quick-create/generation-service.ts",
  "utf8",
);
const queue = readFileSync("lib/creatives/generation-queue.ts", "utf8");
const sharedWorker = readFileSync(
  "lib/jobs/process-generation-job.ts",
  "utf8",
);
const execution = readFileSync(
  "lib/content-generation/execution.ts",
  "utf8",
);
const generation = readFileSync("lib/creatives/generation-service.ts", "utf8");
const quickActions = readFileSync("app/actions/quick-create.ts", "utf8");
const postActions = readFileSync("app/actions/posts.ts", "utf8");
const scheduling = readFileSync("lib/content/manual-post-service.ts", "utf8");
const dialog = readFileSync(
  "components/quick-create/quick-create-dialog.tsx",
  "utf8",
);
const planning = readFileSync("lib/quick-create/planning-service.ts", "utf8");
const publisher = readFileSync("lib/social/instagram-publisher.ts", "utf8");
const composio = readFileSync("lib/social/composio.ts", "utf8");

describe("Quick Create Q4 generation and results", () => {
  it("reserves credits only when a confirmed proposal enters the real queue", () => {
    expect(quickGeneration).toContain("createGenerationExecution");
    expect(execution).toContain("enqueueCreativeGeneration");
    expect(quickGeneration).toContain('mode: "INITIAL"');
    expect(quickGeneration).toContain("editedBrief: brief");
    expect(quickGeneration).toContain("requestedTemplateId");
    expect(quickGeneration).toContain("requestedSourceAssetId");
    expect(queue).toContain("reserveCredits");
    expect(queue).toContain("creativeModeCreditAction");
    expect(queue).toContain("reverseCredits");
  });

  it("propagates approved plan inputs through the worker", () => {
    expect(sharedWorker).toContain("editIntent: payload.editIntent");
    expect(sharedWorker).toContain("requestedTemplateId: payload.requestedTemplateId");
    expect(sharedWorker).toContain(
      "requestedSourceAssetId: payload.requestedSourceAssetId",
    );
    expect(generation).toContain(
      '(input.mode === "EDIT" || input.mode === "INITIAL")',
    );
  });

  it("polls workspace-owned jobs and returns signed customer-safe results", () => {
    expect(quickGeneration).toContain("getQuickCreateGenerationStatus");
    expect(quickGeneration).toContain("requireWorkspaceAccess");
    expect(quickGeneration).toContain("createSignedUrl");
    expect(quickGeneration).toContain('status: "READY"');
    expect(quickGeneration).not.toContain("generation_provider");
    expect(quickGeneration).not.toContain("image_model");
  });

  it("reports terminal worker failures and records a customer notification", () => {
    expect(quickGeneration).toContain('if (job.status === "FAILED")');
    expect(quickGeneration).not.toContain(
      'job.status === "FAILED" || project.status === "FAILED"',
    );
    expect(sharedWorker).toContain("recordTerminalCreativeFailure");
    expect(sharedWorker).toContain('notification_type: "CREATIVE_FAILED"');
    expect(sharedWorker).toContain('title: "Your post needs attention"');
  });

  it("finalizes credits only after the job transition is confirmed", () => {
    expect(sharedWorker).toContain("completionRecorded");
    expect(sharedWorker.indexOf("if (!completionRecorded)")).toBeLessThan(
      sharedWorker.indexOf("await finalizeCredits(job.idempotency_key)"),
    );
  });

  it("reuses one scheduling service for project pages and Quick Create", () => {
    expect(postActions).toContain("scheduleProjectPostForUser");
    expect(quickActions).toContain("scheduleProjectPostForUser");
    expect(scheduling).toContain("ensureSocialPostForVersion");
    expect(scheduling).toContain("zonedDateTimeToUtc");
    expect(scheduling).toContain("approval_required");
  });

  it("keeps generation and result actions in the same dialog", () => {
    expect(dialog).toContain("Continue working");
    expect(dialog).toContain(
      "You don’t need to wait here. You can close this tab",
    );
    expect(dialog).toContain(
      "We’ll let you know in Notifications as soon as it’s ready.",
    );
    expect(dialog).toContain(
      'session.state === "GENERATING"\n                    ? onContinueInBackground',
    );
    expect(dialog).toContain("Your post is ready");
    expect(dialog).toContain("Use this post · Save draft");
    expect(dialog).toContain("Schedule this post");
    expect(dialog).toContain("Edit design");
    expect(dialog).toContain("session.brandIdentity?.brandName");
    expect(dialog).toContain("ConnectedAccountAvatar");
  });

  it("creates fresh human captions and avoids recent wording", () => {
    expect(planning).toContain('from("social_posts")');
    expect(planning).toContain("Avoid repeating wording or openings");
    expect(planning).toContain("Do not use an em dash");
  });

  it("creates real carousel slides and returns them to the master creator", () => {
    expect(planning).toContain('effectiveFormat === "CAROUSEL"');
    expect(planning).toContain('creditCost("CAROUSEL_GENERATION")');
    expect(generation).toContain("persistCarouselSlides");
    expect(generation).toContain('.from("carousel_slides")');
    expect(quickGeneration).toContain("carouselSlideUrls");
    expect(dialog).toContain("Previous carousel slide");
    expect(dialog).toContain("Carousel · 5 slides");
  });

  it("chains Reel creation through Runway and previews the finished video", () => {
    expect(planning).toContain('creditCost("AI_VIDEO_STANDARD_REEL")');
    expect(quickGeneration).toContain("createAiVideoJob");
    expect(quickGeneration).toContain('productType: "REEL"');
    expect(quickGeneration).toContain("quick-create-reel:");
    expect(dialog).toContain("session.result.videoUrl");
    expect(dialog).toContain("Reel · 9:16");
  });

  it("publishes completed carousels and Reels through Instagram containers", () => {
    expect(publisher).toContain("createInstagramCarouselContainer");
    expect(publisher).toContain("createInstagramReelContainer");
    expect(composio).toContain('media_type: "CAROUSEL"');
    expect(composio).toContain('media_type: "REELS"');
    expect(composio).toContain("waitForInstagramContainer");
  });
});
