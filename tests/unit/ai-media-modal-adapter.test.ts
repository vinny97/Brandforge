import { describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import {
  invokeModalHttp,
  qwenRequestSchema,
  parseGpuResponse,
} from "@/lib/gpu/modal-http";
import { invokeModalSdk } from "@/lib/gpu/modal-sdk";
import { ModalImageAdapter } from "@/lib/ai-media/providers/modal-image";
import { GPU_MODELS } from "@/lib/gpu/registry";

const url =
  "https://varinder--brandforge-qwen-image-qwenimage-generate-http.us-east.modal.run";
async function png() {
  return sharp({
    create: { width: 16, height: 20, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
}
const base = {
  url,
  tokenId: "wk-test",
  tokenSecret: "ws-test",
  payload: { prompt: "A bakery", aspect_ratio: "4:5", seed: 42 },
  kind: "image" as const,
  model: "Qwen/Qwen-Image",
  timeoutMs: 5000,
  onResumeUrl: vi.fn(async () => {}),
};
async function response(headers = {}) {
  return new Response(new Uint8Array(await png()), {
    headers: {
      "content-type": "image/png",
      "x-image-width": "16",
      "x-image-height": "20",
      "x-brandforge-model": "Qwen/Qwen-Image",
      ...headers,
    },
  });
}

describe("Existing Modal contracts", () => {
  it("uses Proxy Auth headers and sends the exact request contract; parses real PNG metadata", async () => {
    const fetchImpl = vi.fn(async () => response());
    const result = await invokeModalHttp({ ...base, fetchImpl });
    const init = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(init[0]).toBe(url);
    expect(init[1].headers).toEqual({
      "Modal-Key": "wk-test",
      "Modal-Secret": "ws-test",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(init[1].body))).toEqual(base.payload);
    expect(result).toMatchObject({
      width: 16,
      height: 20,
      mimeType: "image/png",
      model: "Qwen/Qwen-Image",
    });
    expect(result.bytes).toEqual(await png());
  });
  it.each([
    { prompt: " " },
    { prompt: "x".repeat(2001) },
    { prompt: "x", aspect_ratio: "3:2" },
    { prompt: "x", seed: -1 },
    { prompt: "x", seed: 1.1 },
    { prompt: "x", seed: "42" },
    { prompt: "x", seed: 4294967296 },
  ])("rejects invalid request %j", (input) => {
    expect(qwenRequestSchema.safeParse(input).success).toBe(false);
  });
  it("defaults to 4:5 and preserves seed zero", () =>
    expect(qwenRequestSchema.parse({ prompt: " x ", seed: 0 })).toEqual({
      prompt: "x",
      aspect_ratio: "4:5",
      seed: 0,
    }));
  it("does not treat HTTP JSON/base64 as PNG", async () => {
    await expect(
      invokeModalHttp({
        ...base,
        fetchImpl: vi.fn(
          async () =>
            new Response('{"image_base64":"x"}', {
              headers: { "content-type": "application/json" },
            }),
        ),
      }),
    ).rejects.toMatchObject({ code: "FAILED", retryable: false });
  });
  it("checks PNG signature and header dimensions", async () => {
    await expect(
      parseGpuResponse(
        new Response("garbage", { headers: { "content-type": "image/png" } }),
        "image",
        "Qwen",
        1,
      ),
    ).rejects.toThrow("Invalid PNG");
    await expect(
      parseGpuResponse(
        await response({ "x-image-width": "100" }),
        "image",
        "Qwen",
        1,
      ),
    ).rejects.toThrow("dimensions");
  });
  it("persists a same-origin result URL before polling it with GET", async () => {
    const events: string[] = [];
    const fetchImpl = vi.fn(async (_: unknown, init?: RequestInit) => {
      events.push(init!.method!);
      return events.length === 1
        ? new Response(null, {
            status: 303,
            headers: { location: `${url}?result=abc` },
          })
        : response();
    });
    await invokeModalHttp({
      ...base,
      fetchImpl,
      onResumeUrl: async () => {
        events.push("persist");
      },
    });
    expect(events).toEqual(["POST", "persist", "GET"]);
    expect(fetchImpl.mock.calls[1]![1]!.body).toBeUndefined();
  });
  it("refuses redirect credential leakage and never replays a timed-out POST", async () => {
    const redirect = vi.fn(
      async () =>
        new Response(null, {
          status: 303,
          headers: { location: "https://attacker.modal.run/" },
        }),
    );
    await expect(
      invokeModalHttp({ ...base, fetchImpl: redirect }),
    ).rejects.toThrow("cross-origin");
    expect(redirect).toHaveBeenCalledTimes(1);
    const timeout = vi.fn(async () => {
      throw new Error("connection lost");
    });
    await expect(
      invokeModalHttp({ ...base, fetchImpl: timeout }),
    ).rejects.toMatchObject({ retryable: false, fallbackEligible: false });
    expect(timeout).toHaveBeenCalledTimes(1);
  });
  it("resumes with GET without posting, including after a worker restart", async () => {
    const fetchImpl = vi.fn(async () => response());
    await invokeModalHttp({
      ...base,
      resumeUrl: `${url}?result=abc`,
      fetchImpl,
    });
    expect(fetchImpl.mock.calls[0]).toEqual([
      `${url}?result=abc`,
      expect.objectContaining({ method: "GET" }),
    ]);
  });
  it("keeps SDK dictionary responses separate and saves call ID before get", async () => {
    const bytes = await png();
    const events: string[] = [];
    const bridge = vi.fn(async (input: Record<string, unknown>) => {
      events.push(String(input.operation));
      return input.operation === "spawn"
        ? { call_id: "fc-test" }
        : {
            base64: bytes.toString("base64"),
            mime_type: "image/png",
            width: 16,
            height: 20,
          };
    });
    const result = await invokeModalSdk({
      app: "brandforge-qwen-image",
      model: "Qwen/Qwen-Image",
      kind: "image",
      payload: base.payload,
      timeoutMs: 5000,
      bridge,
      onCallId: async (id) => {
        expect(id).toBe("fc-test");
        events.push("persist");
      },
    });
    expect(events).toEqual(["spawn", "persist", "get"]);
    expect(result.bytes).toEqual(bytes);
  });
  it("resumes SDK calls without spawning", async () => {
    const bridge = vi.fn(async () => ({
      base64: (await png()).toString("base64"),
      mime_type: "image/png",
    }));
    await invokeModalSdk({
      app: "brandforge-qwen-image",
      model: "Qwen",
      kind: "image",
      payload: {},
      callId: "fc-old",
      timeoutMs: 5000,
      bridge,
      onCallId: vi.fn(),
    });
    expect(bridge).toHaveBeenCalledTimes(1);
    expect(bridge).toHaveBeenCalledWith({
      operation: "get",
      call_id: "fc-old",
    });
  });
  it("does not alias hosted Qwen 3 to the deployed Qwen model or invent FP8 HTTP support", () => {
    expect(new ModalImageAdapter().supportsModel("qwen-image-3")).toBe(false);
    expect(new ModalImageAdapter().supportsModel("qwen-image-modal")).toBe(
      true,
    );
    expect(GPU_MODELS["wan-a14b-fp8-modal"].http).toBe(false);
  });
});
