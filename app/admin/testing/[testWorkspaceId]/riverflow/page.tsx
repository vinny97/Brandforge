import { randomUUID } from "node:crypto";
import Link from "next/link";
import {
  ArrowRight,
  CircleDollarSign,
  Clock3,
  Columns2,
  FlaskConical,
  ImageIcon,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
} from "lucide-react";

import {
  createRiverflowBenchmarkSession,
  submitRiverflowBenchmark,
} from "@/app/actions/riverflow-benchmark";
import { updateInternalAttemptReview } from "@/app/actions/internal-testing";
import { GenerationRefresh } from "@/components/brandforge/generation-refresh";
import {
  RiverflowBenchmarkForm,
  type RiverflowBenchmarkAsset,
  type RiverflowBenchmarkCapability,
} from "@/components/internal-testing/riverflow-benchmark-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type {
  AiImageCapabilityDescriptor,
  AiImageReferenceRole,
} from "@/lib/ai-image/contracts";
import { createRiverflowOpenRouterProvider } from "@/lib/ai-image/providers/riverflow-openrouter-provider";
import { getRiverflowServerConfig } from "@/lib/ai-image/riverflow-config";
import {
  RIVERFLOW_MODELS,
  type RiverflowModel,
} from "@/lib/ai-image/riverflow-models";
import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestWorkspaceAccess } from "@/lib/internal-testing/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const modelLabels: Record<RiverflowModel, string> = {
  "sourceful/riverflow-v2-fast": "Riverflow V2 Fast",
  "sourceful/riverflow-v2-pro": "Riverflow V2 Pro",
  "sourceful/riverflow-v2.5-fast": "Riverflow V2.5 Fast",
  "sourceful/riverflow-v2.5-pro": "Riverflow V2.5 Pro",
};

const activeGenerationStatuses = new Set([
  "QUEUED",
  "VALIDATING",
  "SUBMITTING",
  "GENERATING",
  "DECODING",
  "STORING",
]);

function enumStrings(capability: AiImageCapabilityDescriptor | undefined) {
  return capability?.type === "enum"
    ? capability.values.filter(
        (value): value is string => typeof value === "string",
      )
    : [];
}

function maximumReferences(
  capability: AiImageCapabilityDescriptor | undefined,
) {
  if (!capability) return 0;
  if (capability.type === "range") return capability.max;
  if (capability.type === "enum")
    return Math.max(
      0,
      ...capability.values
        .map(Number)
        .filter((value) => Number.isInteger(value) && value >= 0),
    );
  return 1;
}

async function loadCapabilities(): Promise<RiverflowBenchmarkCapability[]> {
  let config: ReturnType<typeof getRiverflowServerConfig>;
  try {
    config = getRiverflowServerConfig();
  } catch {
    return RIVERFLOW_MODELS.map((model) => ({
      model,
      label: modelLabels[model],
      resolutions: [],
      aspectRatios: [],
      maximumReferences: 0,
      unavailableCode: "RIVERFLOW_CONFIGURATION_INVALID",
    }));
  }
  if (!config.features.provider || !config.features.adminTesting)
    return RIVERFLOW_MODELS.map((model) => ({
      model,
      label: modelLabels[model],
      resolutions: [],
      aspectRatios: [],
      maximumReferences: 0,
      unavailableCode: !config.features.provider
        ? "RIVERFLOW_FEATURE_DISABLED"
        : "RIVERFLOW_ADMIN_TESTING_DISABLED",
    }));
  const provider = createRiverflowOpenRouterProvider({});
  return Promise.all(
    RIVERFLOW_MODELS.map(async (model) => {
      try {
        const capabilities = await provider.getCapabilities(model);
        return {
          model,
          label: modelLabels[model],
          resolutions: enumStrings(capabilities.resolution),
          aspectRatios: enumStrings(capabilities.aspectRatio),
          maximumReferences: maximumReferences(capabilities.referenceCount),
        };
      } catch (error) {
        return {
          model,
          label: modelLabels[model],
          resolutions: [],
          aspectRatios: [],
          maximumReferences: 0,
          unavailableCode:
            error && typeof error === "object" && "code" in error
              ? String(error.code)
              : "AI_IMAGE_CAPABILITIES_UNAVAILABLE",
        };
      }
    }),
  );
}

