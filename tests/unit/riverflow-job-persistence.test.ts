import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import type {
  AiImageGenerationResult,
  AiImageModelCapabilities,
} from "@/lib/ai-image/contracts";
import { riverflowError } from "@/lib/ai-image/errors";
import {
  createRiverflowGeneration,
  type RiverflowGenerationCreationDependencies,
} from "@/lib/ai-image/jobs/generation-service";
import {
  buildRiverflowIdempotencyKey,
  cancellationDisposition,
  canTransitionAiImageGeneration,
  hashRiverflowPrompt,
  persistentCostFields,
  sanitizedRiverflowRequestMetadata,
  type InternalRiverflowGenerationRequest,
} from "@/lib/ai-image/jobs/generation-record";
import {
  buildRiverflowOutputPath,
  MAX_PERSISTED_AI_IMAGE_BYTES,
} from "@/lib/ai-image/jobs/output-storage";
import {
  failRiverflowGenerationJob,
  processRiverflowGenerationJob,
  RiverflowJobExecutionError,
  type RiverflowGenerationForWorker,
  type RiverflowJobProcessorDependencies,
  type RiverflowWorkerRepository,
} from "@/lib/ai-image/jobs/riverflow-job-processor";

const ids = {
  user: "10000000-0000-4000-8000-000000000001",
  workspace: "20000000-0000-4000-8000-000000000002",
  brand: "30000000-0000-4000-8000-000000000003",
  testWorkspace: "40000000-0000-4000-8000-000000000004",
  session: "50000000-0000-4000-8000-000000000005",
  attempt: "60000000-0000-4000-8000-000000000006",
  reference: "70000000-0000-4000-8000-000000000007",
  generation: "80000000-0000-4000-8000-000000000008",
  job: "90000000-0000-4000-8000-000000000009",
  asset: "a0000000-0000-4000-8000-00000000000a",
};

function creationRequest(
  overrides: Partial<InternalRiverflowGenerationRequest> = {},
): InternalRiverflowGenerationRequest {
  return {
    workspaceId: ids.workspace,
    brandId: ids.brand,
    internalTestWorkspaceId: ids.testWorkspace,
    internalTestSessionId: ids.session,
    internalTestAttemptId: ids.attempt,
    model: "sourceful/riverflow-v2.5-fast",
    modelAlias: "STANDARD",
    prompt:
      "System constraints. Confirmed business facts. Creative request. Visual direction. Authenticity restrictions. Negative constraints.",
    promptVersion: "riverflow-f3-v1",
    candidateCount: 1,
    candidateIndex: 0,
    resolution: "1K",
    outputFormat: "png",
    referenceAssets: [],
    providerOptions: {},
    metadata: { ignoredPrivateValue: "must-not-persist" },
    createdBy: ids.user,
    ...overrides,
  };
}

function capabilities(): AiImageModelCapabilities {
  return {
    model: "sourceful/riverflow-v2.5-fast",
    resolution: { type: "enum", values: ["1K", "2K"] },
    outputFormat: { type: "enum", values: ["png", "jpeg", "webp"] },
    candidateCount: { type: "range", min: 1, max: 1 },
    referenceCount: { type: "range", min: 0, max: 4 },
    providerOptions: { sourceful: ["scoring_prompt"] },
    source: "RUNTIME_ENDPOINT",
  };
}

function creationDependencies(
  overrides: Partial<RiverflowGenerationCreationDependencies> = {},
): RiverflowGenerationCreationDependencies {
  return {
    flags: { provider: true, adminTesting: true },
    provider: {
      getCapabilities: vi.fn().mockResolvedValue(capabilities()),
      estimateCost: vi.fn().mockResolvedValue({
        kind: "ESTIMATE",
        amount: 0.02,
        currency: "USD",
        pricingSource: "RUNTIME_ENDPOINT",
        pricingLines: [],
        isFinal: false,
        model: "sourceful/riverflow-v2.5-fast",
        resolution: "1K",
        outputCount: 1,
      }),
    },
    repository: {
      findByIdempotencyKey: vi.fn().mockResolvedValue(null),
      enqueue: vi.fn().mockImplementation(async (input) => ({
        generationId: input.generationId,
        jobId: input.jobId,
        status: "QUEUED",
        idempotentlyReused: false,
      })),
    },
    authorize: vi.fn().mockResolvedValue({
      workspaceId: ids.workspace,
      brandId: ids.brand,
      status: "ACTIVE",
      publishingDisabled: true,
    }),
    validateReferences: vi.fn().mockResolvedValue(undefined),
    randomId: vi
      .fn()
      .mockReturnValueOnce(ids.generation)
      .mockReturnValueOnce(ids.job),
    ...overrides,
  };
}

