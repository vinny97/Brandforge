import { expect, it } from "vitest";
import { fitText, contrastInk } from "@/lib/creative-dna/poster";
import { prepareWorkflow } from "@/lib/ai-image/providers/comfy-native";
import { resolveProductionImageProviderChain } from "@/lib/ai-image/providers/production-adapters";

it("wraps copy, rejects overflow and chooses contrasting ink", () => {
  const measure = (s: string, size: number) => s.length * size;
  expect(fitText("one two", 96, 80, 30, measure)?.lines).toEqual([
    "one",
    "two",
  ]);
  expect(fitText("oversized", 96, 80, 30, measure)).toBeNull();
  expect(contrastInk("#ffffff")).toBe("#000000");
  expect(contrastInk("#000000")).toBe("#ffffff");
});
it("sets the native prompt as data, preserves edges and repeats seeds", () => {
  const graph = JSON.stringify({
    1: {
      class_type: "Example",
      inputs: {
        text: "{{prompt}}",
        seed: "{{seed}}",
        width: "{{width}}",
        input: ["3", 0],
      },
    },
  });
  const req = {
    workspaceId: "w",
    brandId: "b",
    prompt: '"{{seed}}"',
    restrictions: ["logos"],
    width: 1080,
    height: 1350,
    aspectRatio: "4:5",
    purpose: "background" as const,
    idempotencyKey: "a",
  };
  const first = prepareWorkflow(graph, req);
  expect(first[1].inputs).toMatchObject({
    text: req.prompt + "\nAvoid logos",
    width: 1080,
    input: ["3", 0],
    seed: expect.any(Number),
  });
  expect(prepareWorkflow(graph, req)).toEqual(first);
  expect(() => prepareWorkflow("{}", req)).toThrow(/prompt/);
});
it("disables paid fallbacks for local generation", () => {
  expect(
    resolveProductionImageProviderChain({
      fallback: "openai",
      environment: {
        NODE_ENV: "test",
        IMAGE_PROVIDER: "comfyui",
        COMFYUI_LOCAL_ONLY: "true",
        OPENAI_API_KEY: "mock",
      } as NodeJS.ProcessEnv,
    }).map((x) => x.name),
  ).toEqual(["comfyui"]);
});
