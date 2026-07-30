import Link from "next/link";
import {
  Archive,
  ArrowRight,
  CircleDollarSign,
  Gauge,
  FlaskConical,
  ImageIcon,
  ScanSearch,
  Sparkles,
} from "lucide-react";

import {
  archiveInternalTestWorkspace,
  createInternalTestSession,
  enterInternalTestWorkspace,
} from "@/app/actions/internal-testing";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestWorkspaceAccess } from "@/lib/internal-testing/access";
import { getSimulatedCreditBalance } from "@/lib/internal-testing/billing";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getQuickCreateRolloutMetrics } from "@/lib/quick-create/rollout-metrics";

export default async function TestWorkspacePage({
  params,
}: {
  params: Promise<{ testWorkspaceId: string }>;
}) {
  const { testWorkspaceId } = await params;
  const user = await requireUser();
  const testWorkspace = await requireInternalTestWorkspaceAccess(
    user.id,
    testWorkspaceId,
  );
  const database = createSupabaseAdminClient();
  const [brandResult, assets, sessions, credits, quickCreateMetrics] =
    await Promise.all([
      database
        .from("brands")
        .select(
          "id,name,website_url,industry,onboarding_status,analysis_status,short_description,target_audience,brand_voice",
        )
        .eq("id", testWorkspace.brand_id)
        .single(),
      database
        .from("assets")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", testWorkspace.workspace_id),
      database
        .from("internal_test_sessions")
        .select("id,title,status,session_type,created_at")
        .eq("internal_test_workspace_id", testWorkspaceId)
        .order("created_at", { ascending: false })
        .limit(6),
      getSimulatedCreditBalance(testWorkspaceId),
      getQuickCreateRolloutMetrics(testWorkspace.workspace_id),
    ]);
  if (brandResult.error) throw brandResult.error;
  const brand = brandResult.data;
  const isArchived = testWorkspace.status === "ARCHIVED";
  return (
    <div className="pb-10">
      <Link
        href="/app/testing"
        className="text-sm font-semibold text-[#6a655c]"
      >
        ← Testing Centre
      </Link>
      <div className="mt-6 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-bold uppercase tracking-[.16em] text-[#c35435]">
              Internal test workspace
            </p>
            {isArchived && (
              <span className="rounded-full bg-[#ebe8e1] px-2 py-1 text-xs font-semibold">
                Archived
              </span>
            )}
          </div>
          <h1 className="mt-2 text-4xl font-semibold tracking-[-.05em]">
            {brand.name}
          </h1>
          <p className="mt-2 text-[#67625a]">
            {brand.website_url ?? "No public website"} ·{" "}
            {brand.industry ?? "Other"}
          </p>
        </div>
        {!isArchived && (
          <div className="flex flex-wrap gap-2">
            <form
              action={enterInternalTestWorkspace.bind(
                null,
                testWorkspaceId,
                "auto",
              )}
            >
              <Button type="submit">Use as customer</Button>
            </form>
            <form
              action={archiveInternalTestWorkspace.bind(null, testWorkspaceId)}
            >
              <Button variant="outline" type="submit">
                <Archive size={16} /> Archive workspace
              </Button>
            </form>
          </div>
        )}
      </div>
      <div className="mt-7 grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <ImageIcon className="text-[#9a503b]" size={20} />
          <p className="mt-4 text-3xl font-semibold">{assets.count ?? 0}</p>
          <p className="mt-1 text-sm text-[#6b665e]">
            Discovered and uploaded assets
          </p>
        </Card>
        <Card className="p-5">
          <FlaskConical className="text-[#9a503b]" size={20} />
          <p className="mt-4 text-3xl font-semibold">
            {sessions.data?.length ?? 0}
          </p>
          <p className="mt-1 text-sm text-[#6b665e]">Recent test sessions</p>
        </Card>
        <Card className="p-5">
          <CircleDollarSign className="text-[#9a503b]" size={20} />
          <p className="mt-4 text-3xl font-semibold">{credits}</p>
          <p className="mt-1 text-sm text-[#6b665e]">Test credits remaining</p>
        </Card>
      </div>
      <div className="mt-7 grid gap-4 lg:grid-cols-[1.2fr_.8fr]">
        <Card className="p-6">
          <h2 className="text-xl font-semibold">Run the real journey</h2>
          <p className="mt-2 text-sm leading-6 text-[#67625a]">
            Select “Use as customer” to make this the active workspace. Every
            normal BrandForge page will then use this workspace’s isolated Brand
            Brain, assets, posts and Campaigns.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <form
              action={enterInternalTestWorkspace.bind(
                null,
                testWorkspaceId,
                "onboarding",
              )}
            >
              <button
                type="submit"
                className="h-full w-full rounded-2xl border border-[#e2ddd5] p-4 text-left hover:bg-[#fbfaf7]"
              >
                <ScanSearch size={19} className="text-[#9a503b]" />
                <span className="mt-3 block font-semibold">
                  Onboarding & scan
                </span>
                <span className="mt-1 block text-sm text-[#706b63]">
                  Open the real customer setup.
                </span>
              </button>
            </form>
            <form
              action={enterInternalTestWorkspace.bind(
                null,
                testWorkspaceId,
                "assets",
              )}
            >
              <button
                type="submit"
                className="h-full w-full rounded-2xl border border-[#e2ddd5] p-4 text-left hover:bg-[#fbfaf7]"
              >
                <ImageIcon size={19} className="text-[#9a503b]" />
                <span className="mt-3 block font-semibold">Assets</span>
                <span className="mt-1 block text-sm text-[#706b63]">
                  Open the normal asset library.
                </span>
              </button>
            </form>
            <form
              action={enterInternalTestWorkspace.bind(
                null,
                testWorkspaceId,
                "create",
              )}
            >
              <button
                type="submit"
                className="h-full w-full rounded-2xl border border-[#e2ddd5] p-4 text-left hover:bg-[#fbfaf7]"
              >
                <Sparkles size={19} className="text-[#9a503b]" />
                <span className="mt-3 block font-semibold">Create</span>
                <span className="mt-1 block text-sm text-[#706b63]">
                  Use the normal customer composer.
                </span>
              </button>
            </form>
          </div>
        </Card>
        <Card className="p-6">
          <h2 className="text-xl font-semibold">Start an image test</h2>
          <p className="mt-2 text-sm text-[#67625a]">
            A session preserves every creative attempt and simulated credit
            event.
          </p>
          {isArchived ? (
            <p className="mt-5 rounded-xl bg-[#f2f0eb] p-3 text-sm">
              Restore this workspace before adding a test.
            </p>
          ) : (
            <form
              action={createInternalTestSession.bind(null, testWorkspaceId)}
              className="mt-5 grid gap-3"
            >
              <input
                name="title"
                required
                placeholder="e.g. Summer menu launch"
                className="h-11 rounded-xl border border-[#d9d4cc] bg-white px-3 text-sm"
              />
              <textarea
                name="inputBrief"
                placeholder="Optional scenario or test condition"
                rows={3}
                className="rounded-xl border border-[#d9d4cc] bg-white p-3 text-sm"
              />
              <Button type="submit">
                <Sparkles size={16} /> Create session
              </Button>
            </form>
          )}
        </Card>
      </div>
      <Card className="mt-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.14em] text-[#75479a]">
              Last 30 days
            </p>
            <h2 className="mt-2 text-xl font-semibold">Quick Create rollout</h2>
            <p className="mt-1 text-sm text-[#67625a]">
              Customer-safe journey signals from this isolated workspace.
            </p>
          </div>
          <span className="rounded-full bg-[#eee4f5] px-4 py-2 text-sm font-bold text-[#75479a]">
            {quickCreateMetrics.completionRate}% completion
          </span>
        </div>
        <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Modal opens", quickCreateMetrics.opens],
            ["Results ready", quickCreateMetrics.results],
            ["Abandonments", quickCreateMetrics.abandonments],
            ["Generation failures", quickCreateMetrics.generationFailures],
            ["Upload failures", quickCreateMetrics.uploadFailures],
            [
              "Recommendation overrides",
              quickCreateMetrics.recommendationOverrides,
            ],
            ["Close and reopen", quickCreateMetrics.reopens],
            [
              "Average first result",
              quickCreateMetrics.averageTimeToResultSeconds === null
                ? "—"
                : `${quickCreateMetrics.averageTimeToResultSeconds}s`,
            ],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-[#f7f4f8] p-4">
              <dt className="text-xs text-[#777078]">{label}</dt>
              <dd className="mt-2 text-2xl font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card className="mt-4 overflow-hidden border-[#d9c9e5] bg-[#fbf8fd] p-6">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div className="max-w-2xl">
            <span className="inline-flex size-10 items-center justify-center rounded-xl bg-[#eee4f5] text-[#75479a]">
              <Gauge size={20} />
            </span>
            <h2 className="mt-4 text-xl font-semibold">Riverflow benchmark</h2>
            <p className="mt-2 text-sm leading-6 text-[#67625a]">
              Compare the four allowlisted Riverflow models using approved
              assets, isolated generation jobs, private previews and actual
              provider costs.
            </p>
          </div>
          <Link
            href={`/app/testing/${testWorkspaceId}/riverflow`}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#75479a] px-5 py-3 text-sm font-semibold text-white"
          >
            Open benchmark <ArrowRight size={16} />
          </Link>
        </div>
      </Card>
      <Card className="mt-4 overflow-hidden border-[#d9c9e5] bg-[#fbf8fd] p-6">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div className="max-w-2xl">
            <span className="inline-flex size-10 items-center justify-center rounded-xl bg-[#eee4f5] text-[#75479a]">
              <FlaskConical size={20} />
            </span>
            <h2 className="mt-4 text-xl font-semibold">
              Creative Editor testing
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#67625a]">
              Test the editor against real projects, retain qualitative
              outcomes, and keep template qualification explicit.
            </p>
          </div>
          <Link
            href={`/app/testing/${testWorkspaceId}/editor`}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#75479a] px-5 py-3 text-sm font-semibold text-white"
          >
            Open editor tests <ArrowRight size={16} />
          </Link>
        </div>
      </Card>
      <Card className="mt-4 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold">Sessions and attempts</h2>
            <p className="mt-1 text-sm text-[#67625a]">
              Attempts are retained as an audit trail; they are never
              overwritten.
            </p>
          </div>
        </div>
        {sessions.data?.length ? (
          <div className="mt-4 divide-y divide-[#e4e0d9]">
            {sessions.data.map((session) => (
              <Link
                key={session.id}
                href={
                  session.session_type === "RIVERFLOW_BENCHMARK"
                    ? `/app/testing/${testWorkspaceId}/riverflow?sessionId=${session.id}`
                    : `/app/testing/${testWorkspaceId}/sessions/${session.id}`
                }
                className="flex items-center justify-between py-4 text-sm hover:text-[#9a503b]"
              >
                <span>
                  <strong>{session.title}</strong>
                  <span className="ml-3 text-[#777167]">{session.status}</span>
                </span>
                <ArrowRight size={16} />
              </Link>
            ))}
          </div>
        ) : (
          <p className="mt-4 text-sm text-[#777167]">No sessions yet.</p>
        )}
      </Card>
    </div>
  );
}
