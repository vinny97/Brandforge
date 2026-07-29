"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createRiverflowGeneration } from "@/lib/ai-image/jobs/generation-service";
import { createSupabaseRiverflowGenerationDependencies } from "@/lib/ai-image/jobs/generation-service";
import {
  AI_IMAGE_REFERENCE_ROLES,
  type AiImageReferenceAsset,
} from "@/lib/ai-image/contracts";
import {
  AiImageValidationError,
  RiverflowProviderError,
} from "@/lib/ai-image/errors";
import { requireRiverflowModel } from "@/lib/ai-image/riverflow-models";
import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestWorkspaceAccess } from "@/lib/internal-testing/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const allowedReferenceRoles = new Set<string>(AI_IMAGE_REFERENCE_ROLES);

function benchmarkUrl(
  internalTestWorkspaceId: string,
  sessionId?: string,
  status?: { kind: "queued" | "error"; value: string },
) {
  const query = new URLSearchParams();
  if (sessionId) query.set("sessionId", sessionId);
  if (status) query.set(status.kind, status.value);
  const suffix = query.size ? `?${query.toString()}` : "";
  return `/app/testing/${internalTestWorkspaceId}/riverflow${suffix}`;
}

function safeFailureCode(error: unknown) {
  if (error instanceof RiverflowProviderError) return error.code;
  if (error instanceof AiImageValidationError) return error.code;
  if (error instanceof Error && /^[A-Z][A-Z0-9_]{2,79}$/.test(error.message))
    return error.message;
  if (error && typeof error === "object" && "issues" in error)
    return "RIVERFLOW_BENCHMARK_REQUEST_INVALID";
  return "RIVERFLOW_BENCHMARK_SUBMISSION_FAILED";
}

export async function createRiverflowBenchmarkSession(
  internalTestWorkspaceId: string,
  formData: FormData,
) {
  const user = await requireUser();
  const testWorkspace = await requireInternalTestWorkspaceAccess(
    user.id,
    internalTestWorkspaceId,
    { write: true },
  );
  if (testWorkspace.status !== "ACTIVE")
    throw new Error("INTERNAL_TEST_WORKSPACE_ARCHIVED");
  const title = String(formData.get("title") ?? "")
    .trim()
    .slice(0, 160);
  if (title.length < 2) throw new Error("Enter a benchmark session title.");
  const brief = String(formData.get("inputBrief") ?? "")
    .trim()
    .slice(0, 2_000);
  const { data, error } = await createSupabaseAdminClient()
    .from("internal_test_sessions")
    .insert({
      internal_test_workspace_id: internalTestWorkspaceId,
      workspace_id: testWorkspace.workspace_id,
      brand_id: testWorkspace.brand_id,
      title,
      input_brief: brief || null,
      session_type: "RIVERFLOW_BENCHMARK",
      format: "IMAGE",
      platform: "INTERNAL",
      created_by: user.id,
    })
    .select("id")
    .single();
  if (error) throw error;
  redirect(benchmarkUrl(internalTestWorkspaceId, data.id));
}

async function loadBenchmarkContext(input: {
  userId: string;
  internalTestWorkspaceId: string;
  sessionId: string;
}) {
  const testWorkspace = await requireInternalTestWorkspaceAccess(
    input.userId,
    input.internalTestWorkspaceId,
    { write: true },
  );
  if (testWorkspace.status !== "ACTIVE")
    throw new Error("INTERNAL_TEST_WORKSPACE_ARCHIVED");
  const database = createSupabaseAdminClient();
  const [
    { data: session, error: sessionError },
    { data: brand, error: brandError },
  ] = await Promise.all([
    database
      .from("internal_test_sessions")
      .select("id,input_brief,workspace_id,brand_id,status,session_type")
      .eq("id", input.sessionId)
      .eq("internal_test_workspace_id", input.internalTestWorkspaceId)
      .maybeSingle(),
    database
      .from("brands")
      .select(
        "id,workspace_id,name,industry,short_description,target_audience,brand_voice",
      )
      .eq("id", testWorkspace.brand_id)
      .maybeSingle(),
  ]);
  if (sessionError) throw sessionError;
  if (brandError) throw brandError;
  if (
    !session ||
    session.workspace_id !== testWorkspace.workspace_id ||
    session.brand_id !== testWorkspace.brand_id ||
    session.status !== "ACTIVE" ||
    session.session_type !== "RIVERFLOW_BENCHMARK" ||
    !brand ||
    brand.workspace_id !== testWorkspace.workspace_id
  )
    throw new Error("INTERNAL_TEST_RECORD_NOT_FOUND");
  return { database, testWorkspace, session, brand };
}

