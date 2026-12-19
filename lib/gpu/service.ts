import { gpuUserId } from "./context";
import { AiMediaProviderError } from "@/lib/ai-media/errors";
import { invokeModalSdk } from "./modal-sdk";
import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getServerEnvironment } from "@/lib/config/env";
import {
  reserveCredits,
  finalizeCredits,
  reverseCredits,
} from "@/lib/billing/credits";
import { creditCost } from "@/lib/billing/credit-costs";
import { dispatchGenerationJob } from "@/lib/jobs/dispatch-generation-job";
import { GPU_MODELS, type GpuModelKey } from "./registry";
import {
  gpuError,
  invokeModalHttp,
  qwenRequestSchema,
  type GpuOutput,
} from "./modal-http";

export const gpuInputSchema = z.object({
  workspaceId: z.string().uuid(),
  brandId: z.string().uuid(),
  userId: z.string().uuid().optional(),
  modelKey: z.enum(Object.keys(GPU_MODELS) as [GpuModelKey, ...GpuModelKey[]]),
  prompt: z.string().trim().min(1).max(2000),
  aspectRatio: z.enum(["1:1", "4:5", "9:16", "16:9"]).default("4:5"),
  seed: z.number().int().min(0).max(4294967295).optional(),
  sourceAssetId: z.string().uuid().optional(),
  durationSeconds: z.number().int().optional(),
  idempotencyKey: z.string().min(8).max(200),
  includeBrandContext: z.boolean().default(true),
});
export type GpuInput = z.input<typeof gpuInputSchema>;
type Job = {
  id: string;
  workspace_id: string;
  brand_id: string;
  user_id: string | null;
  model_key: GpuModelKey;
  input: z.output<typeof gpuInputSchema>;
  status: string;
  bill_customer: boolean;
  credit_reserved: boolean;
  resume_url: string | null;
  sdk_call_id: string | null;
  transport: "http" | "sdk";
  result: Omit<GpuOutput, "bytes"> | null;
  output_asset_id: string | null;
  error_message: string | null;
  started_at: string | null;
  updated_at: string;
  created_at: string;
};
export function gpuConfigured(key: GpuModelKey) {
  const env = getServerEnvironment();
  const model = GPU_MODELS[key];
  return (
    env.MODAL_ENABLED === "true" &&
    model.http &&
    (env.MODAL_TRANSPORT === "sdk"
      ? Boolean(env.MODAL_TOKEN_ID && env.MODAL_TOKEN_SECRET)
      : Boolean(
          env[model.urlEnv] &&
          env.MODAL_PROXY_TOKEN_ID &&
          env.MODAL_PROXY_TOKEN_SECRET,
        ))
  );
}
async function update(id: string, patch: Record<string, unknown>) {
  const { error } = await createSupabaseAdminClient()
    .from("gpu_generation_jobs")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}
async function getJob(id: string): Promise<Job> {
  const { data, error } = await createSupabaseAdminClient()
    .from("gpu_generation_jobs")
    .select("*")
    .eq("id", id)
    .single();
  if (error || !data) throw error ?? new Error("GPU job not found.");
  return data as Job;
}
const actionFor = (key: GpuModelKey) =>
  GPU_MODELS[key].kind === "image"
    ? ("AI_MEDIA_IMAGE_STANDARD" as const)
    : ("AI_MEDIA_VIDEO_LITE" as const);

