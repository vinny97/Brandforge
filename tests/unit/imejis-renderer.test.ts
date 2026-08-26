import { describe, expect, it } from "vitest";

import { ImejisApiRenderer } from "@/lib/templates/imejis-renderer";

describe("ImejisApiRenderer", () => {
  it("uses the documented hosted render contract without exposing the key", async () => {
    let request: Request | undefined;
    const renderer = new ImejisApiRenderer({
      apiKey: "imejis-test-key",
      fetcher: async (input, init) => {
        request = new Request(input, init);
        return new Response(JSON.stringify({ url: "https://cdn.imejis.io/example.png" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    });
    const result = await renderer.render({
      templateId: "organic-photo-headline",
      outputFormat: "png",
      slots: { "headline.text": "A calm update", "photo.image": "https://example.com/photo.jpg" },
    });
    expect(result).toMatchObject({ success: true, provider: "IMEJIS", outputUrl: "https://cdn.imejis.io/example.png" });
    expect(request?.url).toContain("/organic-photo-headline?delivery=hosted&format=png");
    expect(request?.headers.get("dma-api-key")).toBe("imejis-test-key");
    expect(await request?.json()).toEqual({ "headline.text": "A calm update", "photo.image": "https://example.com/photo.jpg" });
  });

  it("returns a safe provider error for an unknown design", async () => {
    const renderer = new ImejisApiRenderer({
      apiKey: "imejis-test-key",
      fetcher: async () => new Response("missing", { status: 404 }),
    });
    await expect(renderer.render({ templateId: "missing", slots: {} })).resolves.toMatchObject({
      success: false,
      errorCode: "IMEJIS_TEMPLATE_NOT_FOUND",
    });
  });
});