function workerGeneration(
  overrides: Partial<RiverflowGenerationForWorker> = {},
): RiverflowGenerationForWorker {
  return {
    id: ids.generation,
    workspaceId: ids.workspace,
    brandId: ids.brand,
    internalTestWorkspaceId: ids.testWorkspace,
    internalTestSessionId: ids.session,
    internalTestAttemptId: ids.attempt,
    generationJobId: ids.job,
    provider: "openrouter",
    model: "sourceful/riverflow-v2.5-fast",
    modelAlias: "STANDARD",
    promptVersion: "riverflow-f3-v1",
    promptHash: hashRiverflowPrompt("bounded prompt"),
    prompt: "bounded prompt",
    requestType: "TEXT_TO_IMAGE",
    status: "QUEUED",
    candidateIndex: 0,
    idempotencyKey: "riverflow:1234567890123456789012345678901234567890",
    references: [],
    requestedResolution: "1K",
    requestedOutputFormat: "png",
    providerOptions: {},
    costIsFinal: false,
    warningCodes: [],
    retryCount: 0,
    ...overrides,
  };
}

function providerResult(
  overrides: Partial<AiImageGenerationResult> = {},
): AiImageGenerationResult {
  return {
    provider: "openrouter",
    model: "sourceful/riverflow-v2.5-fast",
    providerRequestId: "or-request-1",
    outputs: [
      {
        bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
        mimeType: "image/png",
        width: 1024,
        height: 1024,
        checksumSha256: "a".repeat(64),
      },
    ],
    actualCost: {
      kind: "ACTUAL",
      amount: 0.021,
      currency: "USD",
      pricingSource: "PROVIDER_USAGE",
      pricingLines: [],
      isFinal: true,
      model: "sourceful/riverflow-v2.5-fast",
      resolution: "1K",
      outputCount: 1,
    },
    durationMs: 1200,
    metadata: { warnings: [] },
    ...overrides,
  };
}

function workerDependencies(
  generation = workerGeneration(),
  generate = vi.fn().mockResolvedValue(providerResult()),
) {
  const transitions: Array<[string, string]> = [];
  const repository: RiverflowWorkerRepository = {
    load: vi.fn().mockResolvedValue(generation),
    transition: vi.fn().mockImplementation(async (_id, from, to) => {
      transitions.push([from, to]);
    }),
    persistProviderResult: vi.fn().mockResolvedValue(undefined),
    cancellationRequested: vi.fn().mockResolvedValue(false),
    completeWithAsset: vi.fn().mockResolvedValue(ids.asset),
    fail: vi.fn().mockResolvedValue(undefined),
  };
  const events: string[] = [];
  const dependencies: RiverflowJobProcessorDependencies = {
    repository,
    storage: {
      store: vi.fn().mockResolvedValue({
        bucket: "brandforge-assets",
        path: buildRiverflowOutputPath({
          workspaceId: ids.workspace,
          brandId: ids.brand,
          generationId: ids.generation,
          candidateIndex: 0,
          mimeType: "image/png",
        }),
      }),
    },
    providerFor: vi.fn().mockReturnValue({ generate }),
    heartbeat: vi.fn().mockResolvedValue(undefined),
    randomId: () => ids.asset,
    now: vi.fn().mockReturnValueOnce(100).mockReturnValue(1400),
    log: (event) => events.push(event),
  };
  return { dependencies, repository, generate, transitions, events };
}