async function validateSelectedReferences(input: {
  database: ReturnType<typeof createSupabaseAdminClient>;
  workspaceId: string;
  brandId: string;
  formData: FormData;
}) {
  const assetIds = input.formData
    .getAll("referenceAssetId")
    .map(String)
    .filter(Boolean);
  if (assetIds.length > 4 || new Set(assetIds).size !== assetIds.length)
    throw new Error("REFERENCE_LIMIT_EXCEEDED");
  if (!assetIds.length) return [] satisfies AiImageReferenceAsset[];
  if (assetIds.some((id) => !UUID.test(id)))
    throw new Error("REFERENCE_ASSET_NOT_FOUND");
  const { data: assets, error } = await input.database
    .from("assets")
    .select(
      "id,workspace_id,brand_id,approval_status,eligibility_status,do_not_use",
    )
    .in("id", assetIds)
    .eq("workspace_id", input.workspaceId)
    .eq("brand_id", input.brandId);
  if (error) throw error;
  const byId = new Map((assets ?? []).map((asset) => [asset.id, asset]));
  return assetIds.map((assetId, order) => {
    const asset = byId.get(assetId);
    if (!asset) throw new Error("REFERENCE_ASSET_CROSS_TENANT");
    if (asset.do_not_use) throw new Error("REFERENCE_ASSET_DO_NOT_USE");
    if (asset.approval_status !== "APPROVED")
      throw new Error("REFERENCE_ASSET_NOT_APPROVED");
    if (asset.eligibility_status !== "READY_TO_USE")
      throw new Error("REFERENCE_ASSET_NOT_READY");
    const role = String(input.formData.get(`referenceRole:${assetId}`) ?? "");
    if (!allowedReferenceRoles.has(role))
      throw new Error("RIVERFLOW_REFERENCE_ROLE_INVALID");
    return {
      assetId,
      role: role as AiImageReferenceAsset["role"],
      order,
    };
  });
}

async function ensureBenchmarkAttempt(input: {
  database: ReturnType<typeof createSupabaseAdminClient>;
  sessionId: string;
  requestToken: string;
  model: string;
  resolution?: string;
  aspectRatio?: string;
}) {
  const existing = await input.database
    .from("internal_test_attempts")
    .select("id,attempt_number,generation_job_id")
    .eq("riverflow_request_token", input.requestToken)
    .eq("internal_test_session_id", input.sessionId)
    .maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data) return { ...existing.data, created: false };

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data: latest, error: latestError } = await input.database
      .from("internal_test_attempts")
      .select("attempt_number")
      .eq("internal_test_session_id", input.sessionId)
      .order("attempt_number", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (latestError) throw latestError;
    const inserted = await input.database
      .from("internal_test_attempts")
      .insert({
        internal_test_session_id: input.sessionId,
        attempt_number: (latest?.attempt_number ?? 0) + 1,
        riverflow_request_token: input.requestToken,
        renderer_version: "riverflow-benchmark-f4",
        render_metadata: {
          provider: "openrouter",
          model: input.model,
          resolution: input.resolution ?? null,
          aspectRatio: input.aspectRatio ?? null,
        },
        simulated_credit_estimate: 0,
      })
      .select("id,attempt_number,generation_job_id")
      .single();
    if (!inserted.error && inserted.data)
      return { ...inserted.data, created: true };
    const duplicateToken = await input.database
      .from("internal_test_attempts")
      .select("id,attempt_number,generation_job_id")
      .eq("riverflow_request_token", input.requestToken)
      .eq("internal_test_session_id", input.sessionId)
      .maybeSingle();
    if (duplicateToken.data) return { ...duplicateToken.data, created: false };
    if (attempt === 2) throw inserted.error;
  }
  throw new Error("RIVERFLOW_ATTEMPT_CREATION_FAILED");
}

