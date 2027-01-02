import { shortlist } from "@/lib/marketing-workflows/core";
import { PatternBatch } from "@/components/inspiration/pattern-batch";
import { Insights } from "@/components/inspiration/insights";
import Link from "next/link";

import {
  addCreativeSource,
  refreshBrandPatternMatches,
  refreshCreativeSource,
  setCreativePatternAutopilot,
  setCreativePatternBlocked,
  setCreativePatternPreferred,
  setCreativeSourceActive,
  startPatternGeneration,
} from "@/app/actions/creative-intelligence";
import { savePatternToStudioTemplate } from "@/app/actions/studio-templates";
import {
  InspirationActionForm,
  InspirationSubmitButton,
} from "@/components/inspiration/inspiration-action-form";
import {
  ArrowRight,
  ArrowsClockwise,
  BookmarkSimple,
  Check,
  CheckCircle,
  Compass,
  Eye,
  Info,
  Layout,
  Lightning,
  Pause,
  Play,
  Plus,
  Prohibit,
  ShieldCheck,
  Stack,
} from "@/components/inspiration/inspiration-icons";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { isCreativeIntelligenceEnabled } from "@/lib/config/features";
import { parseCreativePatternPreferences } from "@/lib/creative-intelligence/preferences";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ModuleIntroModal } from "@/components/ui/module-intro-modal";

