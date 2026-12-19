import "server-only";
import { spawn } from "node:child_process";
import path from "node:path";
import { getServerEnvironment } from "@/lib/config/env";
import { gpuError, parseGpuResponse, type GpuOutput } from "./modal-http";

type Reply = {
  call_id?: string;
  pending?: boolean;
  base64?: string;
  mime_type?: string;
  width?: number;
  height?: number;
  model?: string;
};
export function sdkBridge(payload: Record<string, unknown>): Promise<Reply> {
  const env = getServerEnvironment();
  return new Promise((resolve, reject) => {
    const child = spawn(
      env.MODAL_SDK_PYTHON,
      [path.join(process.cwd(), "gpu/modal_sdk_bridge.py")],
      { stdio: ["pipe", "pipe", "pipe"], env: process.env },
    );
    const chunks: Buffer[] = [];
    let size = 0;
    let done = false;
    const fail = () => {
      if (done) return;
      done = true;
      child.kill();
      reject(
        gpuError(
          "TIMEOUT",
          "Modal SDK operation was interrupted; do not resubmit.",
        ),
      );
    };
    const timer = setTimeout(fail, 60000);
    child.on("error", fail);
    child.stdin.on("error", fail);
    child.stdout.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > 210 * 1024 * 1024) fail();
      else chunks.push(chunk);
    });
    child.stderr.resume(); // SDK errors may include user data; do not expose them to browser/logs.
    child.on("close", (code) => {
      clearTimeout(timer);
      if (done) return;
      done = true;
      if (code !== 0)
        return reject(gpuError("FAILED", "Modal SDK operation failed."));
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString()));
      } catch {
        reject(gpuError("FAILED", "Invalid SDK bridge response."));
      }
    });
    child.stdin.end(JSON.stringify(payload));
  });
}
export async function invokeModalSdk(input: {
  app: string;
  model: string;
  kind: "image" | "video";
  payload: Record<string, unknown>;
  callId?: string;
  onCallId: (id: string) => Promise<void>;
  timeoutMs: number;
  bridge?: typeof sdkBridge;
}): Promise<GpuOutput> {
  const bridge = input.bridge ?? sdkBridge;
  const start = Date.now();
  let callId = input.callId;
  if (!callId) {
    const spawned = await bridge({
      operation: "spawn",
      app: input.app,
      payload: input.payload,
    });
    if (!spawned.call_id)
      throw gpuError("FAILED", "Modal SDK did not return a call ID.");
    callId = spawned.call_id;
    await input.onCallId(callId);
  }
  while (Date.now() - start < input.timeoutMs) {
    const result = await bridge({ operation: "get", call_id: callId });
    if (result.pending) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      continue;
    }
    if (!result.base64)
      throw gpuError("FAILED", "Modal SDK returned no media.");
    const headers: Record<string, string> = {
      "content-type": result.mime_type || "",
      "x-brandforge-model": result.model || input.model,
    };
    if (result.width) headers["x-image-width"] = String(result.width);
    if (result.height) headers["x-image-height"] = String(result.height);
    return parseGpuResponse(
      new Response(new Uint8Array(Buffer.from(result.base64, "base64")), {
        headers,
      }),
      input.kind,
      input.model,
      Date.now() - start,
    );
  }
  throw gpuError(
    "TIMEOUT",
    "Modal SDK result is pending; resume using its persisted call ID.",
  );
}
