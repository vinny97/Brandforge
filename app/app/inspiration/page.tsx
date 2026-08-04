import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Lightbulb,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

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
import { InspirationActionForm } from "@/components/inspiration/inspiration-action-form";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { isCreativeIntelligenceEnabled } from "@/lib/config/features";
import { parseCreativePatternPreferences } from "@/lib/creative-intelligence/preferences";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui/card";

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

  const creativeIds = recentCreatives.map((item) => item.id);
  const { data: analyses } = creativeIds.length
    ? await database
        .from("creative_analyses")
        .select(
          "discovered_creative_id,format,objective,hook_type,primary_angle",
        )
        .in("discovered_creative_id", creativeIds)
    : { data: [] as Array<{
        discovered_creative_id: string;
        format: string | null;
        objective: string | null;
        hook_type: string | null;
        primary_angle: string | null;
      }> };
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
  return (
    <div className="mx-auto max-w-6xl pb-14">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#9161b0]">
            Creative intelligence
          </p>
          <h1 className="mt-2 text-4xl font-semibold tracking-[-.055em]">
            Instagram inspiration
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6c6962]">
            Learn the structure behind public ads in your market, then create
            something unmistakably yours.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <InspirationActionForm
            action={refreshBrandPatternMatches.bind(null, brand.id)}
            successMessage="Pattern matches refreshed."
          >
            <button className="inline-flex h-10 items-center gap-2 rounded-full border border-[#dedbe4] bg-white px-4 text-sm font-semibold">
              <RefreshCw size={15} /> Refresh matches
            </button>
          </InspirationActionForm>
          <InspirationActionForm
            action={setCreativePatternAutopilot.bind(
              null,
              brand.id,
              !(settings?.creative_pattern_autopilot_enabled ?? false),
            )}
            successMessage={
              settings?.creative_pattern_autopilot_enabled
                ? "Pattern Autopilot turned off."
                : "Pattern Autopilot enabled."
            }
          >
            <button className="inline-flex h-10 items-center gap-2 rounded-full bg-[#201f29] px-4 text-sm font-semibold text-white">
              <Sparkles size={15} />{" "}
              {settings?.creative_pattern_autopilot_enabled
                ? "Pattern Autopilot on"
                : "Use in Autopilot"}
            </button>
          </InspirationActionForm>
        </div>
      </div>
      {!isCreativeIntelligenceEnabled() && (
        <div className="mt-6 rounded-2xl border border-[#f1d7a8] bg-[#fffaf0] px-4 py-3 text-sm text-[#725622]">
          The workspace is ready for inspiration sources. Enable Creative
          Intelligence and add the approved Apify connection to start collecting
          live ads.
        </div>
      )}
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <Metric
          label="Active sources"
          value={sources.filter((source) => source.is_active).length}
        />
        <Metric label="Creatives discovered" value={creativeCount} />
        <Metric
          label="Patterns waiting for review"
          value={proposedCount}
        />
      </div>
      <div className="mt-8 grid gap-7 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section>
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold">
                Winning patterns for {brand.name}
              </h2>
              <p className="mt-1 text-sm text-[#6c6962]">
                Ranked for your business, assets and recent content history.
              </p>
            </div>
            <Link
              href="/app/autopilot"
              className="text-sm font-semibold text-[#75479a]"
            >
              Open Autopilot <ArrowRight className="inline" size={15} />
            </Link>
          </div>
          <div className="mt-4 grid gap-3">
            {patternRows.length ? (
              patternRows.map((pattern) => (
                <Card key={pattern.id} className="p-5">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold">{pattern.name}</h3>
                        <span className="rounded-full bg-[#f0ecf5] px-2 py-1 text-[11px] font-bold text-[#75479a]">
                          {pattern.format === "CAROUSEL"
                            ? "Carousel"
                            : "Static"}
                        </span>
                        {pattern.family && (
                          <span className="rounded-full bg-[#efeaf6] px-2 py-1 text-[11px] font-bold capitalize text-[#5f4a78]">
                            {String(pattern.family).replaceAll("_", " ").toLowerCase()}
                          </span>
                        )}
                        <span className="rounded-full bg-[#edf7f0] px-2 py-1 text-[11px] font-bold text-[#2f7046]">
                          {pattern.matchScore}% fit
                        </span>
                        {pattern.preferred && (
                          <span className="rounded-full bg-[#fff0eb] px-2 py-1 text-[11px] font-bold text-[#c24a2a]">
                            Saved for Autopilot
                          </span>
                        )}
                      </div>
                      <p className="mt-2 max-w-xl text-sm leading-6 text-[#6c6962]">
                        {pattern.description}
                      </p>
                      <p className="mt-3 text-sm">
                        <span className="font-semibold">Hook structure:</span>{" "}
                        {pattern.hook_formula}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {pattern.reasons.slice(0, 3).map((reason: string) => (
                          <span key={reason} className="text-xs text-[#777382]">
                            ✓ {reason}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col gap-2">
                      <form
                        action={startPatternGeneration.bind(
                          null,
                          pattern.id,
                          "SINGLE",
                        )}
                      >
                        <button className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[#ff5c35] px-4 text-sm font-semibold text-white">
                          <Sparkles size={15} /> Generate
                        </button>
                      </form>
                      <form
                        action={startPatternGeneration.bind(
                          null,
                          pattern.id,
                          "THREE_VARIATIONS",
                        )}
                      >
                        <button className="inline-flex h-10 w-full items-center justify-center rounded-full border border-[#dedbe4] px-4 text-sm font-semibold text-[#3b3640]">
                          3 variations
                        </button>
                      </form>
                      <form
                        action={setCreativePatternPreferred.bind(
                          null,
                          pattern.id,
                          !pattern.preferred,
                        )}
                      >
                        <button className="inline-flex h-10 w-full items-center justify-center rounded-full border border-[#dedbe4] px-4 text-sm font-semibold text-[#3b3640]">
                          {pattern.preferred
                            ? "Remove from Autopilot"
                            : "Save for Autopilot"}
                        </button>
                      </form>
                      <form
                        action={setCreativePatternBlocked.bind(
                          null,
                          pattern.id,
                          true,
                        )}
                      >
                        <button className="inline-flex h-10 w-full items-center justify-center rounded-full border border-[#dedbe4] px-4 text-sm font-semibold text-[#625f58]">
                          Block pattern
                        </button>
                      </form>
                    </div>
                  </div>
                </Card>
              ))
            ) : (
              <Card className="p-8 text-center">
                <Lightbulb className="mx-auto text-[#9161b0]" />
                <h3 className="mt-3 font-semibold">
                  Patterns will appear here
                </h3>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#6c6962]">
                  Add a source, refresh it, then have an admin approve the safe,
                  abstracted patterns.
                </p>
              </Card>
            )}
          </div>
          <div className="mt-7 rounded-2xl border border-[#d8eada] bg-[#f4fbf5] p-5">
            <div className="flex gap-3">
              <ShieldCheck className="shrink-0 text-[#2f7046]" />
              <div>
                <h3 className="font-semibold">Originality is built in</h3>
                <p className="mt-1 text-sm leading-6 text-[#496451]">
                  Patterns carry only structure. BrandForge excludes competitor
                  copy, assets, identity and distinctive visual recreations
                  before a post enters approval.
                </p>
              </div>
            </div>
          </div>

          <section className="mt-8">
            <h2 className="text-xl font-semibold">Market structures found</h2>
            <p className="mt-1 text-sm text-[#6c6962]">
              Abstract creative insights from public ads — never competitor
              media or wording used in your posts.
            </p>
            <div className="mt-4 grid gap-2">
              {recentCreatives.length ? (
                recentCreatives.map((creative) => {
                  const analysis = analysisByCreative.get(creative.id);
                  return (
                    <Card key={creative.id} className="p-4">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[.08em] text-[#8a8490]">
                        <span>{creative.media_type}</span>
                        <span>·</span>
                        <span>{creative.analysis_status}</span>
                        {analysis?.format && (
                          <>
                            <span>·</span>
                            <span>{analysis.format}</span>
                          </>
                        )}
                      </div>
                      <p className="mt-2 text-sm font-semibold text-[#3b3640]">
                        {analysis?.primary_angle ||
                          analysis?.hook_type ||
                          "Structure captured"}
                      </p>
                      <p className="mt-1 text-xs text-[#777382]">
                        {analysis?.objective
                          ? `Objective: ${String(analysis.objective).replaceAll("_", " ").toLowerCase()}`
                          : "Waiting for analysis"}
                      </p>
                    </Card>
                  );
                })
              ) : (
                <Card className="p-5 text-sm text-[#6c6962]">
                  Structures appear after sources refresh and eligible ads are
                  analysed.
                </Card>
              )}
            </div>
          </section>
        </section>
        <aside className="space-y-5">
          <Card className="p-5">
            <h2 className="text-lg font-semibold">Add inspiration</h2>
            <p className="mt-1 text-sm leading-6 text-[#6c6962]">
              Track a competitor with their Meta Ads Library page URL so we
              collect only that advertiser. We refresh verified sources weekly.
            </p>
            <InspirationActionForm
              action={addCreativeSource}
              successMessage="Inspiration source added — exact-page collection queued."
              className="mt-4 grid gap-3"
            >
              <input type="hidden" name="brandId" value={brand.id} />
              <input type="hidden" name="sourceType" value="META_COMPETITOR" />
              <input
                required
                name="label"
                placeholder="e.g. Aspire"
                className="h-10 rounded-xl border border-[#dedbe4] px-3 text-sm"
              />
              <input
                name="competitorName"
                placeholder="Competitor name"
                className="h-10 rounded-xl border border-[#dedbe4] px-3 text-sm"
              />
              <input
                name="competitorPageUrl"
                type="url"
                placeholder="Meta Ad Library page URL (preferred)"
                className="h-10 rounded-xl border border-[#dedbe4] px-3 text-sm"
              />
              <input
                name="metaPageId"
                placeholder="Numeric Meta page ID (if you have it)"
                className="h-10 rounded-xl border border-[#dedbe4] px-3 text-sm"
              />
              <p className="text-xs leading-5 text-[#777382]">
                Use the page view in Ads Library (
                <span className="font-semibold">view all ads from this Page</span>
                ), not a keyword search for their name.
              </p>
              <button className="mt-1 inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#201f29] px-4 text-sm font-semibold text-white">
                <Sparkles size={15} /> Track competitor
              </button>
            </InspirationActionForm>
          </Card>
          <Card className="p-5">
            <h2 className="text-lg font-semibold">Your sources</h2>
            <div className="mt-3 grid gap-3">
              {sources.length ? (
                sources.map((source) => {
                  const count = adsBySource.get(source.id) ?? 0;
                  return (
                    <div
                      key={source.id}
                      className="rounded-xl border border-[#ebe8ee] p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold">
                            {source.label}
                          </p>
                          <p className="mt-1 text-xs text-[#777382]">
                            {source.source_type === "META_KEYWORD"
                              ? source.keyword
                              : source.competitor_name || "Competitor"}{" "}
                            · {source.country_code ?? "All markets"}
                          </p>
                        </div>
                        <span
                          className={`size-2 rounded-full ${source.is_active ? "bg-[#36a661]" : "bg-[#aaa5b0]"}`}
                        />
                      </div>
                      <p className="mt-2 text-xs text-[#777382]">
                        {count} ads · {when(source.last_refreshed_at)}
                        {source.last_refresh_status
                          ? ` · ${source.last_refresh_status.toLowerCase()}`
                          : ""}
                      </p>
                      {source.first_collection_found_no_ads && (
                        <p className="mt-1 text-xs text-[#777382]">
                          No current image or carousel ads yet. We’ll keep
                          checking.
                        </p>
                      )}
                      {source.last_collection_error && (
                        <p className="mt-1 text-xs text-[#b24d3e]">
                          Last refresh needs attention:{" "}
                          {source.last_collection_error}
                        </p>
                      )}
                      <div className="mt-3 flex gap-2">
                        <InspirationActionForm
                          action={refreshCreativeSource.bind(null, source.id)}
                          successMessage="Refresh queued — we'll pull the latest ads shortly."
                        >
                          <button className="text-xs font-semibold text-[#75479a]">
                            Refresh
                          </button>
                        </InspirationActionForm>
                        <InspirationActionForm
                          action={setCreativeSourceActive.bind(
                            null,
                            source.id,
                            !source.is_active,
                          )}
                          successMessage={
                            source.is_active ? "Source paused." : "Source resumed."
                          }
                        >
                          <button className="text-xs font-semibold text-[#625f58]">
                            {source.is_active ? "Pause" : "Resume"}
                          </button>
                        </InspirationActionForm>
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="py-3 text-sm text-[#777382]">No sources yet.</p>
              )}
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <Card className="p-5">
      <p className="text-xs font-bold uppercase tracking-[.12em] text-[#8a8490]">
        {label}
      </p>
      <p className="mt-2 text-3xl font-semibold tracking-[-.05em]">{value}</p>
    </Card>
  );
}
function EmptyState() {
  return (
    <Card className="mx-auto max-w-xl p-10 text-center">
      <CheckCircle2 className="mx-auto text-[#75479a]" />
      <h1 className="mt-4 text-2xl font-semibold">Set up a brand first</h1>
      <p className="mt-2 text-sm text-[#6c6962]">
        Instagram inspiration needs a confirmed brand so it can match patterns
        safely.
      </p>
      <Link
        href="/app/onboarding"
        className="mt-5 inline-flex rounded-full bg-[#201f29] px-5 py-2.5 text-sm font-semibold text-white"
      >
        Set up your brand
      </Link>
    </Card>
  );
}
