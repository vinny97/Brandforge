import { describe, expect, it } from "vitest";
import {
  isPublicBusinessProfileUrl,
  publicBusinessProfileUrls,
} from "@/lib/business-research/social-profiles";

describe("business research public profiles", () => {
  it("keeps account-level profiles but excludes individual videos and posts", () => {
    expect(isPublicBusinessProfileUrl("https://www.instagram.com/blacklock/")).toBe(true);
    expect(isPublicBusinessProfileUrl("https://www.youtube.com/@blacklock")).toBe(true);
    expect(isPublicBusinessProfileUrl("https://www.youtube.com/channel/UCAVnzV52IS8OhGy")).toBe(true);
    expect(isPublicBusinessProfileUrl("https://www.youtube.com/watch?v=52BM2QNo01w")).toBe(false);
    expect(isPublicBusinessProfileUrl("https://www.instagram.com/p/example/")).toBe(false);
  });

  it("deduplicates the accepted profile URLs", () => {
    expect(
      publicBusinessProfileUrls([
        "https://www.youtube.com/watch?v=52BM2QNo01w",
        "https://www.instagram.com/blacklock/",
        "https://www.instagram.com/blacklock/",
      ]),
    ).toEqual(["https://www.instagram.com/blacklock/"]);
  });

  it("accepts X and Pinterest account profiles", () => {
    expect(isPublicBusinessProfileUrl("https://x.com/brandforge")).toBe(true);
    expect(isPublicBusinessProfileUrl("https://twitter.com/brandforge")).toBe(
      true,
    );
    expect(
      isPublicBusinessProfileUrl("https://www.pinterest.com/brandforge/"),
    ).toBe(true);
    expect(
      isPublicBusinessProfileUrl("https://www.pinterest.com/pin/12345/"),
    ).toBe(false);
  });
});
