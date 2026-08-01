import { describe, expect, it } from "vitest";
import {
  assessScreenshotQuality,
  validateScreenshotCaptureUrl,
} from "@/lib/screenshots";

describe("screenshot pipeline foundation", () => {
  it("accepts approved public HTTPS captures only", async () => {
    await expect(
      validateScreenshotCaptureUrl({
        url: "https://app.example.com/pricing#plans",
        allowedHostnames: ["example.com"],
        resolve: async () => [{ address: "8.8.8.8" }],
      }),
    ).resolves.toBe("https://app.example.com/pricing");
    await expect(
      validateScreenshotCaptureUrl({
        url: "https://localhost/admin",
        resolve: async () => [],
      }),
    ).rejects.toThrow(/local/i);
    await expect(
      validateScreenshotCaptureUrl({
        url: "https://169.254.169.254/latest/meta-data",
        resolve: async () => [{ address: "169.254.169.254" }],
      }),
    ).rejects.toThrow(/public/i);
    await expect(
      validateScreenshotCaptureUrl({
        url: "https://outside.example/page",
        allowedHostnames: ["example.com"],
        resolve: async () => [{ address: "8.8.8.8" }],
      }),
    ).rejects.toThrow(/approved brand domain/i);
  });
  it("requires a readable, attributable screenshot", () => {
    expect(
      assessScreenshotQuality({
        sourceType: "website_capture",
        sourceUrl: "https://example.com",
        originalWidth: 1080,
        originalHeight: 720,
      }),
    ).toEqual({ ready: true });
    expect(
      assessScreenshotQuality({
        sourceType: "upload",
        originalWidth: 300,
        originalHeight: 200,
      }),
    ).toMatchObject({ ready: false });
  });
});
