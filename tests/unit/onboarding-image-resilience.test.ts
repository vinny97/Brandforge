import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const readSource = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8");

describe("onboarding image generation resilience", () => {
  const completeAiPost = readSource("../../lib/onboarding/complete-ai-post.ts");

  it("retries through a second provider chain when the preferred route fails", () => {
    // The last resort must use qwen-image-3, whose chain starts with the
    // direct Qwen Cloud API (independent of OpenRouter).
    expect(completeAiPost).toContain("generateWithLastResort");
    expect(completeAiPost).toContain('modelKey: "qwen-image-3"');
    // Both the complete-post and clean-background paths are wrapped.
    expect(completeAiPost).toContain(
      "Onboarding image route failed; retrying through the last-resort provider chain",
    );
  });

  it("uses a reference-free prompt for the text-only last resort", () => {
    expect(completeAiPost).toContain("textOnlyPrompt");
    expect(completeAiPost).toContain("hasReferenceImage: false");
  });

  it("routes QA infrastructure failures through the renderer correction instead of failing the job", () => {
    expect(completeAiPost).toContain(
      "Onboarding visual QA unavailable; applying renderer correction",
    );
    // The QA catch must no longer rethrow non-quality errors.
    expect(completeAiPost).not.toMatch(/qaPassed = false;\s*review = error\.review;\s*}\s*else\s*{\s*throw error;/);
  });
});