function when(value?: string | null) {
  if (!value) return "Not refreshed yet";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export default async function InspirationPage({
  searchParams,
}: {
  searchParams: Promise<{ brand?: string }>;
}) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) return <EmptyState />;
  const params = await searchParams;
  const database = createSupabaseAdminClient();
  const [{ data: brands, error: brandsError }, { data: settings }] =
    await Promise.all([
      database
        .from("brands")
        .select("id,name,onboarding_status")
        .eq("workspace_id", membership.workspace_id)
        .in("onboarding_status", ["REVIEW_REQUIRED", "COMPLETE"])
        .order("updated_at", { ascending: false }),
      database
        .from("workspace_settings")
        .select(
          "creative_pattern_autopilot_enabled,creative_pattern_preferences",
        )
        .eq("workspace_id", membership.workspace_id)
        .maybeSingle(),
    ]);
  if (brandsError) throw brandsError;
  const brand =
    (brands ?? []).find((item) => item.id === params.brand) ?? brands?.[0];
  if (!brand) return <EmptyState />;
  const preferences = parseCreativePatternPreferences(
    settings?.creative_pattern_preferences,
  );
  // Keep optional CI reads soft-failing so a missing embed or empty table
  // never takes down the whole Inspiration page for customers.
  const [
    sourcesResult,
    patternsResult,
    creativeCountResult,
    proposedCountResult,
    recentCreativesResult,
  ] = await Promise.all([
    database
      .from("creative_sources")
      .select(
        "id,label,source_type,competitor_name,keyword,country_code,is_active,collection_enabled,collection_status,last_refreshed_at,last_refresh_status,last_collection_error,first_collection_found_no_ads",
      )
      .eq("brand_id", brand.id)
      .order("created_at", { ascending: false }),
    database
      .from("pattern_matches")
      .select(
        "match_score,reasons,creative_pattern_id,creative_patterns(id,name,description,format,objective,hook_formula,quality_score,business_types,required_assets,status,family)",
      )
      .eq("brand_id", brand.id)
      .gt("match_score", 0)
      .order("match_score", { ascending: false })
      .limit(12),
    database
      .from("discovered_creatives")
      .select("id", { count: "exact", head: true })
      .eq("brand_id", brand.id),
    database
      .from("creative_patterns")
      .select("id", { count: "exact", head: true })
      .eq("status", "PROPOSED"),
    database
      .from("discovered_creatives")
      .select("id,media_type,analysis_status,fetch_status,created_at")
      .eq("brand_id", brand.id)
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  if (sourcesResult.error)
    console.error("Inspiration sources query failed", sourcesResult.error);
  if (patternsResult.error)
    console.error("Inspiration patterns query failed", patternsResult.error);
  if (recentCreativesResult.error)
    console.error(
      "Inspiration creatives query failed",
      recentCreativesResult.error,
    );

  const sources = sourcesResult.data ?? [];
  const creativeCount = creativeCountResult.count ?? 0;
  const proposedCount = proposedCountResult.count ?? 0;
  const recentCreatives = recentCreativesResult.data ?? [];
  const activeSourceCount = sources.filter((source) => source.is_active).length;

  const creativeIds = recentCreatives.map((item) => item.id);
  const { data: analyses } = creativeIds.length
    ? await database
        .from("creative_analyses")
        .select(
          "discovered_creative_id,format,objective,hook_type,primary_angle",
        )
        .in("discovered_creative_id", creativeIds)
    : {
        data: [] as Array<{
          discovered_creative_id: string;
          format: string | null;
          objective: string | null;
          hook_type: string | null;
          primary_angle: string | null;
        }>,
      };
  const analysisByCreative = new Map(
    (analyses ?? []).map((row) => [row.discovered_creative_id, row]),
  );

  const sourceIds = sources.map((source) => source.id);
  const { data: sourceCounts } = sourceIds.length
    ? await database
        .from("discovered_creatives")
        .select("source_id")
        .in("source_id", sourceIds)
    : { data: [] as Array<{ source_id: string }> };
  const adsBySource = new Map<string, number>();
  for (const row of sourceCounts ?? []) {
    adsBySource.set(row.source_id, (adsBySource.get(row.source_id) ?? 0) + 1);
  }

  const preferredIds = preferences.preferredPatternIds ?? [];
  const patternRows = (patternsResult.data ?? []).flatMap((match) => {
    const pattern = Array.isArray(match.creative_patterns)
      ? match.creative_patterns[0]
      : match.creative_patterns;
    return pattern
      ? [
          {
            ...pattern,
            matchScore: Number(match.match_score),
            reasons: Array.isArray(match.reasons) ? match.reasons : [],
            preferred: preferredIds.includes(pattern.id),
          },
        ]
      : [];
  });

  const autopilotEnabled = Boolean(
    settings?.creative_pattern_autopilot_enabled,
  );

  return (
    <div className="mx-auto max-w-6xl pb-16 text-[#18181B]">
      {/* Page Header */}
      <header className="flex flex-col justify-between gap-4 border-b border-zinc-900/[0.08] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-[12px] font-medium text-[#71717A]">
            Creative intelligence
          </p>
          <h1 className="mt-1 text-[26px] font-semibold tracking-[-0.025em] text-[#18181B] sm:text-[28px]">
            Instagram inspiration
          </h1>
          <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-[#52525B]">
            Abstract the winning structure behind public market ads, then
            generate original posts tailored to {brand.name}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <ModuleIntroModal
            moduleKey="instagram-inspiration"
            eyebrow="Creative intelligence"
            title="Welcome to Instagram inspiration"
            description={`Turn high-performing public ads in your market into original posts tailored to ${brand.name} — without copying anyone's text or visuals.`}
            steps={[
              {
                title: "Track a competitor",
                detail:
                  "Paste any public Meta Ad Library page URL or numeric page ID on the right.",
              },
              {
                title: "Extract winning patterns",
                detail:
                  "BrandForge analyses hooks, pacing, and layout structure from active ads.",
              },
              {
                title: "Generate original posts",
                detail:
                  "Create brand-safe posts in one click or feed approved patterns into Autopilot.",
              },
            ]}
            highlight={{
              title: "Originality is built in",
              detail:
                "BrandForge strips out competitor copy, logos, and assets — keeping only the proven creative structure before anything reaches your queue.",
              tone: "safety",
            }}
            ctaLabel="Got it, start exploring"
          />
          <InspirationActionForm
            action={refreshBrandPatternMatches.bind(null, brand.id)}
            successMessage="Pattern matches refreshed."
          >
            <InspirationSubmitButton
              pendingLabel="Refreshing…"
              className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-zinc-900/[0.12] bg-white px-3.5 text-[13px] font-medium text-[#18181B] shadow-[0_1px_2px_rgba(24,24,27,0.04)] hover:border-zinc-900/[0.2] hover:bg-[#FAF9F7]"
            >
              <ArrowsClockwise size={15} className="text-[#52525B]" />
              Refresh matches
            </InspirationSubmitButton>
          </InspirationActionForm>

          <InspirationActionForm
            action={setCreativePatternAutopilot.bind(
              null,
              brand.id,
              !autopilotEnabled,
            )}
            successMessage={
              autopilotEnabled
                ? "Pattern Autopilot turned off."
                : "Pattern Autopilot enabled."
            }
          >
            <InspirationSubmitButton
              pendingLabel="Updating…"
              className={`inline-flex h-9 items-center gap-2 rounded-[10px] px-3.5 text-[13px] font-medium transition-colors ${
                autopilotEnabled
                  ? "border border-[#EA5837]/30 bg-[#FFF3EF] text-[#D44828] hover:bg-[#FFE8E0]"
                  : "bg-[#18181B] text-white shadow-[0_1px_2px_rgba(24,24,27,0.12)] hover:bg-[#27272A]"
              }`}
            >
              <Lightning
                size={15}
                weight={autopilotEnabled ? "fill" : "regular"}
              />
              {autopilotEnabled ? "Pattern Autopilot on" : "Use in Autopilot"}
            </InspirationSubmitButton>
          </InspirationActionForm>
        </div>
      </header>

      {/* Feature / Setup Notice */}
      {!isCreativeIntelligenceEnabled() && (
        <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-900/15 bg-amber-50/70 px-4 py-3 text-[13px] leading-relaxed text-amber-950">
          <Info size={17} className="mt-0.5 shrink-0 text-amber-700" />
          <p>
            Creative Intelligence is currently disabled for this environment.
            Enable the feature flag and configure{" "}
            <code className="rounded bg-amber-900/10 px-1.5 py-0.5 font-mono text-[12px]">
              APIFY_TOKEN
            </code>{" "}
            to start collecting live Meta Ad Library creatives.
          </p>
        </div>
      )}

      {/* Segmented KPI Strip */}
      <section
        aria-label="Inspiration metrics"
        className="mt-6 grid divide-y divide-zinc-900/[0.08] overflow-hidden rounded-2xl border border-zinc-900/[0.09] bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0"
      >
        <MetricCell
          icon={<Compass size={17} className="text-[#71717A]" />}
          label="Active sources"
          value={activeSourceCount}
          hint={
            sources.length > 0
              ? `${sources.length} total configured`
              : "No competitors tracked"
          }
        />
        <MetricCell
          icon={<Stack size={17} className="text-[#71717A]" />}
          label="Creatives discovered"
          value={creativeCount}
          hint="Public image & carousel ads"
        />
        <MetricCell
          icon={<Layout size={17} className="text-[#71717A]" />}
          label="Patterns awaiting review"
          value={proposedCount}
          hint="Queued for safety & structure QA"
        />
      </section>

      {/* Main Two-Column Workspace */}
      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Left Column: Patterns, Originality Guarantee, Market Structures */}
        <div className="space-y-8">
          {/* Winning Patterns */}
          <section>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[#18181B]">
                    Winning patterns for {brand.name}
                  </h2>
                  {patternRows.length > 0 && (
                    <span className="rounded-md bg-[#F3F1EC] px-2 py-0.5 text-[12px] font-medium tabular-nums text-[#52525B]">
                      {patternRows.length}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[13px] text-[#71717A]">
                  Ranked by business fit, available brand assets, and recent
                  content history.
                </p>
              </div>
              <Link
                href="/app/autopilot"
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#EA5837] transition-colors hover:text-[#D44828]"
              >
                Open Autopilot
                <ArrowRight size={14} />
              </Link>
            </div>

            <Insights
              memory={
                !!process.env.BRAND_REFERENCE_EMBEDDING_KEY &&
                !!process.env.BRAND_REFERENCE_IDS?.split(",").includes(brand.id)
              }
              key={brand.id}
              brand={brand.id}
            />
            <PatternBatch
              key={brand.id + "-batch"}
              brand={brand.id}
              patterns={shortlist(isCreativeIntelligenceEnabled() ? patternRows : [], preferences).map(
                ({ id, name }) => ({ id, name }),
              )}
            />
            <div className="mt-4 space-y-3">
              {patternRows.length ? (
                patternRows.map((pattern) => (
                  <article
                    key={pattern.id}
                    className="rounded-2xl border border-zinc-900/[0.09] bg-white p-5 transition-colors hover:border-zinc-900/[0.16]"
                  >
                    <div className="flex flex-col justify-between gap-5 sm:flex-row">
                      <div className="min-w-0 flex-1">
                        {/* Badges row */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center rounded-md border border-zinc-900/[0.08] bg-[#FAF9F7] px-2 py-0.5 text-[11px] font-medium text-[#52525B]">
                            {pattern.format === "CAROUSEL"
                              ? "Carousel"
                              : "Static"}
                          </span>
                          {pattern.family && (
                            <span className="inline-flex items-center rounded-md border border-zinc-900/[0.08] bg-[#FAF9F7] px-2 py-0.5 text-[11px] font-medium capitalize text-[#52525B]">
                              {String(pattern.family)
                                .replaceAll("_", " ")
                                .toLowerCase()}
                            </span>
                          )}
                          <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-emerald-700">
                            {pattern.matchScore}% fit
                          </span>
                          {pattern.preferred && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-[#FFF3EF] px-2 py-0.5 text-[11px] font-medium text-[#D44828]">
                              <BookmarkSimple size={11} weight="fill" />
                              Saved for Autopilot
                            </span>
                          )}
                        </div>

                        {/* Title & Description */}
                        <h3 className="mt-2.5 text-[16px] font-semibold tracking-[-0.015em] text-[#18181B]">
                          {pattern.name}
                        </h3>
                        <p className="mt-1 text-[13.5px] leading-relaxed text-[#52525B]">
                          {pattern.description}
                        </p>

                        {/* Hook structure callout */}
                        {pattern.hook_formula && (
                          <div className="mt-3.5 rounded-[10px] border border-zinc-900/[0.06] bg-[#FAF9F7] px-3.5 py-2.5">
                            <p className="text-[11px] font-medium text-[#71717A]">
                              Hook structure
                            </p>
                            <p className="mt-0.5 text-[13px] font-medium text-[#18181B]">
                              {pattern.hook_formula}
                            </p>
                          </div>
                        )}

                        {/* Match reasons */}
                        {pattern.reasons.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
                            {pattern.reasons
                              .slice(0, 3)
                              .map((reason: string) => (
                                <span
                                  key={reason}
                                  className="inline-flex items-center gap-1.5 text-[12px] text-[#52525B]"
                                >
                                  <Check
                                    size={12}
                                    className="shrink-0 text-emerald-600"
                                  />
                                  {reason}
                                </span>
                              ))}
                          </div>
                        )}
                      </div>

                      {/* Right-hand action rail */}
                      <div className="flex shrink-0 flex-col gap-2 sm:w-[172px]">
                        <form
                          action={startPatternGeneration.bind(
                            null,
                            pattern.id,
                            "SINGLE",
                          )}
                        >
                          <InspirationSubmitButton
                            pendingLabel="Opening…"
                            className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#EA5837] px-3.5 text-[13px] font-medium text-white shadow-[0_1px_2px_rgba(234,88,55,0.22)] hover:bg-[#D44828]"
                          >
                            <Lightning size={14} weight="fill" />
                            Generate post
                          </InspirationSubmitButton>
                        </form>

                        <form
                          action={startPatternGeneration.bind(
                            null,
                            pattern.id,
                            "THREE_VARIATIONS",
                          )}
                        >
                          <InspirationSubmitButton
                            pendingLabel="Generating 3…"
                            className="inline-flex h-9 w-full items-center justify-center rounded-[10px] border border-zinc-900/[0.12] bg-white px-3.5 text-[13px] font-medium text-[#18181B] hover:border-zinc-900/[0.2] hover:bg-[#FAF9F7]"
                          >
                            3 variations
                          </InspirationSubmitButton>
                        </form>

                        <InspirationActionForm
                          action={savePatternToStudioTemplate.bind(
                            null,
                            membership.workspace_id,
                            {
                              id: pattern.id,
                              title: pattern.name,
                              summary: pattern.description ?? "",
                              hookFormula: pattern.hook_formula ?? null,
                              format: pattern.format ?? null,
                            },
                          )}
                          successMessage="Saved to Studio."
                        >
                          <InspirationSubmitButton
                            pendingLabel="Saving…"
                            className="inline-flex h-9 w-full items-center justify-center rounded-[10px] border border-zinc-900/[0.12] bg-[#FAF9F7] px-3.5 text-[13px] font-medium text-[#18181B] hover:border-zinc-900/[0.22] hover:bg-white"
                          >
                            Save to Studio
                          </InspirationSubmitButton>
                        </InspirationActionForm>

                        <div className="mt-0.5 flex items-center gap-1.5">
                          <form
                            className="flex-1"
                            action={setCreativePatternPreferred.bind(
                              null,
                              pattern.id,
                              !pattern.preferred,
                            )}
                          >
                            <InspirationSubmitButton
                              pendingLabel="Saving…"
                              className="inline-flex h-8 w-full items-center justify-center gap-1 rounded-[8px] border border-zinc-900/[0.08] bg-[#FAF9F7] px-2 text-[12px] font-medium text-[#52525B] hover:border-zinc-900/[0.15] hover:text-[#18181B]"
                            >
                              <BookmarkSimple
                                size={13}
                                weight={pattern.preferred ? "fill" : "regular"}
                              />
                              {pattern.preferred ? "Saved" : "Autopilot"}
                            </InspirationSubmitButton>
                          </form>

                          <form
                            action={setCreativePatternBlocked.bind(
                              null,
                              pattern.id,
                              true,
                            )}
                          >
                            <InspirationSubmitButton
                              pendingLabel="…"
                              className="inline-flex h-8 items-center justify-center gap-1 rounded-[8px] border border-zinc-900/[0.08] bg-[#FAF9F7] px-2.5 text-[12px] font-medium text-[#71717A] hover:border-red-900/20 hover:bg-red-50/60 hover:text-red-700"
                            >
                              <Prohibit size={13} />
                              Block
                            </InspirationSubmitButton>
                          </form>
                        </div>
                      </div>
                    </div>
                  </article>
                ))
              ) : (
                <div className="rounded-2xl border border-zinc-900/[0.09] bg-white p-6 sm:p-7">
                  <div className="flex items-start gap-3.5">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-zinc-900/[0.08] bg-[#FAF9F7] text-[#18181B]">
                      <Compass size={20} />
                    </span>
                    <div>
                      <h3 className="text-[15px] font-semibold text-[#18181B]">
                        No winning patterns matched yet
                      </h3>
                      <p className="mt-1 text-[13.5px] leading-relaxed text-[#52525B]">
                        Add a competitor Meta Ad Library page on the right to
                        start collecting public ads and extracting reusable
                        creative structures.
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 grid gap-3 border-t border-zinc-900/[0.07] pt-5 sm:grid-cols-3">
                    <WorkflowStep
                      step="1"
                      title="Track a competitor"
                      description="Paste a Meta Ad Library page URL or numeric page ID."
                    />
                    <WorkflowStep
                      step="2"
                      title="Extract structure"
                      description="Eligible ads are analyzed for hooks, layout, and pacing."
                    />
                    <WorkflowStep
                      step="3"
                      title="Generate posts"
                      description="Approved patterns appear here ready for 1-click creation."
                    />
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Originality Guarantee Callout */}
          <div className="flex items-start gap-3.5 rounded-xl border border-zinc-900/[0.08] bg-[#F3F1EC] px-4 py-3.5">
            <ShieldCheck
              size={18}
              className="mt-0.5 shrink-0 text-emerald-700"
            />
            <div>
              <h3 className="text-[13px] font-semibold text-[#18181B]">
                Originality is built in
              </h3>
              <p className="mt-0.5 text-[13px] leading-relaxed text-[#52525B]">
                Patterns carry only abstract structure. BrandForge strips out
                competitor copy, brand assets, and distinctive visual
                compositions before any post enters your approval queue.
              </p>
            </div>
          </div>

          {/* Market Structures Found */}
          <section>
            <div>
              <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[#18181B]">
                Market structures found
              </h2>
              <p className="mt-0.5 text-[13px] text-[#71717A]">
                Recent public ads analyzed for format, angle, and objective.
              </p>
            </div>

            <div className="mt-4 overflow-hidden rounded-2xl border border-zinc-900/[0.09] bg-white">
              {recentCreatives.length ? (
                <div className="divide-y divide-zinc-900/[0.07]">
                  {recentCreatives.map((creative) => {
                    const analysis = analysisByCreative.get(creative.id);
                    const isAnalyzed =
                      creative.analysis_status === "ANALYZED" ||
                      creative.analysis_status === "COMPLETED";
                    return (
                      <div
                        key={creative.id}
                        className="flex flex-col justify-between gap-2 px-4 py-3.5 transition-colors hover:bg-[#FAF9F7]/70 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-[#71717A]">
                            <span className="rounded bg-[#F3F1EC] px-1.5 py-0.5 text-[#52525B]">
                              {creative.media_type}
                            </span>
                            {analysis?.format && <span>{analysis.format}</span>}
                            <span>·</span>
                            <span
                              className={
                                isAnalyzed
                                  ? "text-emerald-700"
                                  : "text-[#71717A]"
                              }
                            >
                              {creative.analysis_status
                                .replaceAll("_", " ")
                                .toLowerCase()}
                            </span>
                          </div>
                          <p className="mt-1 truncate text-[13.5px] font-medium text-[#18181B]">
                            {analysis?.primary_angle ||
                              analysis?.hook_type ||
                              "Structure captured"}
                          </p>
                        </div>

                        <div className="shrink-0 text-[12px] text-[#52525B]">
                          {analysis?.objective ? (
                            <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-900/[0.08] bg-[#FAF9F7] px-2.5 py-1 capitalize">
                              <Eye size={13} className="text-[#71717A]" />
                              {String(analysis.objective)
                                .replaceAll("_", " ")
                                .toLowerCase()}
                            </span>
                          ) : (
                            <span className="text-[#71717A]">
                              Waiting for analysis
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="px-5 py-7 text-center">
                  <p className="text-[13.5px] font-medium text-[#18181B]">
                    No market structures captured yet
                  </p>
                  <p className="mt-1 text-[13px] text-[#71717A]">
                    Structures appear here automatically after sources refresh
                    and eligible ads are analyzed.
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Right Sidebar: Add Inspiration + Your Sources */}
        <aside className="space-y-5 lg:sticky lg:top-6">
          {/* Add Competitor Form Card */}
          <div className="rounded-2xl border border-zinc-900/[0.09] bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#18181B]">
                Track a competitor
              </h2>
              <span className="rounded-md bg-[#F3F1EC] px-2 py-0.5 text-[11px] font-medium text-[#52525B]">
                Weekly sync
              </span>
            </div>
            <p className="mt-1 text-[13px] leading-relaxed text-[#52525B]">
              Monitor a specific advertiser’s Meta Ad Library page to collect
              only their public creatives.
            </p>

            <InspirationActionForm
              action={addCreativeSource}
              successMessage="Inspiration source added — exact-page collection queued."
              className="mt-4 space-y-3.5"
            >
              <input type="hidden" name="brandId" value={brand.id} />
              <input type="hidden" name="sourceType" value="META_COMPETITOR" />

              <div>
                <label
                  htmlFor="inspiration-label"
                  className="block text-[12px] font-medium text-[#18181B]"
                >
                  Source label <span className="text-[#EA5837]">*</span>
                </label>
                <input
                  id="inspiration-label"
                  required
                  name="label"
                  placeholder="e.g. Aspire"
                  className="mt-1.5 h-9 w-full rounded-[10px] border border-zinc-900/[0.12] bg-white px-3 text-[13px] text-[#18181B] outline-none transition-colors placeholder:text-[#A1A1AA] focus:border-[#18181B] focus:ring-2 focus:ring-zinc-900/[0.06]"
                />
              </div>

              <div>
                <label
                  htmlFor="inspiration-competitor-name"
                  className="block text-[12px] font-medium text-[#18181B]"
                >
                  Competitor name{" "}
                  <span className="font-normal text-[#71717A]">(optional)</span>
                </label>
                <input
                  id="inspiration-competitor-name"
                  name="competitorName"
                  placeholder="Official brand or page name"
                  className="mt-1.5 h-9 w-full rounded-[10px] border border-zinc-900/[0.12] bg-white px-3 text-[13px] text-[#18181B] outline-none transition-colors placeholder:text-[#A1A1AA] focus:border-[#18181B] focus:ring-2 focus:ring-zinc-900/[0.06]"
                />
              </div>

              <div>
                <label
                  htmlFor="inspiration-page-url"
                  className="block text-[12px] font-medium text-[#18181B]"
                >
                  Meta Ad Library page URL
                </label>
                <input
                  id="inspiration-page-url"
                  name="competitorPageUrl"
                  type="url"
                  placeholder="https://www.facebook.com/ads/library/?...view_all_page_id=..."
                  className="mt-1.5 h-9 w-full rounded-[10px] border border-zinc-900/[0.12] bg-white px-3 text-[13px] text-[#18181B] outline-none transition-colors placeholder:text-[#A1A1AA] focus:border-[#18181B] focus:ring-2 focus:ring-zinc-900/[0.06]"
                />
              </div>

              <div>
                <label
                  htmlFor="inspiration-page-id"
                  className="block text-[12px] font-medium text-[#18181B]"
                >
                  Numeric Meta page ID{" "}
                  <span className="font-normal text-[#71717A]">(optional)</span>
                </label>
                <input
                  id="inspiration-page-id"
                  name="metaPageId"
                  placeholder="e.g. 1049281726354"
                  className="mt-1.5 h-9 w-full rounded-[10px] border border-zinc-900/[0.12] bg-white px-3 font-mono text-[12.5px] text-[#18181B] outline-none transition-colors placeholder:font-sans placeholder:text-[#A1A1AA] focus:border-[#18181B] focus:ring-2 focus:ring-zinc-900/[0.06]"
                />
              </div>

              <div className="rounded-[10px] border border-zinc-900/[0.06] bg-[#FAF9F7] px-3 py-2.5 text-[12px] leading-relaxed text-[#52525B]">
                Open the advertiser’s page in Meta Ads Library and choose{" "}
                <span className="font-medium text-[#18181B]">
                  View all ads from this Page
                </span>
                , rather than pasting a keyword search URL.
              </div>

              <InspirationSubmitButton
                pendingLabel="Adding source…"
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#18181B] px-4 text-[13px] font-medium text-white shadow-[0_1px_2px_rgba(24,24,27,0.12)] hover:bg-[#27272A]"
              >
                <Plus size={15} />
                Track competitor
              </InspirationSubmitButton>
            </InspirationActionForm>
          </div>

          {/* Your Sources List Card */}
          <div className="rounded-2xl border border-zinc-900/[0.09] bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#18181B]">
                Your sources
              </h2>
              <span className="text-[12px] font-medium tabular-nums text-[#71717A]">
                {sources.length}
              </span>
            </div>

            <div className="mt-3.5 space-y-2.5">
              {sources.length ? (
                sources.map((source) => {
                  const count = adsBySource.get(source.id) ?? 0;
                  return (
                    <div
                      key={source.id}
                      className="rounded-xl border border-zinc-900/[0.08] bg-[#FAF9F7]/60 p-3.5 transition-colors hover:border-zinc-900/[0.14]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-semibold text-[#18181B]">
                            {source.label}
                          </p>
                          <p className="mt-0.5 truncate text-[12px] text-[#71717A]">
                            {source.source_type === "META_KEYWORD"
                              ? source.keyword
                              : source.competitor_name || "Competitor"}{" "}
                            · {source.country_code ?? "All markets"}
                          </p>
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                            source.is_active
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-zinc-100 text-[#71717A]"
                          }`}
                        >
                          <span
                            className={`size-1.5 rounded-full ${
                              source.is_active
                                ? "bg-emerald-600"
                                : "bg-[#A1A1AA]"
                            }`}
                          />
                          {source.is_active ? "Active" : "Paused"}
                        </span>
                      </div>

                      <p className="mt-2.5 text-[12px] tabular-nums text-[#52525B]">
                        {count} {count === 1 ? "ad" : "ads"} ·{" "}
                        {when(source.last_refreshed_at)}
                        {source.last_refresh_status
                          ? ` · ${source.last_refresh_status.toLowerCase()}`
                          : ""}
                      </p>

                      {source.first_collection_found_no_ads && (
                        <p className="mt-1.5 text-[12px] text-[#71717A]">
                          No current image or carousel ads yet. We’ll keep
                          checking weekly.
                        </p>
                      )}
                      {source.last_collection_error && (
                        <p className="mt-1.5 rounded-md bg-red-50 px-2 py-1 text-[11.5px] text-red-700">
                          {source.last_collection_error}
                        </p>
                      )}

                      <div className="mt-3 flex items-center gap-2 border-t border-zinc-900/[0.06] pt-2.5">
                        <InspirationActionForm
                          action={refreshCreativeSource.bind(null, source.id)}
                          successMessage="Refresh queued — we'll pull the latest ads shortly."
                        >
                          <InspirationSubmitButton
                            pendingLabel="Queuing…"
                            className="inline-flex h-7 items-center gap-1 rounded-[7px] border border-zinc-900/[0.1] bg-white px-2.5 text-[12px] font-medium text-[#18181B] hover:border-zinc-900/[0.2]"
                          >
                            <ArrowsClockwise size={12} />
                            Refresh
                          </InspirationSubmitButton>
                        </InspirationActionForm>
                        <InspirationActionForm
                          action={setCreativeSourceActive.bind(
                            null,
                            source.id,
                            !source.is_active,
                          )}
                          successMessage={
                            source.is_active
                              ? "Source paused."
                              : "Source resumed."
                          }
                        >
                          <InspirationSubmitButton
                            pendingLabel="Updating…"
                            className="inline-flex h-7 items-center gap-1 rounded-[7px] px-2 text-[12px] font-medium text-[#52525B] hover:bg-zinc-900/[0.05] hover:text-[#18181B]"
                          >
                            {source.is_active ? (
                              <>
                                <Pause size={12} />
                                Pause
                              </>
                            ) : (
                              <>
                                <Play size={12} />
                                Resume
                              </>
                            )}
                          </InspirationSubmitButton>
                        </InspirationActionForm>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="rounded-xl border border-dashed border-zinc-900/[0.12] px-4 py-6 text-center">
                  <p className="text-[13px] font-medium text-[#18181B]">
                    No sources added yet
                  </p>
                  <p className="mt-1 text-[12px] text-[#71717A]">
                    Add your first competitor above to begin monitoring.
                  </p>
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function MetricCell({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  hint: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3 px-5 py-4">
      <div>
        <p className="text-[12px] font-medium text-[#71717A]">{label}</p>
        <p className="mt-1.5 text-[28px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[#18181B]">
          {value}
        </p>
        <p className="mt-1.5 text-[12px] text-[#71717A]">{hint}</p>
      </div>
      <span className="grid size-8 place-items-center rounded-lg border border-zinc-900/[0.07] bg-[#FAF9F7]">
        {icon}
      </span>
    </div>
  );
}

function WorkflowStep({
  step,
  title,
  description,
}: {
  step: string;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-xl border border-zinc-900/[0.06] bg-[#FAF9F7] p-3.5">
      <div className="flex items-center gap-2">
        <span className="grid size-5 place-items-center rounded-md bg-[#18181B] text-[11px] font-semibold tabular-nums text-white">
          {step}
        </span>
        <p className="text-[13px] font-semibold text-[#18181B]">{title}</p>
      </div>
      <p className="mt-1.5 text-[12px] leading-relaxed text-[#52525B]">
        {description}
      </p>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="mx-auto mt-8 max-w-lg rounded-2xl border border-zinc-900/[0.09] bg-white p-10 text-center">
      <span className="mx-auto grid size-11 place-items-center rounded-xl border border-zinc-900/[0.08] bg-[#FAF9F7] text-[#EA5837]">
        <CheckCircle size={22} />
      </span>
      <h1 className="mt-4 text-[20px] font-semibold tracking-[-0.02em] text-[#18181B]">
        Set up a brand first
      </h1>
      <p className="mt-2 text-[13.5px] leading-relaxed text-[#52525B]">
        Instagram inspiration needs a confirmed brand so it can match market
        patterns safely to your business.
      </p>
      <Link
        href="/app/onboarding"
        className="mt-5 inline-flex h-9 items-center justify-center rounded-[10px] bg-[#18181B] px-4 text-[13px] font-medium text-white hover:bg-[#27272A]"
      >
        Set up your brand
      </Link>
    </div>
  );
}