describe("Riverflow persistent generation model", () => {
  it("validates and hashes a bounded generation request deterministically", () => {
    const first = creationRequest({
      providerOptions: { sourceful: { scoring_prompt: "quality" } },
    });
    const second = creationRequest({
      providerOptions: { sourceful: { scoring_prompt: "quality" } },
      metadata: { changed: "not part of the key" },
    });
    expect(buildRiverflowIdempotencyKey(first)).toBe(
      buildRiverflowIdempotencyKey(second),
    );
    expect(buildRiverflowIdempotencyKey(first)).toMatch(
      /^riverflow:[0-9a-f]{64}$/,
    );
  });

  it("includes ordered reference identity and roles in idempotency", () => {
    const one = creationRequest({
      referenceAssets: [{ assetId: ids.reference, role: "LOGO", order: 0 }],
    });
    const two = creationRequest({
      referenceAssets: [
        { assetId: ids.reference, role: "BRAND_REFERENCE", order: 0 },
      ],
    });
    expect(buildRiverflowIdempotencyKey(one)).not.toBe(
      buildRiverflowIdempotencyKey(two),
    );
  });

  it("persists only bounded safe request metadata", () => {
    const metadata = sanitizedRiverflowRequestMetadata(creationRequest());
    expect(metadata).toMatchObject({
      promptVersion: "riverflow-f3-v1",
      referenceCount: 0,
      promptCharacters: expect.any(Number),
      promptHash: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    expect(JSON.stringify(metadata)).not.toContain("Confirmed business facts");
    expect(JSON.stringify(metadata)).not.toContain("ignoredPrivateValue");
  });

  it("enforces valid lifecycle transitions", () => {
    expect(canTransitionAiImageGeneration("QUEUED", "VALIDATING")).toBe(true);
    expect(canTransitionAiImageGeneration("VALIDATING", "SUBMITTING")).toBe(
      true,
    );
    expect(canTransitionAiImageGeneration("STORING", "COMPLETED")).toBe(true);
    expect(canTransitionAiImageGeneration("FAILED", "QUEUED")).toBe(true);
  });

  it("rejects terminal and skipped lifecycle transitions", () => {
    expect(canTransitionAiImageGeneration("COMPLETED", "STORING")).toBe(false);
    expect(canTransitionAiImageGeneration("CANCELLED", "QUEUED")).toBe(false);
    expect(canTransitionAiImageGeneration("QUEUED", "GENERATING")).toBe(false);
  });

  it("classifies cancellation before and after submission", () => {
    expect(cancellationDisposition("QUEUED")).toEqual({
      allowed: true,
      beforeProviderSubmission: true,
    });
    expect(cancellationDisposition("GENERATING")).toEqual({
      allowed: true,
      beforeProviderSubmission: false,
    });
    expect(cancellationDisposition("COMPLETED").allowed).toBe(false);
  });

  it("maps actual and missing provider cost without inventing amounts", () => {
    expect(
      persistentCostFields({
        amount: 0.03,
        currency: "USD",
        isFinal: true,
        outputCount: 1,
        resolution: "1K",
      }),
    ).toMatchObject({
      actual_provider_cost: 0.03,
      cost_currency: "USD",
      cost_is_final: true,
      cost_output_count: 1,
      cost_resolution: "1K",
    });
    expect(
      persistentCostFields({ amount: undefined, outputCount: 1 }),
    ).toMatchObject({
      actual_provider_cost: null,
      cost_currency: null,
      cost_is_final: false,
      warning_codes: ["PROVIDER_COST_UNAVAILABLE"],
    });
  });
});

describe("Riverflow job creation service", () => {
  it("requires both provider and admin-testing feature flags", async () => {
    await expect(
      createRiverflowGeneration(
        creationRequest(),
        creationDependencies({
          flags: { provider: false, adminTesting: false },
        }),
      ),
    ).rejects.toMatchObject({ code: "RIVERFLOW_FEATURE_DISABLED" });
    await expect(
      createRiverflowGeneration(
        creationRequest(),
        creationDependencies({
          flags: { provider: true, adminTesting: false },
        }),
      ),
    ).rejects.toMatchObject({ code: "RIVERFLOW_ADMIN_TESTING_DISABLED" });
  });

  it("requires the authorized internal workspace, brand, and safety mode", async () => {
    await expect(
      createRiverflowGeneration(
        creationRequest(),
        creationDependencies({
          authorize: vi.fn().mockResolvedValue({
            workspaceId: ids.workspace,
            brandId: "b0000000-0000-4000-8000-00000000000b",
            status: "ACTIVE",
            publishingDisabled: true,
          }),
        }),
      ),
    ).rejects.toMatchObject({ code: "REFERENCE_ASSET_CROSS_TENANT" });
  });

  it("validates capabilities and references before enqueue", async () => {
    const dependencies = creationDependencies();
    await createRiverflowGeneration(
      creationRequest({
        referenceAssets: [{ assetId: ids.reference, role: "LOGO", order: 0 }],
      }),
      dependencies,
    );
    expect(dependencies.provider.getCapabilities).toHaveBeenCalledOnce();
    expect(dependencies.validateReferences).toHaveBeenCalledWith(
      { workspaceId: ids.workspace, brandId: ids.brand },
      [{ assetId: ids.reference, role: "LOGO", order: 0 }],
      4,
    );
    expect(dependencies.repository.enqueue).toHaveBeenCalledOnce();
  });

  it("rejects unsupported runtime options before enqueue", async () => {
    const dependencies = creationDependencies();
    await expect(
      createRiverflowGeneration(
        creationRequest({ resolution: "4K" }),
        dependencies,
      ),
    ).rejects.toMatchObject({
      code: "AI_IMAGE_RESOLUTION_NOT_SUPPORTED",
    });
    expect(dependencies.repository.enqueue).not.toHaveBeenCalled();
  });

  it("reuses completed and active idempotent records without enqueueing", async () => {
    for (const status of ["COMPLETED", "GENERATING"] as const) {
      const dependencies = creationDependencies({
        repository: {
          findByIdempotencyKey: vi.fn().mockResolvedValue({
            generationId: ids.generation,
            jobId: ids.job,
            status,
            outputAssetId: status === "COMPLETED" ? ids.asset : undefined,
            idempotentlyReused: false,
          }),
          enqueue: vi.fn(),
        },
      });
      const result = await createRiverflowGeneration(
        creationRequest(),
        dependencies,
      );
      expect(result.idempotentlyReused).toBe(true);
      expect(dependencies.repository.enqueue).not.toHaveBeenCalled();
      expect(dependencies.provider.getCapabilities).not.toHaveBeenCalled();
    }
  });

  it("creates one durable generation and one existing queue job", async () => {
    const dependencies = creationDependencies();
    const result = await createRiverflowGeneration(
      creationRequest(),
      dependencies,
    );
    expect(result).toEqual({
      generationId: ids.generation,
      jobId: ids.job,
      status: "QUEUED",
      idempotentlyReused: false,
    });
    expect(dependencies.repository.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        generationId: ids.generation,
        jobId: ids.job,
        promptHash: expect.stringMatching(/^[0-9a-f]{64}$/),
      }),
    );
  });
});

