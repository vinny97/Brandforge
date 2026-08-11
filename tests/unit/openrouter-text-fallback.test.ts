import { describe, expect, it } from "vitest";
import {
  DEFAULT_OPENROUTER_CREATIVE_BRIEF_FALLBACK_MODEL,
  DEFAULT_OPENROUTER_LUNA_MODEL,
  DEFAULT_OPENROUTER_TEXT_MODEL,
  shouldFallbackToOpenRouterText,
} from "@/lib/ai/openrouter-text-client";

describe("OpenRouter text fallback policy", () => {
  it("defaults free first then Luna, with Qwen for creative briefs", () => {
    expect(DEFAULT_OPENROUTER_TEXT_MODEL).toBe("openrouter/free");
    expect(DEFAULT_OPENROUTER_LUNA_MODEL).toBe("openai/gpt-5.6-luna");
    expect(DEFAULT_OPENROUTER_CREATIVE_BRIEF_FALLBACK_MODEL).toBe(
      "qwen/qwen3.7-flash",
    );
  });

  it("falls back when Gemini is out of credits or quota", () => {
    expect(
      shouldFallbackToOpenRouterText(
        new Error("RESOURCE_EXHAUSTED: You exceeded your current quota"),
      ),
    ).toBe(true);
    expect(
      shouldFallbackToOpenRouterText(
        new Error("Gemini has insufficient credits for this request"),
      ),
    ).toBe(true);
    expect(shouldFallbackToOpenRouterText({ status: 429 })).toBe(true);
    expect(shouldFallbackToOpenRouterText({ status: 402 })).toBe(true);
  });

  it("falls back on transient provider failures", () => {
    expect(shouldFallbackToOpenRouterText({ status: 503 })).toBe(true);
    expect(
      shouldFallbackToOpenRouterText(new Error("fetch failed")),
    ).toBe(true);
  });
});
