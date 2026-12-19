import { beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
const mocks = vi.hoisted(() => ({
  db: {} as Record<string, unknown>,
  reserve: vi.fn(),
  finalize: vi.fn(),
  reverse: vi.fn(),
  invoke: vi.fn(),
  env: {
    MODAL_ENABLED: "true",
    MODAL_TRANSPORT: "http",
    MODAL_QWEN_IMAGE_URL: "https://test.modal.run",
    MODAL_PROXY_TOKEN_ID: "wk-test",
    MODAL_PROXY_TOKEN_SECRET: "ws-test",
    MODAL_MAX_CONCURRENT_JOBS: 2,
    MODAL_MAX_USER_JOBS: 1,
    MODAL_REQUEST_TIMEOUT_MS: 1000,
    MODAL_ESTIMATED_GPU_COST_PER_SECOND: 0.0015,
    SUPABASE_ASSET_BUCKET: "assets",
  },
}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => mocks.db,
}));
vi.mock("@/lib/config/env", () => ({ getServerEnvironment: () => mocks.env }));
vi.mock("@/lib/billing/credits", () => ({
  reserveCredits: mocks.reserve,
  finalizeCredits: mocks.finalize,
  reverseCredits: mocks.reverse,
}));
vi.mock("@/lib/jobs/dispatch-generation-job", () => ({
  dispatchGenerationJob: vi.fn(async () => ({ dispatched: true })),
}));
vi.mock("@/lib/gpu/modal-http", async (original) => ({
  ...(await original<typeof import("@/lib/gpu/modal-http")>()),
  invokeModalHttp: mocks.invoke,
}));
import {
  createGpuJob,
  processGpuJob,
  reconcileGpuJobs,
  enqueueGpuJob,
  findGpuJobForWorkspace,
} from "@/lib/gpu/service";
import { AiMediaProviderError } from "@/lib/ai-media/errors";

type Row = Record<string, any>; // Mock database rows intentionally cover multiple tables.
const workspaceId = "10000000-0000-4000-8000-000000000001",
  brandId = "20000000-0000-4000-8000-000000000001",
  userId = "30000000-0000-4000-8000-000000000001";