describe("Riverflow background worker", () => {
  it("processes one provider request, stores privately, and completes an asset", async () => {
    const setup = workerDependencies();
    const result = await processRiverflowGenerationJob(
      {
        generationId: ids.generation,
        jobId: ids.job,
        workerId: "worker-1",
      },
      setup.dependencies,
    );
    expect(setup.generate).toHaveBeenCalledOnce();
    expect(setup.transitions).toEqual([
      ["QUEUED", "VALIDATING"],
      ["VALIDATING", "SUBMITTING"],
      ["SUBMITTING", "GENERATING"],
      ["GENERATING", "DECODING"],
      ["DECODING", "STORING"],
    ]);
    expect(setup.dependencies.storage.store).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId: ids.workspace,
        brandId: ids.brand,
        generationId: ids.generation,
      }),
    );
    expect(setup.repository.completeWithAsset).toHaveBeenCalledWith(
      expect.objectContaining({
        assetId: ids.asset,
        bucket: "brandforge-assets",
      }),
    );
    expect(result.outputAssetId).toBe(ids.asset);
    expect(setup.events).toEqual(
      expect.arrayContaining([
        "riverflow_job_claimed",
        "riverflow_validation_started",
        "riverflow_provider_submitted",
        "riverflow_provider_completed",
        "riverflow_output_decoded",
        "riverflow_output_stored",
        "riverflow_asset_created",
        "riverflow_generation_completed",
      ]),
    );
  });

  it("persists final USD provider cost and provider request ID", async () => {
    const setup = workerDependencies();
    await processRiverflowGenerationJob(
      {
        generationId: ids.generation,
        jobId: ids.job,
        workerId: "worker-1",
      },
      setup.dependencies,
    );
    expect(setup.repository.persistProviderResult).toHaveBeenCalledWith(
      ids.generation,
      expect.objectContaining({
        providerRequestId: "or-request-1",
        actualCost: expect.objectContaining({
          amount: 0.021,
          currency: "USD",
          isFinal: true,
        }),
      }),
    );
  });

  it("persists a safe missing-cost warning", async () => {
    const setup = workerDependencies(
      workerGeneration(),
      vi.fn().mockResolvedValue(
        providerResult({
          actualCost: undefined,
          metadata: {
            warnings: [{ code: "PROVIDER_COST_UNAVAILABLE" }],
          },
        }),
      ),
    );
    await processRiverflowGenerationJob(
      {
        generationId: ids.generation,
        jobId: ids.job,
        workerId: "worker-1",
      },
      setup.dependencies,
    );
    expect(setup.repository.persistProviderResult).toHaveBeenCalledWith(
      ids.generation,
      expect.objectContaining({
        actualCost: undefined,
        warnings: ["PROVIDER_COST_UNAVAILABLE"],
      }),
    );
  });

  it("maintains an explicit heartbeat during long work", async () => {
    const setup = workerDependencies();
    await processRiverflowGenerationJob(
      {
        generationId: ids.generation,
        jobId: ids.job,
        workerId: "worker-1",
      },
      setup.dependencies,
    );
    expect(setup.dependencies.heartbeat).toHaveBeenCalledTimes(2);
  });

  it("persists provider cost but withholds output when cancellation arrives after submission", async () => {
    const setup = workerDependencies();
    setup.repository.cancellationRequested = vi.fn().mockResolvedValue(true);
    let caught: unknown;
    try {
      await processRiverflowGenerationJob(
        {
          generationId: ids.generation,
          jobId: ids.job,
          workerId: "worker-1",
        },
        setup.dependencies,
      );
    } catch (error) {
      caught = error;
    }
    expect(caught).toMatchObject({
      code: "RIVERFLOW_GENERATION_CANCELLED",
      retryable: false,
    });
    expect(setup.repository.persistProviderResult).toHaveBeenCalledOnce();
    expect(setup.dependencies.storage.store).not.toHaveBeenCalled();
    await failRiverflowGenerationJob(
      {
        generationId: ids.generation,
        jobId: ids.job,
        workerId: "worker-1",
        error: caught,
      },
      setup.repository,
    );
    expect(setup.repository.fail).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "RIVERFLOW_GENERATION_CANCELLED",
        retryable: false,
      }),
    );
  });

  it("reuses an already completed generation without provider or storage", async () => {
    const setup = workerDependencies(
      workerGeneration({
        status: "COMPLETED",
        outputAssetId: ids.asset,
      }),
    );
    const result = await processRiverflowGenerationJob(
      {
        generationId: ids.generation,
        jobId: ids.job,
        workerId: "worker-1",
      },
      setup.dependencies,
    );
    expect(result.idempotentlyReused).toBe(true);
    expect(setup.generate).not.toHaveBeenCalled();
    expect(setup.dependencies.storage.store).not.toHaveBeenCalled();
  });

  it("does not resubmit a reclaimed submitting or generating job", async () => {
    for (const status of ["SUBMITTING", "GENERATING"] as const) {
      const setup = workerDependencies(
        workerGeneration({ status, providerRequestId: "possibly-paid" }),
      );
      await expect(
        processRiverflowGenerationJob(
          {
            generationId: ids.generation,
            jobId: ids.job,
            workerId: "worker-1",
          },
          setup.dependencies,
        ),
      ).rejects.toMatchObject({
        code: "OPENROUTER_RESULT_STATE_UNKNOWN",
        retryable: false,
      });
      expect(setup.generate).not.toHaveBeenCalled();
    }
  });

  it("classifies a provider timeout after submission as unknown, not retryable", async () => {
    const setup = workerDependencies(
      workerGeneration(),
      vi
        .fn()
        .mockRejectedValue(
          riverflowError("OPENROUTER_TIMEOUT", "timeout", { retryable: true }),
        ),
    );
    await expect(
      processRiverflowGenerationJob(
        {
          generationId: ids.generation,
          jobId: ids.job,
          workerId: "worker-1",
        },
        setup.dependencies,
      ),
    ).rejects.toMatchObject({
      code: "OPENROUTER_RESULT_STATE_UNKNOWN",
      retryable: false,
    });
  });

  it("keeps definitive rate limits retryable under the existing job policy", async () => {
    const setup = workerDependencies(
      workerGeneration(),
      vi.fn().mockRejectedValue(
        riverflowError("OPENROUTER_RATE_LIMITED", "rate limited", {
          retryable: true,
          retryAfterMs: 1000,
        }),
      ),
    );
    let caught: unknown;
    try {
      await processRiverflowGenerationJob(
        {
          generationId: ids.generation,
          jobId: ids.job,
          workerId: "worker-1",
        },
        setup.dependencies,
      );
    } catch (error) {
      caught = error;
    }
    expect(caught).toMatchObject({
      code: "OPENROUTER_RATE_LIMITED",
      retryable: true,
    });
    await failRiverflowGenerationJob(
      {
        generationId: ids.generation,
        jobId: ids.job,
        workerId: "worker-1",
        error: caught,
      },
      setup.repository,
    );
    expect(setup.repository.fail).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "OPENROUTER_RATE_LIMITED",
        retryable: true,
      }),
    );
  });

  it("keeps moderation and validation failures non-retryable", async () => {
    const setup = workerDependencies(
      workerGeneration(),
      vi.fn().mockRejectedValue(
        riverflowError("MODERATION_REJECTED", "blocked", {
          retryable: false,
        }),
      ),
    );
    await expect(
      processRiverflowGenerationJob(
        {
          generationId: ids.generation,
          jobId: ids.job,
          workerId: "worker-1",
        },
        setup.dependencies,
      ),
    ).rejects.toMatchObject({
      code: "MODERATION_REJECTED",
      retryable: false,
    });
  });

  it("detects reference state changes immediately before provider submission", async () => {
    const setup = workerDependencies(
      workerGeneration({
        references: [{ assetId: ids.reference, role: "LOGO", order: 0 }],
      }),
      vi.fn().mockRejectedValue(
        riverflowError("REFERENCE_ASSET_DO_NOT_USE", "changed", {
          retryable: false,
        }),
      ),
    );
    await expect(
      processRiverflowGenerationJob(
        {
          generationId: ids.generation,
          jobId: ids.job,
          workerId: "worker-1",
        },
        setup.dependencies,
      ),
    ).rejects.toMatchObject({
      code: "REFERENCE_ASSET_STATE_CHANGED",
      retryable: false,
    });
  });

  it("blocks cross-tenant references during worker revalidation", async () => {
    const setup = workerDependencies(
      workerGeneration({
        references: [{ assetId: ids.reference, role: "LOGO", order: 0 }],
      }),
      vi.fn().mockRejectedValue(
        riverflowError("REFERENCE_ASSET_CROSS_TENANT", "wrong tenant", {
          retryable: false,
        }),
      ),
    );
    await expect(
      processRiverflowGenerationJob(
        {
          generationId: ids.generation,
          jobId: ids.job,
          workerId: "worker-1",
        },
        setup.dependencies,
      ),
    ).rejects.toMatchObject({ code: "REFERENCE_ASSET_STATE_CHANGED" });
  });

  it("does not repay the provider when private storage fails", async () => {
    const setup = workerDependencies();
    setup.dependencies.storage.store = vi.fn().mockRejectedValue(
      riverflowError("OUTPUT_STORAGE_FAILED", "storage failed", {
        retryable: true,
      }),
    );
    await expect(
      processRiverflowGenerationJob(
        {
          generationId: ids.generation,
          jobId: ids.job,
          workerId: "worker-1",
        },
        setup.dependencies,
      ),
    ).rejects.toMatchObject({
      code: "OUTPUT_STORAGE_FAILED",
      retryable: false,
    });
    expect(setup.generate).toHaveBeenCalledOnce();
    expect(setup.repository.persistProviderResult).toHaveBeenCalledOnce();
  });

  it("marks a database failure after provider completion as unknown state", async () => {
    const setup = workerDependencies();
    setup.repository.persistProviderResult = vi
      .fn()
      .mockRejectedValue(new Error("database unavailable"));
    await expect(
      processRiverflowGenerationJob(
        {
          generationId: ids.generation,
          jobId: ids.job,
          workerId: "worker-1",
        },
        setup.dependencies,
      ),
    ).rejects.toMatchObject({
      code: "OPENROUTER_RESULT_STATE_UNKNOWN",
      retryable: false,
    });
    expect(setup.dependencies.storage.store).not.toHaveBeenCalled();
  });

  it("does not resume from decoding or storing when process-local bytes were lost", async () => {
    for (const status of ["DECODING", "STORING"] as const) {
      const setup = workerDependencies(workerGeneration({ status }));
      await expect(
        processRiverflowGenerationJob(
          {
            generationId: ids.generation,
            jobId: ids.job,
            workerId: "worker-1",
          },
          setup.dependencies,
        ),
      ).rejects.toMatchObject({
        code: "OUTPUT_STORAGE_FAILED",
        retryable: false,
      });
      expect(setup.generate).not.toHaveBeenCalled();
    }
  });

  it("normalizes controlled job failures without raw upstream bodies", async () => {
    const repository = workerDependencies().repository;
    const error = new RiverflowJobExecutionError(
      "OPENROUTER_PROVIDER_UNAVAILABLE",
      "Safe provider message.",
      true,
    );
    const normalized = await failRiverflowGenerationJob(
      {
        generationId: ids.generation,
        jobId: ids.job,
        workerId: "worker-1",
        error,
      },
      repository,
    );
    expect(normalized.message).toBe("Safe provider message.");
    expect(repository.fail).toHaveBeenCalledWith(
      expect.not.objectContaining({ upstreamBody: expect.anything() }),
    );
  });
});