/** Authenticated callers supply server-resolved ownership, never trust frontend ownership. */
export async function createGpuJob(
  raw: GpuInput,
  billCustomer = true,
): Promise<Job> {
  const parsed = gpuInputSchema.safeParse({
    ...raw,
    userId: raw.userId ?? gpuUserId(),
  });
  if (!parsed.success)
    throw gpuError("INVALID_REQUEST", "Invalid GPU generation request.");
  const input = parsed.data;
  const model = GPU_MODELS[input.modelKey];
  if (!gpuConfigured(input.modelKey))
    throw gpuError(
      "CONFIGURATION",
      "This GPU model is disabled or not configured.",
    );
  if (billCustomer && !input.userId)
    throw gpuError(
      "INVALID_REQUEST",
      "A customer is required for billed GPU generation.",
    );
  if (input.prompt.length > model.promptLimit)
    throw gpuError(
      "INVALID_REQUEST",
      `Prompt exceeds ${model.promptLimit} characters.`,
    );
  if (
    model.kind === "video" &&
    (!input.sourceAssetId ||
      ![4, 5].includes(input.durationSeconds ?? 4) ||
      input.aspectRatio === "4:5")
  )
    throw gpuError(
      "INVALID_REQUEST",
      "Video requires an owned source image, a 4 or 5 second duration, and 1:1, 9:16 or 16:9 aspect ratio.",
    );
  const db = createSupabaseAdminClient();
  const { data: brand, error: brandError } = await db
    .from("brands")
    .select("id,name,visual_style,primary_colour,accent_colour")
    .eq("id", input.brandId)
    .eq("workspace_id", input.workspaceId)
    .single();
  if (brandError || !brand)
    throw gpuError(
      "INVALID_REQUEST",
      "Brand does not belong to this workspace.",
    );
  if (input.userId) {
    const { data: membership, error } = await db
      .from("workspace_members")
      .select("user_id")
      .eq("workspace_id", input.workspaceId)
      .eq("user_id", input.userId)
      .eq("status", "ACTIVE")
      .maybeSingle();
    if (error || !membership)
      throw gpuError(
        "INVALID_REQUEST",
        "Customer does not belong to this workspace.",
      );
  }
  if (input.sourceAssetId) {
    const { data: asset } = await db
      .from("assets")
      .select("id,mime_type")
      .eq("id", input.sourceAssetId)
      .eq("workspace_id", input.workspaceId)
      .eq("brand_id", input.brandId)
      .maybeSingle();
    if (!asset || !asset.mime_type?.startsWith("image/"))
      throw gpuError(
        "INVALID_REQUEST",
        "Source image does not belong to this brand.",
      );
  }
  const hash = createHash("sha256")
    .update(JSON.stringify({ ...input, billCustomer }))
    .digest("hex");
  const { data: previous, error: lookupError } = await db
    .from("gpu_generation_jobs")
    .select("*")
    .eq("workspace_id", input.workspaceId)
    .eq("idempotency_key", input.idempotencyKey)
    .maybeSingle();
  if (lookupError) throw lookupError;
  if (previous) {
    if (previous.request_hash !== hash)
      throw gpuError(
        "INVALID_REQUEST",
        "Idempotency key already belongs to a different request.",
      );
    return previous as Job;
  }
  if (input.includeBrandContext) {
    const context = `\nBrand: ${brand.name}. Style: ${brand.visual_style || "natural"}. Colours: ${brand.primary_colour}, ${brand.accent_colour}.`;
    // Preserve the user's entire prompt. Add context only when it fits the deployed contract.
    if (input.prompt.length + context.length <= model.promptLimit)
      input.prompt += context;
  }
  const { data, error } = await db
    .from("gpu_generation_jobs")
    .insert({
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      user_id: input.userId ?? null,
      model_key: input.modelKey,
      idempotency_key: input.idempotencyKey,
      request_hash: hash,
      input,
      bill_customer: billCustomer,
      transport: getServerEnvironment().MODAL_TRANSPORT,
    })
    .select("*")
    .single();
  if (error?.code === "23505") return createGpuJob(raw, billCustomer);
  if (error || !data) throw error ?? new Error("Could not create GPU job.");
  return data as Job;
}
export async function enqueueGpuJob(input: GpuInput) {
  const job = await createGpuJob(input);
  if (job.status === "QUEUED") {
    const { error } = await createSupabaseAdminClient()
      .from("generation_jobs")
      .upsert(
        {
          id: job.id,
          workspace_id: job.workspace_id,
          job_type: "GPU_GENERATION",
          idempotency_key: `gpu:${job.id}`,
          input_payload: { gpuJobId: job.id },
          maximum_attempts: 20,
        },
        { onConflict: "idempotency_key", ignoreDuplicates: true },
      );
    if (error) throw error;
    await dispatchGenerationJob({ jobId: job.id, jobType: "GPU_GENERATION" });
  }
  return publicGpuJob(job);
}
function assetPath(job: Job) {
  return `workspaces/${job.workspace_id}/brands/${job.brand_id}/generated/${job.id}.${GPU_MODELS[job.model_key].kind === "image" ? "png" : "mp4"}`;
}
async function loadOutput(job: Job) {
  const { data, error } = await createSupabaseAdminClient()
    .storage.from(getServerEnvironment().SUPABASE_ASSET_BUCKET)
    .download(assetPath(job));
  if (error || !data || !job.result)
    throw error ?? new Error("Saved GPU output is unavailable.");
  return {
    ...job.result,
    bytes: Buffer.from(await data.arrayBuffer()),
    assetId: job.id,
  };
}
async function finish(job: Job) {
  if (job.bill_customer) await finalizeCredits(`gpu:${job.id}:credits`);
  await update(job.id, {
    status: "SUCCEEDED",
    estimated_cost_usd:
      ((job.result?.latencyMs ?? 0) / 1000) *
      getServerEnvironment().MODAL_ESTIMATED_GPU_COST_PER_SECOND,
    completed_at: new Date().toISOString(),
    error_message: null,
  });
  return loadOutput({ ...job, status: "SUCCEEDED" });
}

