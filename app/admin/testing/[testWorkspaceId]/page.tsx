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
import { updateAdminRendererOverride } from "@/app/actions/admin-renderer-override";
import { updateSlideshowTestControls } from "@/app/actions/slideshow-testing";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestWorkspaceAccess } from "@/lib/internal-testing/access";
import { getSimulatedCreditBalance } from "@/lib/internal-testing/billing";
import { parseCreativeRendererOverride } from "@/lib/internal-testing/renderer-override";
import { READY_TO_USE_STORED_TEMPLATES } from "@/lib/templates/stored-layered-templates";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getQuickCreateRolloutMetrics } from "@/lib/quick-create/rollout-metrics";
import { getCreativeSourceDiagnostics } from "@/lib/creatives/sources/admin-read-model";
import { getSlideshowSourceMetrics } from "@/lib/creatives/tiktok-slideshow/analytics";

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
  const [sourceDiagnostics, slideshowMetrics, visualSettingsResult] =
    await Promise.all([
      getCreativeSourceDiagnostics({
        workspaceId: testWorkspace.workspace_id,
        limit: 8,
      }),
      getSlideshowSourceMetrics(testWorkspace.workspace_id),
      database
        .from("workspace_settings")
        .select(
          "slideshow_visual_preference,allow_stock_supporting_images,allow_ai_supporting_images,slideshow_test_controls",
        )
        .eq("workspace_id", testWorkspace.workspace_id)
        .maybeSingle(),
    ]);
  if (visualSettingsResult.error) throw visualSettingsResult.error;
  const testControls =
    visualSettingsResult.data?.slideshow_test_controls &&
    typeof visualSettingsResult.data.slideshow_test_controls === "object"
      ? (visualSettingsResult.data.slideshow_test_controls as Record<
          string,
          unknown
        >)
      : {};
  const rendererOverride = parseCreativeRendererOverride(
    testControls.creativeRendererOverride,
  );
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
      <Card className="mt-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.14em] text-[#75479a]">
              Last 30 days
            </p>
            <h2 className="mt-2 text-xl font-semibold">
              Slideshow source performance
            </h2>
            <p className="mt-1 text-sm text-[#67625a]">
              Selection mix, replacement behaviour and missing-asset requests.
            </p>
          </div>
          <span className="rounded-full bg-[#eee4f5] px-4 py-2 text-sm font-bold text-[#75479a]">
            {slideshowMetrics.replacementRate}% replaced
          </span>
        </div>
        <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Source plans", slideshowMetrics.plans],
            ["Real assets", slideshowMetrics.realAssets],
            ["Website assets", slideshowMetrics.websiteAssets],
            ["Licensed stock", slideshowMetrics.stockAssets],
            ["AI visuals", slideshowMetrics.aiAssets],
            ["Branded graphics", slideshowMetrics.structuredVisuals],
            ["Replacements", slideshowMetrics.replacements],
            ["Asset requests", slideshowMetrics.assetRequests],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-[#f7f4f8] p-4">
              <dt className="text-xs text-[#777078]">{label}</dt>
              <dd className="mt-2 text-2xl font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card className="mt-4 p-6">
        <div className="grid gap-7 lg:grid-cols-[.85fr_1.15fr]">
          <form
            action={updateSlideshowTestControls.bind(null, testWorkspaceId)}
          >
            <p className="eyebrow mb-3">Resolver test controls</p>
            <h2 className="text-xl font-semibold">
              Simulate source conditions
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#67625a]">
              These controls only affect this isolated, publishing-disabled test
              workspace.
            </p>
            <label className="mt-5 block text-sm font-semibold">
              Force visual preference
              <select
                name="forcedPreference"
                defaultValue={String(
                  testControls.forcedPreference ?? "workspace_default",
                )}
                className="mt-2 h-11 w-full rounded-xl border border-[#d9d4cc] bg-white px-3 text-sm font-normal"
              >
                <option value="workspace_default">Workspace default</option>
                <option value="real_assets">Real assets</option>
                <option value="balanced">Balanced</option>
                <option value="general_images">General images</option>
              </select>
            </label>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {[
                ["disableStock", "Disable stock"],
                ["disableAi", "Disable AI"],
                ["simulateNoRealAssets", "No real assets"],
                ["simulateNoStockResults", "No stock results"],
                ["simulateEvidenceRequired", "Evidence required"],
                ["simulateDiscoveredAsset", "Discovered asset"],
                ["simulateUnapprovedAsset", "Unapproved asset"],
              ].map(([name, label]) => (
                <label
                  key={name}
                  className="flex items-center gap-2 rounded-xl bg-[#f7f4f8] px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    name={name}
                    defaultChecked={testControls[name] === true}
                  />
                  {label}
                </label>
              ))}
            </div>
            <Button type="submit" className="mt-4">
              Save test controls
            </Button>
          </form>
          <div>
            <p className="eyebrow mb-3">Latest decisions</p>
            <h2 className="text-xl font-semibold">Source diagnostics</h2>
            <p className="mt-2 text-sm text-[#67625a]">
              Workspace preference:{" "}
              {visualSettingsResult.data?.slideshow_visual_preference ??
                "balanced"}
              {" · "}Stock{" "}
              {visualSettingsResult.data?.allow_stock_supporting_images
                ? "on"
                : "off"}
              {" · "}AI{" "}
              {visualSettingsResult.data?.allow_ai_supporting_images
                ? "on"
                : "off"}
            </p>
            <div className="mt-4 space-y-2">
              {sourceDiagnostics.length ? (
                sourceDiagnostics.map((diagnostic) => (
                  <div
                    key={diagnostic.strategyId}
                    className="rounded-2xl border border-[#e5e0e6] bg-white p-4 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong>
                        {diagnostic.selected?.sourceType?.replaceAll(
                          "_",
                          " ",
                        ) ?? "No source selected"}
                      </strong>
                      <span className="rounded-full bg-[#f2ebf5] px-2 py-1 text-xs">
                        {diagnostic.effectivePreference ?? "default"}
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-[#706a70]">
                      Override: {diagnostic.slideshowOverride ?? "none"} ·
                      Evidence override:{" "}
                      {diagnostic.evidenceOverride ? "yes" : "no"} · Provider:{" "}
                      {diagnostic.selected?.provider ?? "internal"} · Score:{" "}
                      {diagnostic.selected?.score?.toFixed(2) ?? "—"}
                    </p>
                    {diagnostic.selected?.fallbackReason ? (
                      <p className="mt-1 text-xs text-[#96351f]">
                        Fallback:{" "}
                        {diagnostic.selected.fallbackReason.replaceAll(
                          "_",
                          " ",
                        )}
                      </p>
                    ) : null}
                    {diagnostic.alternatives.length ? (
                      <details className="mt-2 text-xs text-[#706a70]">
                        <summary className="cursor-pointer font-semibold">
                          {diagnostic.alternatives.length} scored alternative
                          {diagnostic.alternatives.length === 1 ? "" : "s"}
                        </summary>
                        <ul className="mt-2 space-y-1 pl-4">
                          {diagnostic.alternatives.map((alternative, index) => (
                            <li
                              key={`${alternative.sourceType}-${alternative.sourceId ?? index}`}
                            >
                              {alternative.sourceType.replaceAll("_", " ")} ·{" "}
                              {alternative.score?.toFixed(2) ?? "—"} ·{" "}
                              {alternative.rejectionReason?.replaceAll(
                                "_",
                                " ",
                              ) ?? "lower score"}
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : null}
                  </div>
                ))
              ) : (
                <p className="rounded-2xl bg-[#f7f4f8] p-4 text-sm text-[#706a70]">
                  No slideshow source decisions have been recorded yet.
                </p>
              )}
            </div>
          </div>
        </div>
      </Card>
      <Card className="mt-4 border-[#d9c9e5] bg-[#fbf8fd] p-6">
        <p className="eyebrow mb-3">Admin override</p>
        <h2 className="text-xl font-semibold">
          Force creative renderer (Admin override)
        </h2>
        <p className="mt-2 text-sm text-[#67625a]">
          Force which rendering pipeline generates new image posts in this
          internal test workspace. External customer workspaces always use Auto.
        </p>
        <form
          action={updateAdminRendererOverride.bind(null, testWorkspaceId)}
          className="mt-5 grid gap-4 md:grid-cols-3"
        >
          <label className="block text-sm font-semibold">
            Renderer mode
            <select
              name="mode"
              defaultValue={rendererOverride.mode}
              className="mt-2 h-11 w-full rounded-xl border border-[#d9d4cc] bg-white px-3 text-sm font-normal"
            >
              <option value="auto">Auto (Backend decides)</option>
              <option value="stored_layered">
                Stored Layered Templates (Sharp + Fabric)
              </option>
              <option value="playwright_html">Playwright HTML Renderer</option>
              <option value="imejis">Imejis API Renderer</option>
              <option value="ai_image">AI Image</option>
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Stored Template (optional)
            <select
              name="storedTemplateKey"
              defaultValue={rendererOverride.storedTemplateKey ?? ""}
              className="mt-2 h-11 w-full rounded-xl border border-[#d9d4cc] bg-white px-3 text-sm font-normal"
            >
              <option value="">Auto (select best match)</option>
              {READY_TO_USE_STORED_TEMPLATES.map((template) => (
                <option key={template.templateKey} value={template.templateKey}>
                  {template.name} ({template.templateKey})
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Imejis Design ID (optional)
            <input
              type="text"
              name="imejisDesignId"
              defaultValue={rendererOverride.imejisDesignId ?? ""}
              placeholder="e.g. dsn_123456"
              className="mt-2 h-11 w-full rounded-xl border border-[#d9d4cc] bg-white px-3 text-sm font-normal"
            />
          </label>
          <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#706a70]">
              Active mode: <strong>{rendererOverride.mode}</strong>
              {rendererOverride.storedTemplateKey
                ? ` · Template: ${rendererOverride.storedTemplateKey}`
                : ""}
              {rendererOverride.imejisDesignId
                ? ` · Imejis ID: ${rendererOverride.imejisDesignId}`
                : ""}
            </p>
            <Button type="submit">Save renderer override</Button>
          </div>
        </form>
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
      <Card className="mt-4 overflow-hidden border-[#18181B]/[0.09] bg-[#FFFFFF] p-6">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div className="max-w-2xl">
            <span className="inline-flex size-10 items-center justify-center rounded-xl bg-[#FFF3EF] text-[#EA5837]">
              <Sparkles size={20} />
            </span>
            <h2 className="mt-4 text-xl font-semibold text-[#18181B]">
              Vision-to-JSON Blueprint Converter
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#52525B]">
              Browse your 901 Supabase ad references, convert any layout into
              validated editable JSON, compare side-by-side, and open straight
              in the drag-and-drop editor.
            </p>
          </div>
          <Link
            href={`/app/testing/${testWorkspaceId}/blueprints`}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#EA5837] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#D44828]"
          >
            Open blueprint converter <ArrowRight size={16} />
          </Link>
        </div>
      </Card>
      <Card className="mt-4 overflow-hidden border-[#d9c9e5] bg-[#fbf8fd] p-6">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div className="max-w-2xl">
            <span className="inline-flex size-10 items-center justify-center rounded-xl bg-[#eee4f5] text-[#75479a]">
              <Sparkles size={20} />
            </span>
            <h2 className="mt-4 text-xl font-semibold">
              Imejis Renderer playground
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#67625a]">
              Test live renders with your Imejis API key and design IDs, inject
              workspace photos, and save rendered creatives as real posts.
            </p>
          </div>
          <Link
            href={`/app/testing/${testWorkspaceId}/imejis`}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#75479a] px-5 py-3 text-sm font-semibold text-white"
          >
            Open Imejis playground <ArrowRight size={16} />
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