describe("Riverflow output path and migration", () => {
  it("builds a deterministic tenant-scoped private path", () => {
    expect(
      buildRiverflowOutputPath({
        workspaceId: ids.workspace,
        brandId: ids.brand,
        generationId: ids.generation,
        candidateIndex: 0,
        mimeType: "image/webp",
      }),
    ).toBe(
      `workspaces/${ids.workspace}/brands/${ids.brand}/ai-generated/${ids.generation}/0.webp`,
    );
    expect(MAX_PERSISTED_AI_IMAGE_BYTES).toBe(20 * 1024 * 1024);
  });

  it("rejects path traversal and invalid identifiers", () => {
    expect(() =>
      buildRiverflowOutputPath({
        workspaceId: "../../outside",
        brandId: ids.brand,
        generationId: ids.generation,
        candidateIndex: 0,
        mimeType: "image/png",
      }),
    ).toThrowError(expect.objectContaining({ code: "OUTPUT_STORAGE_FAILED" }));
  });

  const migration = readFileSync(
    new URL(
      "../../supabase/migrations/202607290002_ai_image_generations.sql",
      import.meta.url,
    ),
    "utf8",
  );

  it("creates the additive table, protected prompt table, and job type", () => {
    expect(migration).toContain("'RIVERFLOW_IMAGE_GENERATION'");
    expect(migration).toContain("create table public.ai_image_generations");
    expect(migration).toContain(
      "create table public.ai_image_generation_prompts",
    );
    expect(migration).not.toContain("drop table public.");
  });

  it("includes foreign keys, unique idempotency, and worker indexes", () => {
    expect(migration).toContain(
      "generation_job_id uuid not null unique references public.generation_jobs",
    );
    expect(migration).toContain("idempotency_key text not null unique");
    expect(migration).toContain("ai_image_generations_workspace_status_idx");
    expect(migration).toContain("ai_image_generations_job_idx");
    expect(migration).toContain("ai_image_generations_provider_request_idx");
  });

  it("keeps generations and protected prompts inaccessible to customers", () => {
    expect(migration).toContain(
      "alter table public.ai_image_generations enable row level security",
    );
    expect(migration).toContain(
      "alter table public.ai_image_generation_prompts enable row level security",
    );
    expect(migration).toContain(
      "revoke all on table public.ai_image_generations from anon, authenticated",
    );
    expect(migration).not.toMatch(
      /create policy[\s\S]{0,100}ai_image_generations/i,
    );
  });

  it("creates pending, needs-review AI-generated assets atomically", () => {
    expect(migration).toContain("'GENERATED_IMAGE', 'AI_GENERATED'");
    expect(migration).toContain("'PENDING'");
    expect(migration).toContain("'NEEDS_REVIEW'");
    expect(migration).toContain("is_preferred, do_not_use");
    expect(migration).toContain("'aiImageGenerationId'");
  });

  it("never stores signed URLs, base64, API keys, or authorization headers", () => {
    const lower = migration.toLowerCase();
    expect(lower).not.toContain("signed_url");
    expect(lower).not.toContain("b64_json");
    expect(lower).not.toContain("api_key");
    expect(lower).not.toContain("authorization");
  });
});