function buildBenchmarkPrompt(input: {
  brand: {
    name: string;
    industry: string | null;
    short_description: string | null;
    target_audience: string | null;
    brand_voice: string | null;
  };
  sessionBrief: string | null;
  creativeRequest: string;
  referenceCount: number;
}) {
  const confirmedFacts = [
    `Brand: ${input.brand.name}.`,
    input.brand.industry ? `Industry: ${input.brand.industry}.` : "",
    input.brand.short_description
      ? `Business description: ${input.brand.short_description}.`
      : "",
    input.brand.target_audience
      ? `Confirmed audience: ${input.brand.target_audience}.`
      : "",
    input.brand.brand_voice
      ? `Confirmed brand voice: ${input.brand.brand_voice}.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
  return [
    "System-owned constraints: Create one internal benchmark image. Use only confirmed facts and approved references. Do not add text unless the creative request explicitly asks for it.",
    `Confirmed business facts: ${confirmedFacts}`,
    `Creative request: ${input.creativeRequest}`,
    `Visual direction: ${input.sessionBrief || "Follow the creative request with a polished, brand-appropriate composition."}`,
    `Authenticity restrictions: Preserve authentic products, logos, screenshots and packaging exactly when supplied. Approved reference count: ${input.referenceCount}.`,
    "Negative constraints: No invented claims, products, logos, people, prices, awards, locations or customer results. No imitation of unprovided copyrighted brand assets.",
  ].join("\n\n");
}

export async function submitRiverflowBenchmark(
  internalTestWorkspaceId: string,
  sessionId: string,
  formData: FormData,
) {
  const user = await requireUser();
  const { database, testWorkspace, session, brand } =
    await loadBenchmarkContext({
      userId: user.id,
      internalTestWorkspaceId,
      sessionId,
    });
  const requestToken = String(formData.get("requestToken") ?? "");
  if (!UUID.test(requestToken))
    redirect(
      benchmarkUrl(internalTestWorkspaceId, sessionId, {
        kind: "error",
        value: "RIVERFLOW_BENCHMARK_REQUEST_INVALID",
      }),
    );
  const creativeRequest = String(formData.get("creativeRequest") ?? "")
    .trim()
    .slice(0, 4_000);
  if (creativeRequest.length < 3)
    redirect(
      benchmarkUrl(internalTestWorkspaceId, sessionId, {
        kind: "error",
        value: "RIVERFLOW_CREATIVE_REQUEST_REQUIRED",
      }),
    );
  let attempt: Awaited<ReturnType<typeof ensureBenchmarkAttempt>> | undefined;
  let queuedGenerationId = "";
  try {
    const model = requireRiverflowModel(String(formData.get("model") ?? ""));
    const resolution =
      String(formData.get("resolution") ?? "").trim() || undefined;
    const aspectRatio =
      String(formData.get("aspectRatio") ?? "").trim() || undefined;
    const references = await validateSelectedReferences({
      database,
      workspaceId: testWorkspace.workspace_id,
      brandId: testWorkspace.brand_id,
      formData,
    });
    attempt = await ensureBenchmarkAttempt({
      database,
      sessionId,
      requestToken,
      model,
      resolution,
      aspectRatio,
    });
    const generation = await createRiverflowGeneration(
      {
        workspaceId: testWorkspace.workspace_id,
        brandId: testWorkspace.brand_id,
        internalTestWorkspaceId,
        internalTestSessionId: sessionId,
        internalTestAttemptId: attempt.id,
        model,
        prompt: buildBenchmarkPrompt({
          brand,
          sessionBrief: session.input_brief,
          creativeRequest,
          referenceCount: references.length,
        }),
        promptVersion: "riverflow-benchmark-f4-v1",
        candidateCount: 1,
        candidateIndex: 0,
        resolution,
        aspectRatio,
        outputFormat: "png",
        referenceAssets: references,
        providerOptions: {},
        metadata: { surface: "INTERNAL_RIVERFLOW_BENCHMARK" },
        idempotencyVersion: requestToken,
        createdBy: user.id,
      },
      createSupabaseRiverflowGenerationDependencies(),
    );
    const { error: updateError } = await database
      .from("internal_test_attempts")
      .update({
        generation_job_id: generation.jobId,
        fallback_path: null,
        qa_result: {},
        render_metadata: {
          provider: "openrouter",
          model,
          resolution: resolution ?? null,
          aspectRatio: aspectRatio ?? null,
          aiImageGenerationId: generation.generationId,
          referenceAssets: references.map(({ assetId, role, order }) => ({
            assetId,
            role,
            order,
          })),
        },
      })
      .eq("id", attempt.id)
      .eq("internal_test_session_id", sessionId);
    if (updateError) throw updateError;
    queuedGenerationId = generation.generationId;
    revalidatePath(`/app/testing/${internalTestWorkspaceId}/riverflow`);
  } catch (error) {
    const code = safeFailureCode(error);
    if (attempt) {
      await database
        .from("internal_test_attempts")
        .update({
          fallback_path: code,
          qa_result: { failureCode: code },
        })
        .eq("id", attempt.id)
        .eq("internal_test_session_id", sessionId);
    }
    redirect(
      benchmarkUrl(internalTestWorkspaceId, sessionId, {
        kind: "error",
        value: code,
      }),
    );
  }
  redirect(
    benchmarkUrl(internalTestWorkspaceId, sessionId, {
      kind: "queued",
      value: queuedGenerationId,
    }),
  );
}