const input = {
  workspaceId,
  brandId,
  userId,
  modelKey: "qwen-image-modal" as const,
  prompt: "A bakery",
  idempotencyKey: "test-request-1",
  includeBrandContext: false,
};
let tables: Record<string, Row[]>;
let files: Map<string, Buffer>;
let uploads: number;
function query(table: string) {
  let filters: Array<(r: Row) => boolean> = [];
  let operation = "select";
  let patch: Row = {};
  let ignored = false;
  const q: any = {
    select: () => q,
    eq: (key: string, value: unknown) => {
      filters.push((r) => r[key] === value);
      return q;
    },
    in: (key: string, values: unknown[]) => {
      filters.push((r) => values.includes(r[key]));
      return q;
    },
    lt: (key: string, value: string) => {
      filters.push((r) => r[key] < value);
      return q;
    },
    order: () => q,
    limit: () => q,
    insert: (value: Row) => {
      operation = "insert";
      patch = value;
      return q;
    },
    upsert: (value: Row, options: Row) => {
      operation = "upsert";
      patch = value;
      ignored = options?.ignoreDuplicates;
      return q;
    },
    update: (value: Row) => {
      operation = "update";
      patch = value;
      return q;
    },
    then: (resolve: (value: unknown) => unknown) =>
      Promise.resolve(run(false)).then(resolve),
    single: async () => run(true),
    maybeSingle: async () => run(true),
  };
  function run(single: boolean) {
    let rows = tables[table].filter((r) => filters.every((f) => f(r)));
    if (operation === "insert" || operation === "upsert") {
      const exists = tables[table].find((r) =>
        patch.id
          ? r.id === patch.id
          : r.workspace_id === patch.workspace_id &&
            r.idempotency_key === patch.idempotency_key,
      );
      if (exists && operation === "insert")
        return { data: null, error: { code: "23505" } };
      if (exists) {
        if (!ignored) Object.assign(exists, patch);
        rows = [exists];
      } else {
        const row = {
          id: randomUUID(),
          status: "QUEUED",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          credit_reserved: false,
          ...patch,
        };
        tables[table].push(row);
        rows = [row];
      }
    }
    if (operation === "update") rows.forEach((r) => Object.assign(r, patch));
    return {
      data: single
        ? rows[0]
          ? structuredClone(rows[0])
          : null
        : structuredClone(rows),
      error: null,
    };
  }
  return q;
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.env.MODAL_ENABLED = "true";
  tables = {
    brands: [
      {
        id: brandId,
        workspace_id: workspaceId,
        name: "Bakery",
        primary_colour: "red",
        accent_colour: "blue",
      },
    ],
    workspace_members: [
      { user_id: userId, workspace_id: workspaceId, status: "ACTIVE" },
    ],
    assets: [],
    gpu_generation_jobs: [],
    generation_jobs: [],
  };
  files = new Map();
  uploads = 0;
  mocks.db.from = query;
  mocks.db.rpc = vi.fn(async (_: string, args: Row) => {
    const job = tables.gpu_generation_jobs.find((j) => j.id === args.p_id)!;
    const active = tables.gpu_generation_jobs.filter((j) =>
      ["RUNNING", "UNKNOWN"].includes(j.status),
    );
    if (
      job.status !== "QUEUED" ||
      active.length >= args.p_global_limit ||
      active.filter((j) => j.user_id === job.user_id).length >=
        args.p_user_limit
    )
      return { data: false, error: null };
    job.status = "RUNNING";
    job.started_at = new Date().toISOString();
    return { data: true, error: null };
  });
  mocks.db.storage = {
    from: () => ({
      upload: vi.fn(async (path: string, bytes: Buffer) => {
        uploads++;
        files.set(path, bytes);
        return { error: null };
      }),
      download: vi.fn(async (path: string) => ({
        data: files.has(path)
          ? new Blob([new Uint8Array(files.get(path)!)])
          : null,
        error: files.has(path) ? null : new Error("missing"),
      })),
      createSignedUrl: vi.fn(async () => ({
        data: { signedUrl: "https://storage.test/signed" },
        error: null,
      })),
    }),
  };
  mocks.invoke.mockResolvedValue({
    bytes: Buffer.from("png"),
    mimeType: "image/png",
    width: 16,
    height: 20,
    model: "Qwen/Qwen-Image",
    latencyMs: 123,
  });
  mocks.reserve.mockResolvedValue({});
  mocks.finalize.mockResolvedValue(undefined);
  mocks.reverse.mockResolvedValue(undefined);
});
describe("Persistent GPU lifecycle (mocked providers/storage/billing)", () => {
  it("reserves credits, stores a customer-owned asset, then finalizes once and reuses output", async () => {
    const job = await createGpuJob(input);
    const result = await processGpuJob(job.id);
    expect(result.bytes.toString()).toBe("png");
    expect(mocks.reserve).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId,
        userId,
        idempotencyKey: `gpu:${job.id}:credits`,
      }),
    );
    expect(tables.assets[0]).toMatchObject({
      id: job.id,
      workspace_id: workspaceId,
      brand_id: brandId,
      type: "GENERATED_IMAGE",
      metadata: expect.objectContaining({ costIsFinal: false, latencyMs: 123 }),
    });
    expect(files.keys().next().value).toBe(
      `workspaces/${workspaceId}/brands/${brandId}/generated/${job.id}.png`,
    );
    await processGpuJob(job.id);
    expect(mocks.invoke).toHaveBeenCalledTimes(1);
    expect(uploads).toBe(1);
    expect(mocks.finalize).toHaveBeenCalledTimes(1);
  });
  it("deduplicates queue submissions and rejects a changed request under the same key", async () => {
    const first = await enqueueGpuJob(input);
    const second = await enqueueGpuJob(input);
    expect(second.id).toBe(first.id);
    expect(tables.generation_jobs).toHaveLength(1);
    await expect(
      createGpuJob({ ...input, prompt: "Different" }),
    ).rejects.toMatchObject({ code: "INVALID_REQUEST" });
  });
  it("rejects cross-workspace brands, inactive members and foreign source assets before billing", async () => {
    await expect(
      createGpuJob({ ...input, workspaceId: randomUUID() }),
    ).rejects.toThrow("Brand");
    tables.workspace_members[0]!.status = "INACTIVE";
    await expect(createGpuJob(input)).rejects.toThrow("Customer");
    tables.workspace_members[0]!.status = "ACTIVE";
    await expect(
      createGpuJob({ ...input, sourceAssetId: randomUUID() }),
    ).rejects.toThrow("Source image");
    expect(mocks.reserve).not.toHaveBeenCalled();
    expect(mocks.invoke).not.toHaveBeenCalled();
  });
  it("does not expose another workspace's job", async () => {
    const job = await createGpuJob(input);
    expect(await findGpuJobForWorkspace(job.id, randomUUID())).toBeNull();
  });
  it("stops new generation when the kill switch is off", async () => {
    const job = await createGpuJob(input);
    mocks.env.MODAL_ENABLED = "false";
    await expect(processGpuJob(job.id)).rejects.toMatchObject({
      code: "CONFIGURATION",
    });
    expect(mocks.invoke).not.toHaveBeenCalled();
  });
  it("does not run a second POST on timeout or worker retry", async () => {
    mocks.invoke.mockRejectedValue(new Error("connection lost"));
    const job = await createGpuJob(input);
    await expect(processGpuJob(job.id)).rejects.toThrow();
    expect(tables.gpu_generation_jobs[0]!.status).toBe("UNKNOWN");
    await expect(processGpuJob(job.id)).rejects.toThrow();
    await reconcileGpuJobs();
    expect(mocks.invoke).toHaveBeenCalledTimes(1);
    expect(mocks.reverse).not.toHaveBeenCalled();
    expect(mocks.finalize).not.toHaveBeenCalled();
  });
  it("resumes a saved result URL without submitting a fresh request", async () => {
    mocks.invoke.mockImplementationOnce(async (request) => {
      await request.onResumeUrl("https://test.modal.run?result=1");
      throw new Error("timeout");
    });
    const job = await createGpuJob(input);
    await expect(processGpuJob(job.id)).rejects.toThrow();
    await processGpuJob(job.id);
    expect(mocks.invoke.mock.calls[1]![0].resumeUrl).toBe(
      "https://test.modal.run?result=1",
    );
    expect(tables.gpu_generation_jobs[0]!.status).toBe("SUCCEEDED");
  });
  it("recovers billing after storage succeeds without another GPU call", async () => {
    mocks.finalize.mockRejectedValueOnce(new Error("billing unavailable"));
    const job = await createGpuJob(input);
    await expect(processGpuJob(job.id)).rejects.toThrow("billing unavailable");
    expect(tables.gpu_generation_jobs[0]!.status).toBe("STORED");
    await processGpuJob(job.id);
    expect(mocks.invoke).toHaveBeenCalledTimes(1);
    expect(uploads).toBe(1);
    expect(mocks.reverse).not.toHaveBeenCalled();
  });
  it("refunds definite HTTP rejections and never retries them", async () => {
    mocks.invoke.mockRejectedValue(
      new AiMediaProviderError({ code: "FAILED", status: 401 } as any),
    );
    const job = await createGpuJob(input);
    await expect(processGpuJob(job.id)).rejects.toThrow();
    expect(tables.gpu_generation_jobs[0]!.status).toBe("FAILED");
    expect(mocks.reverse).toHaveBeenCalled();
    await expect(processGpuJob(job.id)).rejects.toThrow();
    expect(mocks.invoke).toHaveBeenCalledTimes(1);
  });
  it("does not call the provider when credits are insufficient", async () => {
    mocks.reserve.mockRejectedValue(new Error("insufficient credits"));
    const job = await createGpuJob(input);
    await expect(processGpuJob(job.id)).rejects.toThrow("insufficient credits");
    expect(mocks.invoke).not.toHaveBeenCalled();
  });
  it("honours capacity denial before spending credits", async () => {
    const first = await createGpuJob(input);
    tables.gpu_generation_jobs[0]!.status = "RUNNING";
    const second = await createGpuJob({
      ...input,
      idempotencyKey: "second-request",
    });
    await expect(processGpuJob(second.id)).rejects.toMatchObject({
      code: "RATE_LIMITED",
    });
    expect(mocks.reserve).not.toHaveBeenCalled();
    expect(mocks.invoke).not.toHaveBeenCalled();
    expect(first.id).not.toBe(second.id);
  });
});