describe("F3 production compatibility", () => {
  function source(path: string) {
    return readFileSync(new URL(path, import.meta.url), "utf8");
  }

  it("adds only one branch to the existing worker and preserves current handlers", () => {
    const worker = source("../../workers/brandforge-worker.ts");
    expect(worker).toContain('job.job_type === "CREATIVE_PLANNING"');
    expect(worker).toContain('job.job_type === "WEBSITE_ANALYSIS"');
    expect(worker).toContain('job.job_type === "RIVERFLOW_IMAGE_GENERATION"');
    expect(worker).toContain('database.rpc("claim_generation_job"');
    expect(worker).toContain('database.rpc("heartbeat_generation_job"');
  });

  it("does not wire Riverflow into customer Create, Campaign, Autopilot, or publishing", () => {
    const files = [
      "../../app/actions/creatives.ts",
      "../../lib/campaigns/generation.ts",
      "../../lib/content/autopilot-generation-job.ts",
      "../../lib/social/publish-service.ts",
    ];
    for (const file of files) {
      let text = "";
      try {
        text = source(file);
      } catch {
        continue;
      }
      expect(text).not.toContain("Riverflow");
      expect(text).not.toContain("RIVERFLOW_IMAGE_GENERATION");
    }
  });

  it("does not touch customer credits, posts, campaigns, calendar, or publishing in F3 services", () => {
    const f3 = [
      "../../lib/ai-image/jobs/generation-service.ts",
      "../../lib/ai-image/jobs/riverflow-job-processor.ts",
      "../../lib/ai-image/jobs/output-storage.ts",
    ]
      .map(source)
      .join("\n");
    expect(f3).not.toContain("reserveCredits");
    expect(f3).not.toContain("finalizeCredits");
    expect(f3).not.toContain('.from("social_posts")');
    expect(f3).not.toContain('.from("campaigns")');
    expect(f3).not.toContain("publishing_jobs");
    expect(f3).not.toContain("calendar");
  });
});
