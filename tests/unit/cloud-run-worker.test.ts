import { generateKeyPairSync } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createServiceAccountJwt,
  enqueueCloudTask,
  parseServiceAccountJson,
  resetCloudTasksTokenCache,
  WORKER_TOKEN_HEADER,
} from "@/lib/jobs/cloud-tasks-client";
import {
  createCloudRunWorkerHandler,
  isAuthorizedWorkerRequest,
} from "@/lib/jobs/cloud-run-worker-handler";
import {
  dispatchGenerationJob,
  isCloudRunJobsEnabled,
} from "@/lib/jobs/dispatch-generation-job";
import type { ClaimedGenerationJob } from "@/lib/jobs/types";

const JOB_ID = "11111111-1111-4111-8111-111111111111";
const WORKER_SECRET = "test-cloud-run-worker-secret-1234567890";

function makeTestServiceAccount() {
  const { privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  return {
    client_email: "enqueuer@brandforge-test.iam.gserviceaccount.com",
    private_key: privateKey,
    token_uri: "https://oauth2.googleapis.com/token",
  };
}

function makeClaimedJob(overrides: Partial<ClaimedGenerationJob> = {}): ClaimedGenerationJob {
  return {
    id: JOB_ID,
    project_id: null,
    job_type: "CREATIVE_PLANNING",
    idempotency_key: "idem-1",
    input_payload: {},
    workspace_id: "22222222-2222-4222-8222-222222222222",
    status: "PROCESSING",
    ...overrides,
  };
}

describe("Google Cloud Tasks client", () => {
  beforeEach(() => {
    resetCloudTasksTokenCache();
  });

  it("parses both raw JSON and base64-encoded service account keys", () => {
    const sa = makeTestServiceAccount();
    const raw = JSON.stringify(sa);
    const encoded = Buffer.from(raw, "utf8").toString("base64");

    expect(parseServiceAccountJson(raw).client_email).toBe(sa.client_email);
    expect(parseServiceAccountJson(encoded).client_email).toBe(sa.client_email);

    const jwt = createServiceAccountJwt(sa, 1_700_000_000);
    expect(jwt.split(".")).toHaveLength(3);
  });

  it("enqueues a Cloud Task with worker token, OIDC config, and cached OAuth token", async () => {
    const sa = makeTestServiceAccount();
    const calls: Array<{ url: string; init?: RequestInit }> = [];

    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      calls.push({ url, init });
      if (url.includes("oauth2.googleapis.com/token")) {
        return new Response(
          JSON.stringify({ access_token: "ya29.test-token", expires_in: 3600 }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          name: "projects/bf/locations/europe-west1/queues/q/tasks/123",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const first = await enqueueCloudTask({
      projectId: "bf",
      location: "europe-west1",
      queue: "brandforge-generation-jobs",
      targetUrl: "https://worker.example.run.app/workers/process-generation-job",
      payload: { jobId: JOB_ID, jobType: "CREATIVE_PLANNING" },
      workerSecret: WORKER_SECRET,
      oidcServiceAccountEmail: "invoker@bf.iam.gserviceaccount.com",
      serviceAccountJson: JSON.stringify(sa),
      fetchImpl: mockFetch,
    });

    expect(first.taskName).toBe(
      "projects/bf/locations/europe-west1/queues/q/tasks/123",
    );
    expect(calls).toHaveLength(2);

    const taskRequest = calls[1];
    expect(taskRequest.url).toBe(
      "https://cloudtasks.googleapis.com/v2/projects/bf/locations/europe-west1/queues/brandforge-generation-jobs/tasks",
    );
    const parsedTask = JSON.parse(String(taskRequest.init?.body)) as {
      task: {
        dispatchDeadline: string;
        httpRequest: {
          url: string;
          headers: Record<string, string>;
          body: string;
          oidcToken?: { serviceAccountEmail: string; audience: string };
        };
      };
    };
    expect(parsedTask.task.dispatchDeadline).toBe("1800s");
    expect(parsedTask.task.httpRequest.headers[WORKER_TOKEN_HEADER]).toBe(
      WORKER_SECRET,
    );
    expect(parsedTask.task.httpRequest.oidcToken).toEqual({
      serviceAccountEmail: "invoker@bf.iam.gserviceaccount.com",
      audience: "https://worker.example.run.app",
    });
    expect(
      JSON.parse(
        Buffer.from(parsedTask.task.httpRequest.body, "base64").toString("utf8"),
      ),
    ).toEqual({ jobId: JOB_ID, jobType: "CREATIVE_PLANNING" });

    // Second enqueue should reuse cached OAuth token (only 1 additional fetch call).
    await enqueueCloudTask({
      projectId: "bf",
      location: "europe-west1",
      queue: "brandforge-generation-jobs",
      targetUrl: "https://worker.example.run.app/workers/process-generation-job",
      payload: { jobId: JOB_ID },
      serviceAccountJson: JSON.stringify(sa),
      fetchImpl: mockFetch,
    });
    expect(calls).toHaveLength(3);
  });
});

describe("dispatchGenerationJob", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetCloudTasksTokenCache();
    delete process.env.FEATURE_CLOUD_RUN_JOBS;
    delete process.env.CLOUD_RUN_WORKER_URL;
    delete process.env.CLOUD_RUN_WORKER_SECRET;
    delete process.env.CLOUD_RUN_DIRECT_DISPATCH;
    delete process.env.GOOGLE_CLOUD_PROJECT;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  it("is a safe no-op when Cloud Run offload is disabled", async () => {
    expect(isCloudRunJobsEnabled()).toBe(false);
    const result = await dispatchGenerationJob({
      jobId: JOB_ID,
      jobType: "CREATIVE_PLANNING",
    });
    expect(result).toEqual({ dispatched: false, reason: "cloud-run-disabled" });
  });

  it("supports direct local worker dispatch when CLOUD_RUN_DIRECT_DISPATCH=true", async () => {
    process.env.FEATURE_CLOUD_RUN_JOBS = "true";
    process.env.CLOUD_RUN_DIRECT_DISPATCH = "true";
    process.env.CLOUD_RUN_WORKER_URL = "http://127.0.0.1:8080/";
    process.env.CLOUD_RUN_WORKER_SECRET = WORKER_SECRET;

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ status: "completed" }), { status: 200 }));

    const result = await dispatchGenerationJob({
      jobId: JOB_ID,
      jobType: "BUSINESS_FAST_SCAN",
    });

    expect(result).toEqual({
      dispatched: true,
      transport: "cloud-run-direct",
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      "http://127.0.0.1:8080/workers/process-generation-job",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          [WORKER_TOKEN_HEADER]: WORKER_SECRET,
        }),
      }),
    );
  });
});

