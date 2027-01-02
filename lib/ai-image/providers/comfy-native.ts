import "server-only";
import type { ProductionImageRequest } from "./production-types";
import { createHash } from "node:crypto";

// Only the server can set node classes and edges. Substitute whole input values.
export function prepareWorkflow(json: string, request: ProductionImageRequest) {
  const values: Record<string, string | number> = {
    "{{prompt}}": [
      request.prompt,
      ...request.restrictions.map((s) => "Avoid " + s),
    ].join("\n"),
    "{{width}}": request.width,
    "{{height}}": request.height,
    "{{seed}}": createHash("sha256")
      .update(request.idempotencyKey)
      .digest()
      .readUInt32BE(0),
  };
  let hasPrompt = false;
  const graph = JSON.parse(json);
  for (const node of Object.values(graph) as {
    inputs: Record<string, unknown>;
    class_type: string;
  }[]) {
    if (!node.class_type || !node.inputs)
      throw Error("Expected ComfyUI API format");
    for (const [key, v] of Object.entries(node.inputs)) {
      if (typeof v === "string" && Object.hasOwn(values, v)) {
        if (v === "{{prompt}}") hasPrompt = true;
        node.inputs[key] = values[v];
      }
    }
  }
  if (!hasPrompt) throw Error("Workflow requires a prompt input");
  return graph;
}

export async function runNative(
  endpoint: string,
  env: NodeJS.ProcessEnv,
  request: ProductionImageRequest,
) {
  const prompt = prepareWorkflow(env.COMFYUI_API_WORKFLOW!, request);
  const signal = AbortSignal.timeout(300000);
  async function call(path: string, body?: string) {
    const res = await fetch(endpoint.replace(/\/$/, "") + path, {
      signal,
      cache: "no-store",
      redirect: "error",
      method: body ? "POST" : "GET",
      body,
      headers: {
        "Content-Type": "application/json",
        ...(env.COMFYUI_API_TOKEN
          ? { Authorization: "Bearer " + env.COMFYUI_API_TOKEN }
          : {}),
      },
    });
    if (!res.ok) throw Error("ComfyUI request failed");
    return res;
  }
  const { prompt_id: id } = await (
    await call("/prompt", JSON.stringify({ prompt }))
  ).json();
  if (!id) throw Error("No job id");
  while (!signal.aborted) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const record = (
      await (await call("/history/" + encodeURIComponent(id))).json()
    )[id];
    if (!record) continue;
    if (record.status?.status_str === "error") throw Error("Workflow failed");
    const outputs = Object.values(record.outputs ?? {}) as {
      images?: { type: string; filename: string; subfolder: string }[];
    }[];
    const image = outputs
      .flatMap((o) => o.images ?? [])
      .find((i) => i.type === "output");
    if (!image) throw Error("Workflow needs a SaveImage node");
    const bytes = Buffer.from(
      await (
        await call(
          "/view?" +
            new URLSearchParams({
              filename: image.filename,
              subfolder: image.subfolder || "",
              type: "output",
            }),
        )
      ).arrayBuffer(),
    );
    return { bytes, id };
  }
  throw Error("Workflow timed out");
}
