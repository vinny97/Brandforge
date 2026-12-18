import { createServer, type IncomingMessage } from "node:http";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { createCloudRunWorkerHandler } from "../lib/jobs/cloud-run-worker-handler";

const MAX_BODY_BYTES = 1_048_576; // 1 MiB safety cap for worker task payloads

const optionalSecret = z.preprocess((value) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : undefined;
}, z.string().min(20).optional());

const environmentSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65_535).default(8080),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  CLOUD_RUN_WORKER_SECRET: z.string().min(20),
  CRON_SECRET: optionalSecret,
  JOB_WORKER_ID: z
    .string()
    .min(2)
    .default(
      process.env.K_REVISION
        ? `cloud-run-${process.env.K_REVISION}`
        : `cloud-run-${process.pid}`,
    ),
  JOB_LOCK_MINUTES: z.coerce.number().int().min(1).max(60).default(15),
  CLOUD_RUN_DRAIN_BATCH: z.coerce.number().int().min(1).max(8).default(3),
  FEATURE_CLOUD_RUN_DRAIN: z.enum(["true", "false"]).default("true"),
});

const env = environmentSchema.parse(process.env);
const database = createClient(
  env.NEXT_PUBLIC_SUPABASE_URL,
  env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } },
);

const worker = createCloudRunWorkerHandler({
  database,
  workerId: env.JOB_WORKER_ID,
  workerSecret: env.CLOUD_RUN_WORKER_SECRET,
  drainSecret: env.CRON_SECRET,
  lockMinutes: env.JOB_LOCK_MINUTES,
  defaultDrainBatch: env.CLOUD_RUN_DRAIN_BATCH,
  drainDisabled: env.FEATURE_CLOUD_RUN_DRAIN === "false",
});

function readRequestBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    request.on("data", (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(new Error("Payload too large."));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", reject);
  });
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    const rawBody =
      req.method === "POST" || req.method === "PUT"
        ? await readRequestBody(req)
        : "";
    const result = await worker.handle({
      method: req.method ?? "GET",
      pathname: url.pathname,
      headers: req.headers,
      rawBody,
    });
    const payload = JSON.stringify(result.body);
    res.writeHead(result.status, {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Length": Buffer.byteLength(payload),
    });
    res.end(payload);
  } catch (error) {
    const status =
      error instanceof Error && error.message === "Payload too large."
        ? 413
        : 500;
    const payload = JSON.stringify({
      error: error instanceof Error ? error.message : "Internal worker error.",
    });
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Length": Buffer.byteLength(payload),
    });
    res.end(payload);
  }
});

// Cloud Run supports up to 60-minute request timeouts for long scans/renders.
server.requestTimeout = 0;
server.headersTimeout = 60_000;
server.keepAliveTimeout = 65_000;

server.listen(env.PORT, "0.0.0.0", () => {
  console.log(
    `[BrandForge Cloud Run Worker] Listening on 0.0.0.0:${env.PORT} (workerId=${env.JOB_WORKER_ID})`,
  );
  void worker.recordHeartbeat(0, "ACTIVE");
});

function shutdown(signal: string) {
  console.log(`[BrandForge Cloud Run Worker] Received ${signal}; draining...`);
  server.close(async () => {
    await worker.recordHeartbeat(0, "STOPPED").catch(() => undefined);
    process.exit(0);
  });
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => shutdown(signal));
}