function durationLabel(input: {
  started_at: string | null;
  completed_at: string | null;
  failed_at: string | null;
}) {
  if (!input.started_at) return "Not started";
  const end = input.completed_at ?? input.failed_at;
  if (!end) return "In progress";
  const milliseconds =
    new Date(end).getTime() - new Date(input.started_at).getTime();
  if (!Number.isFinite(milliseconds) || milliseconds < 0) return "Unavailable";
  return milliseconds < 1000
    ? `${milliseconds} ms`
    : `${(milliseconds / 1000).toFixed(1)} s`;
}

function moneyLabel(value: unknown, currency: unknown) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) return "Unavailable";
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: currency === "USD" ? "USD" : "USD",
    minimumFractionDigits: 4,
    maximumFractionDigits: 6,
  }).format(amount);
}

type AttemptView = {
  id: string;
  attemptNumber: number;
  outcome: string | null;
  notes: string | null;
  fallbackCode: string | null;
  generation?: {
    id: string;
    status: string;
    jobStatus: string;
    model: string;
    resolution: string | null;
    aspectRatio: string | null;
    duration: string;
    actualCost: string;
    warnings: string[];
    failureCode: string | null;
    safeFailureMessage: string | null;
    previewUrl: string | null;
    width: number | null;
    height: number | null;
    references: Array<{
      id: string;
      role: AiImageReferenceRole;
      label: string;
    }>;
  };
};