/** Shared execution path for queued jobs, router adapters and recovery. Never repeats an uncertain POST. */
export async function processGpuJob(
  id: string,
): Promise<GpuOutput & { assetId: string }> {
  let job = await getJob(id);
  if (job.status === "SUCCEEDED") return loadOutput(job);
  if (job.status === "STORED") return finish(job);
  if (job.status === "FAILED") {
    if (job.bill_customer && job.credit_reserved) {
      await reverseCredits(`gpu:${job.id}:credits`, "GPU generation failed");
      await update(job.id, { credit_reserved: false });
    }
    throw gpuError("FAILED", job.error_message || "GPU job failed.");
  }
  if (!gpuConfigured(job.model_key))
    throw gpuError(
      "CONFIGURATION",
      "Modal generation is disabled or not configured.",
    );
  const env = getServerEnvironment();
  const db = createSupabaseAdminClient();
  const model = GPU_MODELS[job.model_key];
  if (job.status === "UNKNOWN" && (job.resume_url || job.sdk_call_id)) {
    const { data, error } = await db
      .from("gpu_generation_jobs")
      .update({ status: "RUNNING", updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("status", "UNKNOWN")
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!data)
      throw gpuError("RATE_LIMITED", "GPU result recovery is already running.");
  } else {
    const { data, error } = await db.rpc("claim_gpu_generation", {
      p_id: id,
      p_global_limit: env.MODAL_MAX_CONCURRENT_JOBS,
      p_user_limit: env.MODAL_MAX_USER_JOBS,
    });
    if (error) throw error;
    if (!data)
      throw gpuError(
        "RATE_LIMITED",
        "GPU job is pending, already running, or awaiting reconciliation.",
      );
  }
  let dispatched = false;
  try {
    if (job.bill_customer) {
      await reserveCredits({
        workspaceId: job.workspace_id,
        userId: job.user_id!,
        action: actionFor(job.model_key),
        idempotencyKey: `gpu:${id}:credits`,
        metadata: { gpuJobId: id, modelKey: job.model_key },
      });
      await update(id, { credit_reserved: true });
      job = { ...job, credit_reserved: true };
    }
    let payload: Record<string, unknown>;
    if (job.resume_url || job.sdk_call_id) payload = {};
    else if (model.kind === "image")
      payload = qwenRequestSchema.parse({
        prompt: job.input.prompt,
        aspect_ratio: job.input.aspectRatio,
        seed: job.input.seed,
      });
    else {
      const { data: asset } = await db
        .from("assets")
        .select("storage_bucket,storage_path")
        .eq("id", job.input.sourceAssetId!)
        .eq("workspace_id", job.workspace_id)
        .eq("brand_id", job.brand_id)
        .single();
      if (!asset)
        throw gpuError(
          "INVALID_REQUEST",
          "Video source image is no longer available.",
        );
      const { data, error } = await db.storage
        .from(asset.storage_bucket)
        .download(asset.storage_path);
      if (error || !data || data.size > 20 * 1024 * 1024)
        throw gpuError(
          "INVALID_REQUEST",
          "Could not load a source image within the 20 MB limit.",
        );
      const [width, height] =
        job.input.aspectRatio === "16:9"
          ? [768, 432]
          : job.input.aspectRatio === "9:16"
            ? [432, 768]
            : [512, 512];
      // LTX needs multiples of 32; use exact 16:9 at 1024x576 (Wan also accepts these).
      const dimensions =
        model.app === "brandforge-ltx-video" && width !== height
          ? width > height
            ? [1024, 576]
            : [576, 1024]
          : [width, height];
      payload = {
        image_base64: Buffer.from(await data.arrayBuffer()).toString("base64"),
        prompt: job.input.prompt,
        seed: job.input.seed,
        width: dimensions[0],
        height: dimensions[1],
        num_frames: (job.input.durationSeconds ?? 4) * 24 + 1,
      };
    }
    dispatched = true;
    const output =
      job.transport === "sdk"
        ? await invokeModalSdk({
            app: model.app,
            model: model.model,
            kind: model.kind,
            payload,
            callId: job.sdk_call_id ?? undefined,
            onCallId: async (callId) => {
              await update(id, { sdk_call_id: callId });
            },
            timeoutMs: env.MODAL_REQUEST_TIMEOUT_MS,
          })
        : await invokeModalHttp({
            url: env[model.urlEnv]!,
            tokenId: env.MODAL_PROXY_TOKEN_ID!,
            tokenSecret: env.MODAL_PROXY_TOKEN_SECRET!,
            payload,
            kind: model.kind,
            model: model.model,
            timeoutMs: env.MODAL_REQUEST_TIMEOUT_MS,
            resumeUrl: job.resume_url ?? undefined,
            onResumeUrl: async (url) => {
              await update(id, { resume_url: url });
            },
          });
    const { bytes, ...metadata } = output;
    // Persist metadata first so recovery can discover a completed upload after a process crash.
    await update(id, { result: metadata });
    const { error: storageError } = await db.storage
      .from(env.SUPABASE_ASSET_BUCKET)
      .upload(assetPath(job), bytes, {
        contentType: output.mimeType,
        upsert: false,
      });
    if (storageError) throw storageError;
    await registerOutput(job, metadata, bytes.length);
    job = { ...job, result: metadata, output_asset_id: id, status: "STORED" };
    return finish(job);
  } catch (error) {
    const current = await getJob(id);
    if (["STORED", "SUCCEEDED"].includes(current.status)) throw error;
    const message =
      error instanceof Error ? error.message : "GPU generation failed.";
    const uncertain =
      dispatched &&
      !(
        error instanceof AiMediaProviderError &&
        error.status &&
        [400, 401, 403, 404, 405, 422, 429].includes(error.status)
      );
    await update(id, {
      status: uncertain ? "UNKNOWN" : "FAILED",
      error_message: message,
    });
    if (!uncertain && job.bill_customer && job.credit_reserved) {
      await reverseCredits(`gpu:${id}:credits`, message);
      await update(id, { credit_reserved: false });
    }
    throw error;
  }
}
async function registerOutput(
  job: Job,
  metadata: Omit<GpuOutput, "bytes">,
  size: number,
) {
  const env = getServerEnvironment();
  const { error } = await createSupabaseAdminClient()
    .from("assets")
    .upsert(
      {
        id: job.id,
        workspace_id: job.workspace_id,
        brand_id: job.brand_id,
        type:
          GPU_MODELS[job.model_key].kind === "image"
            ? "GENERATED_IMAGE"
            : "GENERATED_VIDEO",
        source: "AI_GENERATED",
        storage_bucket: env.SUPABASE_ASSET_BUCKET,
        storage_path: assetPath(job),
        mime_type: metadata.mimeType,
        width: metadata.width,
        height: metadata.height,
        file_size_bytes: size,
        metadata: {
          gpuJobId: job.id,
          provider: "modal",
          model: metadata.model,
          latencyMs: metadata.latencyMs,
          estimatedCostUsd:
            (metadata.latencyMs / 1000) *
            env.MODAL_ESTIMATED_GPU_COST_PER_SECOND,
          costIsFinal: false,
        },
      },
      { onConflict: "id", ignoreDuplicates: true },
    );
  if (error) throw error;
  await update(job.id, { status: "STORED", output_asset_id: job.id });
}
export async function generateGpuMedia(input: GpuInput, billCustomer = false) {
  const job = await createGpuJob(input, billCustomer);
  return processGpuJob(job.id);
}
export async function publicGpuJob(job: Job) {
  let signedUrl: string | null = null;
  if (job.output_asset_id) {
    const { data } = await createSupabaseAdminClient()
      .storage.from(getServerEnvironment().SUPABASE_ASSET_BUCKET)
      .createSignedUrl(assetPath(job), 3600);
    signedUrl = data?.signedUrl ?? null;
  }
  return {
    id: job.id,
    generation_type:
      GPU_MODELS[job.model_key].kind === "image"
        ? "IMAGE_GENERATION"
        : "VIDEO_I2V",
    provider: "modal",
    model_key: job.model_key,
    status:
      job.status === "RUNNING" ||
      job.status === "UNKNOWN" ||
      job.status === "STORED"
        ? "PROCESSING"
        : job.status,
    progress_percent: job.status === "SUCCEEDED" ? 100 : 0,
    prompt: job.input.prompt,
    aspect_ratio: job.input.aspectRatio,
    quality: "standard",
    duration_seconds: job.input.durationSeconds ?? null,
    output_asset_id: job.output_asset_id,
    credits_charged:
      job.status === "SUCCEEDED" && job.bill_customer
        ? creditCost(actionFor(job.model_key))
        : 0,
    error_message:
      job.status === "UNKNOWN"
        ? "Generation is awaiting recovery. Please do not resubmit."
        : job.error_message,
    created_at: job.created_at,
    signedUrl,
  };
}
export async function listGpuJobs(
  workspaceId: string,
  kind: "image" | "video",
) {
  const keys = Object.entries(GPU_MODELS)
    .filter(([, m]) => m.kind === kind)
    .map(([key]) => key);
  const { data, error } = await createSupabaseAdminClient()
    .from("gpu_generation_jobs")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("bill_customer", true)
    .in("model_key", keys)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw error;
  return Promise.all(((data as Job[]) ?? []).map(publicGpuJob));
}

/** Scheduler/worker recovery: finish storage/billing, resume known result URLs, never replay POST. */
export async function reconcileGpuJobs() {
  const db = createSupabaseAdminClient();
  const env = getServerEnvironment();
  const cutoff = new Date(
    Date.now() - env.MODAL_REQUEST_TIMEOUT_MS - 120000,
  ).toISOString();
  const { error: staleError } = await db
    .from("gpu_generation_jobs")
    .update({ status: "UNKNOWN" })
    .eq("status", "RUNNING")
    .lt("updated_at", cutoff);
  if (staleError) throw staleError;
  const { data: failed, error: failedError } = await db
    .from("gpu_generation_jobs")
    .select("*")
    .eq("status", "FAILED")
    .eq("credit_reserved", true)
    .limit(20);
  if (failedError) throw failedError;
  for (const job of (failed ?? []) as Job[]) {
    try {
      await reverseCredits(`gpu:${job.id}:credits`, "GPU generation failed");
      await update(job.id, { credit_reserved: false });
    } catch {
      /* Retry settlement next pass. */
    }
  }
  const { data, error } = await db
    .from("gpu_generation_jobs")
    .select("*")
    .in("status", ["QUEUED", "UNKNOWN", "STORED"])
    .order("updated_at")
    .limit(20);
  if (error) throw error;
  for (const job of (data ?? []) as Job[]) {
    try {
      if (job.status === "QUEUED" && !job.bill_customer) continue;
      if (job.status === "UNKNOWN" && job.result) {
        const { data: blob } = await db.storage
          .from(env.SUPABASE_ASSET_BUCKET)
          .download(assetPath(job));
        if (blob) {
          await registerOutput(job, job.result, blob.size);
          await finish({ ...job, output_asset_id: job.id });
          continue;
        }
      }
      if (
        job.status === "UNKNOWN" &&
        Date.now() - new Date(job.created_at).getTime() > 24 * 60 * 60 * 1000
      ) {
        // No result after the recovery window: refund, but retain the idempotency tombstone.
        await update(job.id, {
          status: "FAILED",
          error_message:
            "Generation could not be recovered within 24 hours. Reserved credits have been released.",
          completed_at: new Date().toISOString(),
        });
        if (job.bill_customer && job.credit_reserved) {
          await reverseCredits(
            `gpu:${job.id}:credits`,
            "GPU recovery window expired",
          );
          await update(job.id, { credit_reserved: false });
        }
        continue;
      }
      if (job.status === "UNKNOWN" && !job.resume_url && !job.sdk_call_id) {
        await update(job.id, {});
        continue;
      }
      await processGpuJob(job.id);
    } catch {
      /* Persisted state is authoritative; another pass can settle/recover. */
    }
  }
}

export async function findGpuJobForWorkspace(id: string, workspaceId: string) {
  const { data, error } = await createSupabaseAdminClient()
    .from("gpu_generation_jobs")
    .select("*")
    .eq("id", id)
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (error) throw error;
  return data ? publicGpuJob(data as Job) : null;
}
