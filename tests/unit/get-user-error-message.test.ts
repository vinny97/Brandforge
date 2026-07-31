import { describe, expect, it } from "vitest";

import { getUserErrorMessage } from "@/lib/errors/get-user-error-message";

describe("getUserErrorMessage", () => {
  it.each([
    [
      "Failed to fetch",
      "We couldn't connect. Check your connection and try again.",
    ],
    ["401 unauthorized", "Your session has expired. Please sign in again."],
    ["403 forbidden", "You don't have permission to do that."],
    [
      "rate limit exceeded",
      "Things are busy right now. Please wait a moment and try again.",
    ],
    [
      "insufficient credits",
      "You don't have enough credits to complete this action.",
    ],
    [
      "payload too large",
      "This file is too large. Please choose a smaller one.",
    ],
    [
      "unsupported file type",
      "This file type isn't supported. Choose a PNG, JPG, or WebP image.",
    ],
    [
      "Instagram publishing failed",
      "We couldn't publish this post. Your work is still saved—please try again.",
    ],
    [
      "social connection disconnected",
      "Your social connection needs attention. Reconnect it and try again.",
    ],
  ])("maps %s to safe, actionable guidance", (technicalError, expected) => {
    expect(getUserErrorMessage(new Error(technicalError))).toBe(expected);
  });

  it("does not expose an unfamiliar provider message", () => {
    expect(
      getUserErrorMessage(new Error("POSTGREST_42: provider detail")),
    ).toBe("Something went wrong. Please try again.");
  });
});