function StatusBadge({ status }: { status: string }) {
  const complete = status === "COMPLETED" || status === "SUCCEEDED";
  const failed = status === "FAILED" || status === "CANCELLED";
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-bold ${
        complete
          ? "bg-[#e8f5eb] text-[#2f6b42]"
          : failed
            ? "bg-[#fff0eb] text-[#9c412c]"
            : "bg-[#f0eaf5] text-[#704a8c]"
      }`}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}

function AttemptCard({
  attempt,
  testWorkspaceId,
  sessionId,
  compact = false,
}: {
  attempt: AttemptView;
  testWorkspaceId: string;
  sessionId: string;
  compact?: boolean;
}) {
  const generation = attempt.generation;
  return (
    <Card className="overflow-hidden">
      {generation?.previewUrl ? (
        // The URL is generated at render time, expires shortly, and is never persisted.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={generation.previewUrl}
          alt={`Riverflow benchmark attempt ${attempt.attemptNumber}`}
          className={`w-full bg-[#eeebe5] object-cover ${
            compact ? "aspect-square" : "aspect-[4/3]"
          }`}
        />
      ) : (
        <div
          className={`grid w-full place-items-center bg-[#efede8] text-[#888176] ${
            compact ? "aspect-square" : "aspect-[4/3]"
          }`}
        >
          {generation?.status === "FAILED" || attempt.fallbackCode ? (
            <TriangleAlert size={28} />
          ) : (
            <ImageIcon size={28} />
          )}
        </div>
      )}
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.14em] text-[#a64b33]">
              Attempt {attempt.attemptNumber}
            </p>
            <h3 className="mt-1 font-semibold">
              {generation
                ? (modelLabels[generation.model as RiverflowModel] ??
                  generation.model)
                : "Submission failed before queueing"}
            </h3>
          </div>
          <StatusBadge
            status={
              generation?.status ?? (attempt.fallbackCode ? "FAILED" : "QUEUED")
            }
          />
        </div>
        {generation ? (
          <>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-[#787168]">Job</dt>
                <dd className="mt-1 font-semibold">{generation.jobStatus}</dd>
              </div>
              <div>
                <dt className="text-[#787168]">Resolution</dt>
                <dd className="mt-1 font-semibold">
                  {generation.resolution ?? "Provider default"}
                  {generation.aspectRatio ? ` · ${generation.aspectRatio}` : ""}
                </dd>
              </div>
              <div>
                <dt className="text-[#787168]">Duration</dt>
                <dd className="mt-1 font-semibold">{generation.duration}</dd>
              </div>
              <div>
                <dt className="text-[#787168]">Actual provider cost</dt>
                <dd className="mt-1 font-semibold">{generation.actualCost}</dd>
              </div>
            </dl>
            {generation.width && generation.height && (
              <p className="mt-3 text-xs text-[#777067]">
                Output: {generation.width} × {generation.height}
              </p>
            )}
            {generation.references.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#777067]">
                  References used
                </p>
                <ul className="mt-2 grid gap-1 text-xs">
                  {generation.references.map((reference) => (
                    <li key={`${reference.id}-${reference.role}`}>
                      <strong>{reference.label}</strong> ·{" "}
                      {reference.role.replaceAll("_", " ")}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {generation.warnings.length > 0 && (
              <div className="mt-4 rounded-xl bg-[#fff7e8] p-3 text-xs text-[#76551d]">
                <strong>Warnings</strong>
                <ul className="mt-1 list-inside list-disc">
                  {generation.warnings.map((warning) => (
                    <li key={warning}>{warning.replaceAll("_", " ")}</li>
                  ))}
                </ul>
              </div>
            )}
            {generation.failureCode && (
              <div className="mt-4 rounded-xl bg-[#fff0eb] p-3 text-xs text-[#8e3d29]">
                <strong>{generation.failureCode}</strong>
                {generation.safeFailureMessage && (
                  <p className="mt-1">{generation.safeFailureMessage}</p>
                )}
              </div>
            )}
          </>
        ) : attempt.fallbackCode ? (
          <p className="mt-4 rounded-xl bg-[#fff0eb] p-3 text-xs font-semibold text-[#8e3d29]">
            {attempt.fallbackCode}
          </p>
        ) : null}
        {!compact && (
          <form
            action={updateInternalAttemptReview.bind(null, attempt.id)}
            className="mt-5 grid gap-3 border-t border-[#e5e0d9] pt-4"
          >
            <input
              type="hidden"
              name="returnTestWorkspaceId"
              value={testWorkspaceId}
            />
            <input type="hidden" name="returnSessionId" value={sessionId} />
            <select
              name="outcome"
              defaultValue={attempt.outcome ?? ""}
              className="h-10 rounded-xl border border-[#d9d4cc] bg-white px-3 text-sm"
            >
              <option value="">Set internal outcome</option>
              <option value="PREFERRED">Preferred</option>
              <option value="USABLE">Usable</option>
              <option value="NEEDS_WORK">Needs work</option>
              <option value="UNUSABLE">Unusable</option>
            </select>
            <textarea
              name="notes"
              defaultValue={attempt.notes ?? ""}
              rows={2}
              maxLength={2000}
              placeholder="Internal note: strongest composition, product changed, poor lighting…"
              className="rounded-xl border border-[#d9d4cc] bg-white p-3 text-sm"
            />
            <Button size="sm" variant="outline" type="submit">
              Save internal assessment
            </Button>
          </form>
        )}
      </div>
    </Card>
  );
}

export default async function RiverflowBenchmarkPage({
  params,
  searchParams,
}: {
  params: Promise<{ testWorkspaceId: string }>;
  searchParams: Promise<{
    sessionId?: string;
    queued?: string;
    error?: string;
    compare?: string | string[];
  }>;
}) {
  const { testWorkspaceId } = await params;
  const query = await searchParams;
  const user = await requireUser();
  const testWorkspace = await requireInternalTestWorkspaceAccess(
    user.id,
    testWorkspaceId,
    { write: true },
  );
  const database = createSupabaseAdminClient();
  const [
    { data: brand, error: brandError },
    { data: benchmarkSessions },
    capabilities,
  ] = await Promise.all([
    database
      .from("brands")
      .select("id,name,workspace_id")
      .eq("id", testWorkspace.brand_id)
      .eq("workspace_id", testWorkspace.workspace_id)
      .single(),
    database
      .from("internal_test_sessions")
      .select("id,title,status,created_at")
      .eq("internal_test_workspace_id", testWorkspaceId)
      .eq("session_type", "RIVERFLOW_BENCHMARK")
      .order("created_at", { ascending: false })
      .limit(12),
    loadCapabilities(),
  ]);
  if (brandError) throw brandError;

  if (!query.sessionId) {
    return (
      <div className="pb-12">
        <Link
          href={`/app/testing/${testWorkspaceId}`}
          className="text-sm font-semibold text-[#6a655c]"
        >
          ← Test workspace
        </Link>
        <div className="mt-6 max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#c35435]">
            Riverflow benchmark
          </p>
          <h1 className="mt-2 text-4xl font-semibold tracking-[-.05em]">
            Benchmark {brand.name}
          </h1>
          <p className="mt-3 leading-7 text-[#67625a]">
            Start a benchmark session to preserve each Riverflow model run,
            reference set, provider cost and internal assessment separately.
          </p>
        </div>
        <div className="mt-7 grid gap-4 lg:grid-cols-[1fr_.9fr]">
          <Card className="p-6">
            <h2 className="text-xl font-semibold">New benchmark session</h2>
            <form
              action={createRiverflowBenchmarkSession.bind(
                null,
                testWorkspaceId,
              )}
              className="mt-5 grid gap-4"
            >
              <label className="grid gap-2 text-sm font-semibold">
                Session title
                <input
                  name="title"
                  required
                  maxLength={160}
                  placeholder="e.g. Summer product benchmark"
                  className="h-11 rounded-xl border border-[#d9d4cc] bg-white px-3 font-normal"
                />
              </label>
              <label className="grid gap-2 text-sm font-semibold">
                Shared visual direction
                <textarea
                  name="inputBrief"
                  rows={4}
                  maxLength={2000}
                  placeholder="Optional direction applied to every attempt in this comparison."
                  className="rounded-xl border border-[#d9d4cc] bg-white p-3 font-normal"
                />
              </label>
              <Button type="submit">
                <FlaskConical size={16} /> Create benchmark session
              </Button>
            </form>
          </Card>
          <Card className="p-6">
            <h2 className="text-xl font-semibold">Existing benchmarks</h2>
            {benchmarkSessions?.length ? (
              <div className="mt-3 divide-y divide-[#e4e0d9]">
                {benchmarkSessions.map((session) => (
                  <Link
                    key={session.id}
                    href={`/app/testing/${testWorkspaceId}/riverflow?sessionId=${session.id}`}
                    className="flex items-center justify-between py-4 text-sm hover:text-[#9a503b]"
                  >
                    <span>
                      <strong className="block">{session.title}</strong>
                      <span className="mt-1 block text-xs text-[#777167]">
                        {session.status}
                      </span>
                    </span>
                    <ArrowRight size={16} />
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-sm text-[#777167]">
                No Riverflow benchmark sessions yet.
              </p>
            )}
          </Card>
        </div>
      </div>
    );
  }

  const { data: session, error: sessionError } = await database
    .from("internal_test_sessions")
    .select("id,title,input_brief,status,workspace_id,brand_id,session_type")
    .eq("id", query.sessionId)
    .eq("internal_test_workspace_id", testWorkspaceId)
    .maybeSingle();
  if (
    sessionError ||
    !session ||
    session.workspace_id !== testWorkspace.workspace_id ||
    session.brand_id !== testWorkspace.brand_id ||
    session.session_type !== "RIVERFLOW_BENCHMARK"
  )
    throw new Error("INTERNAL_TEST_RECORD_NOT_FOUND");

  const [{ data: rawAssets }, { data: attempts }, { data: generations }] =
    await Promise.all([
      database
        .from("assets")
        .select(
          "id,source,mime_type,storage_bucket,storage_path,subject_tags,is_preferred",
        )
        .eq("workspace_id", testWorkspace.workspace_id)
        .eq("brand_id", testWorkspace.brand_id)
        .eq("approval_status", "APPROVED")
        .eq("eligibility_status", "READY_TO_USE")
        .eq("do_not_use", false)
        .in("mime_type", ["image/png", "image/jpeg", "image/webp"])
        .order("is_preferred", { ascending: false })
        .limit(30),
      database
        .from("internal_test_attempts")
        .select(
          "id,attempt_number,generation_job_id,internal_outcome,internal_notes,fallback_path,created_at",
        )
        .eq("internal_test_session_id", session.id)
        .eq("renderer_version", "riverflow-benchmark-f4")
        .order("attempt_number", { ascending: true }),
      database
        .from("ai_image_generations")
        .select(
          "id,internal_test_attempt_id,generation_job_id,status,model,requested_resolution,requested_aspect_ratio,actual_provider_cost,cost_currency,warning_codes,failure_code,safe_failure_message,reference_asset_ids,reference_roles,output_asset_id,output_width,output_height,started_at,completed_at,failed_at,created_at",
        )
        .eq("internal_test_workspace_id", testWorkspaceId)
        .eq("internal_test_session_id", session.id)
        .eq("workspace_id", testWorkspace.workspace_id)
        .eq("brand_id", testWorkspace.brand_id)
        .order("created_at", { ascending: true }),
    ]);

  const generationJobIds = (generations ?? []).map(
    (generation) => generation.generation_job_id,
  );
  const outputAssetIds = (generations ?? [])
    .map((generation) => generation.output_asset_id)
    .filter((id): id is string => typeof id === "string");
  const referenceAssetIds = Array.from(
    new Set(
      (generations ?? []).flatMap((generation) =>
        Array.isArray(generation.reference_asset_ids)
          ? generation.reference_asset_ids
          : [],
      ),
    ),
  );
  const [{ data: jobs }, { data: outputAssets }, { data: referenceAssets }] =
    await Promise.all([
      generationJobIds.length
        ? database
            .from("generation_jobs")
            .select("id,status,heartbeat_at")
            .in("id", generationJobIds)
            .eq("workspace_id", testWorkspace.workspace_id)
        : Promise.resolve({ data: [] }),
      outputAssetIds.length
        ? database
            .from("assets")
            .select(
              "id,workspace_id,brand_id,storage_bucket,storage_path,mime_type,width,height",
            )
            .in("id", outputAssetIds)
            .eq("workspace_id", testWorkspace.workspace_id)
            .eq("brand_id", testWorkspace.brand_id)
        : Promise.resolve({ data: [] }),
      referenceAssetIds.length
        ? database
            .from("assets")
            .select("id,source,subject_tags")
            .in("id", referenceAssetIds)
            .eq("workspace_id", testWorkspace.workspace_id)
            .eq("brand_id", testWorkspace.brand_id)
        : Promise.resolve({ data: [] }),
    ]);

  const assetOptions: RiverflowBenchmarkAsset[] = await Promise.all(
    (rawAssets ?? []).map(async (asset) => {
      const { data } = await database.storage
        .from(asset.storage_bucket)
        .createSignedUrl(asset.storage_path, 300);
      return {
        id: asset.id,
        label:
          asset.subject_tags?.[0] ??
          (asset.source === "UPLOAD" ? "Uploaded brand asset" : "Brand asset"),
        detail: `${asset.source.replaceAll("_", " ")} · ${asset.mime_type}`,
        previewUrl: data?.signedUrl ?? null,
      };
    }),
  );
  const jobById = new Map((jobs ?? []).map((job) => [job.id, job]));
  const outputById = new Map(
    (outputAssets ?? []).map((asset) => [asset.id, asset]),
  );
  const referenceById = new Map(
    (referenceAssets ?? []).map((asset) => [asset.id, asset]),
  );
  const generationByAttempt = new Map(
    (generations ?? []).map((generation) => [
      generation.internal_test_attempt_id,
      generation,
    ]),
  );
  const previewByAsset = new Map<string, string>();
  await Promise.all(
    (outputAssets ?? []).map(async (asset) => {
      const { data } = await database.storage
        .from(asset.storage_bucket)
        .createSignedUrl(asset.storage_path, 300);
      if (data?.signedUrl) previewByAsset.set(asset.id, data.signedUrl);
    }),
  );

  const attemptViews: AttemptView[] = (attempts ?? []).map((attempt) => {
    const generation = generationByAttempt.get(attempt.id);
    if (!generation)
      return {
        id: attempt.id,
        attemptNumber: attempt.attempt_number,
        outcome: attempt.internal_outcome,
        notes: attempt.internal_notes,
        fallbackCode: attempt.fallback_path,
      };
    const job = jobById.get(generation.generation_job_id);
    const outputAsset = generation.output_asset_id
      ? outputById.get(generation.output_asset_id)
      : undefined;
    const ids = Array.isArray(generation.reference_asset_ids)
      ? generation.reference_asset_ids
      : [];
    const roles = Array.isArray(generation.reference_roles)
      ? generation.reference_roles
      : [];
    return {
      id: attempt.id,
      attemptNumber: attempt.attempt_number,
      outcome: attempt.internal_outcome,
      notes: attempt.internal_notes,
      fallbackCode: attempt.fallback_path,
      generation: {
        id: generation.id,
        status: generation.status,
        jobStatus: job?.status ?? "QUEUED",
        model: generation.model,
        resolution: generation.requested_resolution,
        aspectRatio: generation.requested_aspect_ratio,
        duration: durationLabel(generation),
        actualCost: moneyLabel(
          generation.actual_provider_cost,
          generation.cost_currency,
        ),
        warnings: Array.isArray(generation.warning_codes)
          ? generation.warning_codes
          : [],
        failureCode: generation.failure_code,
        safeFailureMessage: generation.safe_failure_message,
        previewUrl:
          generation.status === "COMPLETED" && generation.output_asset_id
            ? (previewByAsset.get(generation.output_asset_id) ?? null)
            : null,
        width: outputAsset?.width ?? generation.output_width,
        height: outputAsset?.height ?? generation.output_height,
        references: ids.map((id, index) => {
          const asset = referenceById.get(id);
          return {
            id,
            role: roles[index] as AiImageReferenceRole,
            label:
              asset?.subject_tags?.[0] ??
              (asset?.source
                ? asset.source.replaceAll("_", " ")
                : `Asset ${id.slice(0, 8)}`),
          };
        }),
      },
    };
  });

  const requestedComparison = Array.isArray(query.compare)
    ? query.compare
    : query.compare
      ? [query.compare]
      : [];
  const validAttemptIds = new Set(attemptViews.map((attempt) => attempt.id));
  const comparison = requestedComparison
    .filter((id) => validAttemptIds.has(id))
    .map((id) => attemptViews.find((attempt) => attempt.id === id)!)
    .slice(0, 4);
  const hasActiveGeneration = attemptViews.some(
    (attempt) =>
      attempt.generation &&
      activeGenerationStatuses.has(attempt.generation.status),
  );

  return (
    <div className="pb-12">
      <GenerationRefresh active={hasActiveGeneration} />
      <Link
        href={`/app/testing/${testWorkspaceId}`}
        className="text-sm font-semibold text-[#6a655c]"
      >
        ← Test workspace
      </Link>
      <div className="mt-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#c35435]">
            Riverflow benchmark
          </p>
          <h1 className="mt-2 text-4xl font-semibold tracking-[-.05em]">
            {session.title}
          </h1>
          <p className="mt-2 text-[#67625a]">
            {session.input_brief ?? `Internal comparison for ${brand.name}.`}
          </p>
        </div>
        <Link
          href={`/app/testing/${testWorkspaceId}/riverflow`}
          className="text-sm font-semibold text-[#8d4936]"
        >
          All benchmark sessions
        </Link>
      </div>

      {query.queued && (
        <div className="mt-5 rounded-2xl border border-[#cfe5d5] bg-[#eff8f1] p-4 text-sm text-[#326443]">
          <strong>Generation queued.</strong> This page refreshes while the
          shared worker validates, generates and stores the output.
        </div>
      )}
      {query.error && (
        <div className="mt-5 rounded-2xl border border-[#f0d0c6] bg-[#fff3ef] p-4 text-sm text-[#8f3d28]">
          <strong>Generation was not queued.</strong>{" "}
          {query.error.replaceAll("_", " ")}
        </div>
      )}

      <Card className="mt-7 p-6 lg:p-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold">Generate a benchmark</h2>
            <p className="mt-1 text-sm text-[#716b62]">
              Runtime model capabilities determine the options below.
            </p>
          </div>
          <div className="flex gap-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#edf6ef] px-3 py-1.5 text-[#376847]">
              <ShieldCheck size={14} /> Internal only
            </span>
            <span className="rounded-full bg-[#f1eee8] px-3 py-1.5">
              Publishing blocked
            </span>
          </div>
        </div>
        <RiverflowBenchmarkForm
          action={submitRiverflowBenchmark.bind(
            null,
            testWorkspaceId,
            session.id,
          )}
          requestToken={randomUUID()}
          capabilities={capabilities}
          assets={assetOptions}
        />
      </Card>

      <section className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold">Attempts</h2>
            <p className="mt-1 text-sm text-[#716b62]">
              Every submission is preserved with status, cost, references and
              internal assessment.
            </p>
          </div>
          <div className="flex gap-4 text-xs text-[#716b62]">
            <span className="inline-flex items-center gap-1">
              <Clock3 size={14} /> Live job status
            </span>
            <span className="inline-flex items-center gap-1">
              <CircleDollarSign size={14} /> Actual USD cost
            </span>
          </div>
        </div>

        {attemptViews.length >= 2 && (
          <form method="get" className="mt-5 rounded-2xl bg-[#f4f1eb] p-4">
            <input type="hidden" name="sessionId" value={session.id} />
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-2 text-sm font-semibold">
                <Columns2 size={16} /> Compare attempts
              </span>
              {attemptViews.map((attempt) => (
                <label key={attempt.id} className="text-sm">
                  <input
                    type="checkbox"
                    name="compare"
                    value={attempt.id}
                    defaultChecked={requestedComparison.includes(attempt.id)}
                    className="mr-2 accent-[#c85b3d]"
                  />
                  Attempt {attempt.attemptNumber}
                </label>
              ))}
              <Button size="sm" variant="outline" type="submit">
                Show side by side
              </Button>
            </div>
          </form>
        )}

        {comparison.length >= 2 && (
          <div id="comparison" className="mt-6">
            <h3 className="text-lg font-semibold">Side-by-side comparison</h3>
            <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {comparison.map((attempt) => (
                <AttemptCard
                  key={`comparison-${attempt.id}`}
                  attempt={attempt}
                  testWorkspaceId={testWorkspaceId}
                  sessionId={session.id}
                  compact
                />
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 grid gap-4 xl:grid-cols-2">
          {attemptViews.map((attempt) => (
            <AttemptCard
              key={attempt.id}
              attempt={attempt}
              testWorkspaceId={testWorkspaceId}
              sessionId={session.id}
            />
          ))}
        </div>
        {!attemptViews.length && (
          <Card className="mt-5 p-8 text-center text-sm text-[#6b665e]">
            No Riverflow attempts yet.
          </Card>
        )}
      </section>
    </div>
  );
}