describe("Cloud Run HTTP worker handler", () => {
  it("authorizes via X-BrandForge-Worker-Token or Authorization Bearer", () => {
    expect(
      isAuthorizedWorkerRequest(
        { "x-brandforge-worker-token": WORKER_SECRET },
        [WORKER_SECRET],
      ),
    ).toBe(true);
    expect(
      isAuthorizedWorkerRequest(
        { authorization: `Bearer ${WORKER_SECRET}` },
        [WORKER_SECRET],
      ),
    ).toBe(true);
    expect(
      isAuthorizedWorkerRequest({ authorization: "Bearer wrong" }, [
        WORKER_SECRET,
      ]),
    ).toBe(false);
  });

  it("serves health checks and rejects unauthorized or invalid worker requests", async () => {
    const worker = createCloudRunWorkerHandler({
      workerId: "cloud-run-test",
      workerSecret: WORKER_SECRET,
      recordHeartbeat: async () => undefined,
    });

    const health = await worker.handle({
      method: "GET",
      pathname: "/health",
      headers: {},
      rawBody: "",
    });
    expect(health.status).toBe(200);
    expect(health.body.ok).toBe(true);

    const unauth = await worker.handle({
      method: "POST",
      pathname: "/workers/process-generation-job",
      headers: {},
      rawBody: JSON.stringify({ jobId: JOB_ID }),
    });
    expect(unauth.status).toBe(401);

    const badPayload = await worker.handle({
      method: "POST",
      pathname: "/workers/process-generation-job",
      headers: { [WORKER_TOKEN_HEADER]: WORKER_SECRET },
      rawBody: JSON.stringify({ jobId: "not-a-uuid" }),
    });
    expect(badPayload.status).toBe(400);
  });

  it("returns 200 on completed/skipped/terminal-failed jobs and 503 when re-queued for retry", async () => {
    const job = makeClaimedJob();
    let claimResult: ClaimedGenerationJob | null = job;
    let processResult: { ok: boolean; result?: unknown } = {
      ok: true,
      result: { created: 1 },
    };
    let postStatus: string | null = "SUCCEEDED";

    const worker = createCloudRunWorkerHandler({
      workerId: "cloud-run-test",
      workerSecret: WORKER_SECRET,
      claimById: async () => claimResult,
      processJob: async () => processResult,
      getJobStatus: async () => postStatus,
      recordHeartbeat: async () => undefined,
    });

    const completed = await worker.handle({
      method: "POST",
      pathname: "/workers/process-generation-job",
      headers: { [WORKER_TOKEN_HEADER]: WORKER_SECRET },
      rawBody: JSON.stringify({ jobId: JOB_ID, jobType: "CREATIVE_PLANNING" }),
    });
    expect(completed.status).toBe(200);
    expect(completed.body.status).toBe("completed");

    // Re-queued transient failure -> 503 so Cloud Tasks backs off & retries.
    processResult = { ok: false };
    postStatus = "QUEUED";
    const retryable = await worker.handle({
      method: "POST",
      pathname: "/workers/process-generation-job",
      headers: { [WORKER_TOKEN_HEADER]: WORKER_SECRET },
      rawBody: JSON.stringify({ jobId: JOB_ID }),
    });
    expect(retryable.status).toBe(503);
    expect(retryable.body.status).toBe("retry");

    // Terminal failure -> 200 so Cloud Tasks does not retry infinitely.
    postStatus = "FAILED";
    const terminal = await worker.handle({
      method: "POST",
      pathname: "/workers/process-generation-job",
      headers: { [WORKER_TOKEN_HEADER]: WORKER_SECRET },
      rawBody: JSON.stringify({ jobId: JOB_ID }),
    });
    expect(terminal.status).toBe(200);
    expect(terminal.body.status).toBe("failed");

    // Already claimed / completed -> 200 skipped.
    claimResult = null;
    const skipped = await worker.handle({
      method: "POST",
      pathname: "/workers/process-generation-job",
      headers: { [WORKER_TOKEN_HEADER]: WORKER_SECRET },
      rawBody: JSON.stringify({ jobId: JOB_ID }),
    });
    expect(skipped.status).toBe(200);
    expect(skipped.body.status).toBe("skipped");
  });

  it("drains queued jobs on /workers/drain-generation-queue", async () => {
    const queue = [
      makeClaimedJob({ id: "11111111-1111-4111-8111-111111111111" }),
      makeClaimedJob({ id: "22222222-2222-4222-8222-222222222222" }),
    ];
    const worker = createCloudRunWorkerHandler({
      workerId: "cloud-run-drain",
      workerSecret: WORKER_SECRET,
      claimNext: async () => queue.shift() ?? null,
      processJob: async ({ job }) => ({
        ok: job.id === "11111111-1111-4111-8111-111111111111",
      }),
      recordHeartbeat: async () => undefined,
    });

    const response = await worker.handle({
      method: "POST",
      pathname: "/workers/drain-generation-queue",
      headers: { [WORKER_TOKEN_HEADER]: WORKER_SECRET },
      rawBody: JSON.stringify({ maxJobs: 3 }),
    });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ processed: 2, completed: 1, failed: 1 });
  });
});
