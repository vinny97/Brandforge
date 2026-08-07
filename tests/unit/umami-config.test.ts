import { describe, expect, it } from "vitest";
import {
  getUmamiBrowserConfig,
  isPublicUmamiScriptUrl,
} from "@/lib/marketing/umami-config";

describe("isPublicUmamiScriptUrl", () => {
  it("accepts public HTTPS tracker URLs", () => {
    expect(
      isPublicUmamiScriptUrl("https://analytics.brand-forge.co.uk/script.js"),
    ).toBe(true);
    expect(isPublicUmamiScriptUrl("https://cloud.umami.is/script.js")).toBe(
      true,
    );
  });

  it("rejects Tailscale, local, and private hosts", () => {
    expect(
      isPublicUmamiScriptUrl(
        "https://vinnyrpi4.tail0f40fc.ts.net/script.js",
      ),
    ).toBe(false);
    expect(isPublicUmamiScriptUrl("https://localhost:3000/script.js")).toBe(
      false,
    );
    expect(isPublicUmamiScriptUrl("http://example.com/script.js")).toBe(false);
    expect(isPublicUmamiScriptUrl("https://192.168.1.10/script.js")).toBe(
      false,
    );
    expect(isPublicUmamiScriptUrl("https://100.64.1.2/script.js")).toBe(false);
    expect(isPublicUmamiScriptUrl("https://10.0.0.5/umami/script.js")).toBe(
      false,
    );
  });

  it("rejects bare origins without a script path", () => {
    expect(isPublicUmamiScriptUrl("https://analytics.example.com")).toBe(
      false,
    );
    expect(isPublicUmamiScriptUrl("https://analytics.example.com/")).toBe(
      false,
    );
  });
});

describe("getUmamiBrowserConfig", () => {
  it("returns null when env is incomplete", () => {
    expect(getUmamiBrowserConfig({})).toBeNull();
    expect(
      getUmamiBrowserConfig({
        NEXT_PUBLIC_UMAMI_SCRIPT_URL: "https://a.example.com/script.js",
      }),
    ).toBeNull();
  });

  it("returns config for public hosts only", () => {
    expect(
      getUmamiBrowserConfig({
        NEXT_PUBLIC_UMAMI_SCRIPT_URL: "https://a.example.com/script.js",
        NEXT_PUBLIC_UMAMI_WEBSITE_ID: "e2cd096b-f9be-494c-992e-0591b1d1ef72",
      }),
    ).toEqual({
      scriptUrl: "https://a.example.com/script.js",
      websiteId: "e2cd096b-f9be-494c-992e-0591b1d1ef72",
    });

    expect(
      getUmamiBrowserConfig({
        NEXT_PUBLIC_UMAMI_SCRIPT_URL:
          "https://vinnyrpi4.tail0f40fc.ts.net/script.js",
        NEXT_PUBLIC_UMAMI_WEBSITE_ID: "e2cd096b-f9be-494c-992e-0591b1d1ef72",
      }),
    ).toBeNull();
  });
});
