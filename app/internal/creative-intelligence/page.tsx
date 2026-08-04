import Link from "next/link";

import {
  archiveCreativePattern,
  mergeCreativePatterns,
  queueInternalBrandRefresh,
  queueInternalCreativeSourceRefresh,
  queueInternalWorkspaceRefresh,
  reviewCreativePattern,
  smokeTestCreativeIntelligenceCollection,
  updateCreativePattern,
} from "@/app/actions/internal-creative-intelligence";
import { requireInternalAdmin } from "@/lib/brandforge/page-context";

const PATTERN_FAMILIES = [
  "NUMBERED_EDUCATIONAL",
  "PROBLEM_SOLUTION",
  "COMPARISON",
  "FEATURE_BREAKDOWN",
  "TESTIMONIAL_PROOF",
  "OFFER_ANNOUNCEMENT",
] as const;

function statusClass(status?: string | null) {
  if (status === "FAILED") return "bg-[#5a2626] text-[#ffd5cd]";
  if (status === "COMPLETE" || status === "SUCCEEDED" || status === "APPROVED")
    return "bg-[#274732] text-[#d4f2db]";
  return "bg-white/10 text-white/75";
}

function familyLabel(family?: string | null) {
  return (family ?? "UNKNOWN").replaceAll("_", " ").toLowerCase();
}

export default async function InternalCreativeIntelligencePage({
  searchParams,
}: {
  searchParams: Promise<{ smoke?: string }>;
}) {
  const { database } = await requireInternalAdmin();
  const params = await searchParams;
  const smoke =
    params.smoke === "1"
      ? await smokeTestCreativeIntelligenceCollection()
      : null;
  const [
    { data: patterns },
    { data: sources },
    { data: runs },
    { data: creatives },
    { data: usages },
  ] = await Promise.all([
    database
      .from("creative_patterns")
      .select(
        "id,name,description,format,family,objective,hook_formula,narrative_structure,visual_structure,business_types,required_assets,quality_score,originality_guidelines,forbidden_reuse_rules,status,created_at",
      )
      .in("status", ["PROPOSED", "APPROVED"])
      .order("created_at", { ascending: false })
      .limit(80),
    database
      .from("creative_sources")
      .select(
        "id,workspace_id,brand_id,label,competitor_name,meta_page_id,competitor_page_url,collection_status,last_collection_started_at,last_collection_finished_at,last_collection_error,first_collection_found_no_ads,brands(name)",
      )
      .order("updated_at", { ascending: false })
      .limit(40),
    database
      .from("creative_collection_runs")
      .select(
        "id,source_id,status,ads_found,ads_created,provider_cost_usd,provider_run_id,error_message,started_at,finished_at,creative_sources(label)",
      )
      .order("created_at", { ascending: false })
      .limit(20),
    database
      .from("discovered_creatives")
      .select(
        "id,advertiser_name,source_url,body_text,headline,media_type,fetch_status,analysis_status,created_at",
      )
      .order("created_at", { ascending: false })
      .limit(30),
    database
      .from("creative_pattern_usages")
      .select("creative_pattern_id,outcome,created_at,creative_patterns(name,family,status)")
      .order("created_at", { ascending: false })
      .limit(40),
  ]);

  const usageSummary = new Map<
    string,
    { name: string; family: string; total: number; approved: number; rejected: number }
  >();
  for (const usage of usages ?? []) {
    const pattern = Array.isArray(usage.creative_patterns)
      ? usage.creative_patterns[0]
      : usage.creative_patterns;
    const key = usage.creative_pattern_id;
    const current = usageSummary.get(key) ?? {
      name: pattern?.name ?? "Unknown pattern",
      family: pattern?.family ?? "UNKNOWN",
      total: 0,
      approved: 0,
      rejected: 0,
    };
    current.total += 1;
    const outcome = (usage.outcome ?? "").toUpperCase();
    if (["APPROVED", "SCHEDULED", "PUBLISHED"].includes(outcome))
      current.approved += 1;
    if (outcome === "REJECTED") current.rejected += 1;
    usageSummary.set(key, current);
  }
  const performanceRows = [...usageSummary.values()]
    .sort((a, b) => b.total - a.total)
    .slice(0, 12);

  const mergeTargets = (patterns ?? []).filter(
    (pattern) => pattern.status === "APPROVED" || pattern.status === "PROPOSED",
  );

  return (
    <div>
      <p className="text-sm font-bold uppercase tracking-wider text-[#ff7c5b]">
        Creative Intelligence
      </p>
      <h1 className="mt-3 text-4xl font-semibold">
        Collection and pattern review
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-white/60">
        Source ads are scoped to their collecting workspace. Approve only
        abstractions: never source copy, identity, assets, claims or a
        near-replica composition.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Link
          href="/internal/creative-intelligence?smoke=1"
          className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-white"
        >
          Run Apify smoke test
        </Link>
        <span className="text-xs text-white/45">
          Checks feature flag, APIFY_TOKEN, actor id and actor API reachability.
        </span>
      </div>
      {smoke && (
        <div
          className={`mt-4 rounded-2xl p-5 text-sm ${
            smoke.ok
              ? "bg-[#193224] text-[#d4f2db]"
              : "bg-[#5a2626] text-[#ffd5cd]"
          }`}
        >
          <p className="font-semibold">
            {smoke.ok
              ? "Creative Intelligence collection config looks ready."
              : "Creative Intelligence collection is not fully ready."}
          </p>
          <ul className="mt-3 grid gap-2">
            {smoke.checks.map((check) => (
              <li key={check.name}>
                <strong>{check.ok ? "✓" : "✗"} {check.name}:</strong>{" "}
                {check.detail}
              </li>
            ))}
          </ul>
        </div>
      )}

      <h2 className="mt-10 text-2xl font-semibold">Competitor sources</h2>
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        {sources?.length ? (
          sources.map((source) => {
            const brand = Array.isArray(source.brands)
              ? source.brands[0]
              : source.brands;
            return (
              <article key={source.id} className="rounded-2xl bg-white/5 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">{source.label}</h3>
                    <p className="mt-1 text-xs text-white/50">
                      {source.competitor_name ?? "Meta source"}
                      {brand?.name ? ` · ${brand.name}` : ""}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-1 text-[11px] font-bold ${statusClass(source.collection_status)}`}
                  >
                    {source.collection_status}
                  </span>
                </div>
                <dl className="mt-4 grid gap-2 text-xs text-white/60 sm:grid-cols-2">
                  <div>
                    <dt className="text-white/40">Meta page ID</dt>
                    <dd className="mt-1 text-white/80">
                      {source.meta_page_id ?? "Not resolved"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-white/40">Last completed</dt>
                    <dd className="mt-1 text-white/80">
                      {source.last_collection_finished_at
                        ? new Date(
                            source.last_collection_finished_at,
                          ).toLocaleString("en-GB")
                        : "Never"}
                    </dd>
                  </div>
                </dl>
                {source.last_collection_error && (
                  <p className="mt-3 text-xs leading-5 text-[#ffd5cd]">
                    {source.last_collection_error}
                  </p>
                )}
                {source.first_collection_found_no_ads && (
                  <p className="mt-3 text-xs text-white/55">
                    No eligible ads were found on the first check.
                  </p>
                )}
                <div className="mt-4 flex gap-4">
                  <form
                    action={queueInternalCreativeSourceRefresh.bind(
                      null,
                      source.id,
                    )}
                  >
                    <button className="text-xs font-semibold text-[#ffb39f]">
                      Queue source
                    </button>
                  </form>
                  <form
                    action={queueInternalBrandRefresh.bind(
                      null,
                      source.brand_id,
                    )}
                  >
                    <button className="text-xs font-semibold text-white/65">
                      Queue brand
                    </button>
                  </form>
                  <form
                    action={queueInternalWorkspaceRefresh.bind(
                      null,
                      source.workspace_id,
                    )}
                  >
                    <button className="text-xs font-semibold text-white/45">
                      Queue workspace
                    </button>
                  </form>
                </div>
              </article>
            );
          })
        ) : (
          <p className="rounded-2xl bg-white/5 p-6 text-sm text-white/60">
            No competitor sources have been added.
          </p>
        )}
      </div>

      <h2 className="mt-10 text-2xl font-semibold">Recent collection runs</h2>
      <p className="mt-2 text-sm text-white/55">
        Provider: Apify Meta Ad Library actor (async run + dataset fetch).
      </p>
      <div className="mt-4 overflow-hidden rounded-2xl bg-white/5">
        {runs?.length ? (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/10 text-xs uppercase tracking-wide text-white/45">
              <tr>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Found</th>
                <th className="px-4 py-3">New</th>
                <th className="px-4 py-3">Cost</th>
                <th className="px-4 py-3">Finished</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => {
                const source = Array.isArray(run.creative_sources)
                  ? run.creative_sources[0]
                  : run.creative_sources;
                return (
                  <tr
                    key={run.id}
                    className="border-b border-white/5 last:border-0"
                  >
                    <td className="px-4 py-3">
                      {source?.label ?? "Deleted source"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-1 text-[11px] font-bold ${statusClass(run.status)}`}
                      >
                        {run.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">{run.ads_found}</td>
                    <td className="px-4 py-3">{run.ads_created}</td>
                    <td className="px-4 py-3 text-white/70">
                      {run.provider_cost_usd != null
                        ? `$${Number(run.provider_cost_usd).toFixed(4)}`
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-white/60">
                      {run.finished_at
                        ? new Date(run.finished_at).toLocaleString("en-GB")
                        : "Running"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="p-6 text-sm text-white/60">No collection runs yet.</p>
        )}
      </div>

      <h2 className="mt-12 text-2xl font-semibold">Pattern performance</h2>
      <p className="mt-2 text-sm text-white/55">
        Approval outcomes attributed to creative patterns. Performance feedback
        also rematches brands when customers report Instagram results.
      </p>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {performanceRows.length ? (
          performanceRows.map((row) => (
            <article
              key={`${row.name}-${row.family}`}
              className="rounded-2xl bg-white/5 p-4 text-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold">{row.name}</h3>
                  <p className="mt-1 text-xs capitalize text-white/50">
                    {familyLabel(row.family)}
                  </p>
                </div>
                <span className="rounded-full bg-white/10 px-2 py-1 text-[11px] font-bold">
                  {row.total} uses
                </span>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs text-white/65">
                <div>
                  <dt className="text-white/40">Approved / scheduled</dt>
                  <dd className="mt-1 text-white/85">{row.approved}</dd>
                </div>
                <div>
                  <dt className="text-white/40">Rejected</dt>
                  <dd className="mt-1 text-white/85">{row.rejected}</dd>
                </div>
              </dl>
            </article>
          ))
        ) : (
          <p className="rounded-2xl bg-white/5 p-6 text-sm text-white/60 md:col-span-2">
            No pattern usage yet. Generate from Inspiration or Autopilot to
            start learning.
          </p>
        )}
      </div>

      <h2 className="mt-12 text-2xl font-semibold">Pattern review</h2>
      <div className="mt-4 grid gap-4">
        {patterns?.length ? (
          patterns.map((pattern) => (
            <article key={pattern.id} className="rounded-2xl bg-white/5 p-5">
              <div className="flex flex-col justify-between gap-4 lg:flex-row">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-semibold">{pattern.name}</h3>
                    <span
                      className={`rounded-full px-2 py-1 text-[11px] font-bold ${statusClass(pattern.status)}`}
                    >
                      {pattern.status}
                    </span>
                    <span className="rounded-full bg-white/10 px-2 py-1 text-[11px] font-bold capitalize">
                      {familyLabel(pattern.family)}
                    </span>
                    <span className="rounded-full bg-[#274732] px-2 py-1 text-[11px] font-bold">
                      {Math.round(Number(pattern.quality_score) * 100)} quality
                    </span>
                    <span className="rounded-full bg-white/10 px-2 py-1 text-[11px] font-bold">
                      {pattern.format}
                    </span>
                  </div>
                  <p className="mt-3 max-w-3xl text-sm leading-6 text-white/70">
                    {pattern.description}
                  </p>
                  <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-white/45">Hook formula</dt>
                      <dd className="mt-1">{pattern.hook_formula}</dd>
                    </div>
                    <div>
                      <dt className="text-white/45">Structure</dt>
                      <dd className="mt-1">
                        {(pattern.narrative_structure ?? []).join(" → ")}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-4 rounded-xl border border-[#c4e5cd]/20 bg-[#193224] p-3 text-xs leading-5 text-[#d4f2db]">
                    <strong>Originality guardrails:</strong>{" "}
                    {(pattern.originality_guidelines ?? []).join(" ")}
                  </div>

                  <form
                    action={updateCreativePattern}
                    className="mt-4 grid gap-2 rounded-xl bg-black/20 p-3 sm:grid-cols-[1fr_1fr_auto]"
                  >
                    <input type="hidden" name="patternId" value={pattern.id} />
                    <label className="text-xs text-white/50">
                      Family
                      <select
                        name="family"
                        defaultValue={pattern.family ?? "PROBLEM_SOLUTION"}
                        className="mt-1 h-9 w-full rounded-lg border border-white/10 bg-black/30 px-2 text-sm text-white"
                      >
                        {PATTERN_FAMILIES.map((family) => (
                          <option key={family} value={family}>
                            {familyLabel(family)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs text-white/50">
                      Required assets (comma separated)
                      <input
                        name="requiredAssets"
                        defaultValue={(pattern.required_assets ?? []).join(
                          ", ",
                        )}
                        className="mt-1 h-9 w-full rounded-lg border border-white/10 bg-black/30 px-2 text-sm text-white"
                      />
                    </label>
                    <button className="mt-5 h-9 rounded-full border border-white/20 px-4 text-xs font-semibold">
                      Save edits
                    </button>
                  </form>

                  {mergeTargets.length > 1 && (
                    <form
                      action={mergeCreativePatterns}
                      className="mt-3 flex flex-wrap items-end gap-2 rounded-xl bg-black/20 p-3"
                    >
                      <input
                        type="hidden"
                        name="sourcePatternId"
                        value={pattern.id}
                      />
                      <label className="min-w-[220px] flex-1 text-xs text-white/50">
                        Merge into another pattern
                        <select
                          name="targetPatternId"
                          required
                          className="mt-1 h-9 w-full rounded-lg border border-white/10 bg-black/30 px-2 text-sm text-white"
                          defaultValue=""
                        >
                          <option value="" disabled>
                            Choose target…
                          </option>
                          {mergeTargets
                            .filter((target) => target.id !== pattern.id)
                            .map((target) => (
                              <option key={target.id} value={target.id}>
                                {target.name} ({target.status})
                              </option>
                            ))}
                        </select>
                      </label>
                      <button className="h-9 rounded-full border border-white/20 px-4 text-xs font-semibold text-white/80">
                        Merge & archive this
                      </button>
                    </form>
                  )}
                </div>

                <div className="flex shrink-0 flex-col gap-2">
                  {pattern.status === "PROPOSED" && (
                    <>
                      <form
                        action={reviewCreativePattern.bind(
                          null,
                          pattern.id,
                          "REJECTED",
                        )}
                      >
                        <button className="h-10 w-full rounded-full border border-white/20 px-4 text-sm font-semibold">
                          Reject
                        </button>
                      </form>
                      <form
                        action={reviewCreativePattern.bind(
                          null,
                          pattern.id,
                          "APPROVED",
                        )}
                      >
                        <button className="h-10 w-full rounded-full bg-[#ff6d4a] px-4 text-sm font-semibold text-white">
                          Approve pattern
                        </button>
                      </form>
                    </>
                  )}
                  <form action={archiveCreativePattern.bind(null, pattern.id)}>
                    <button className="h-10 w-full rounded-full border border-white/10 px-4 text-sm font-semibold text-white/55">
                      Archive
                    </button>
                  </form>
                </div>
              </div>
            </article>
          ))
        ) : (
          <p className="rounded-2xl bg-white/5 p-8 text-white/60">
            No proposed patterns yet.
          </p>
        )}
      </div>

      <h2 className="mt-12 text-2xl font-semibold">Recent source records</h2>
      <p className="mt-2 text-sm text-white/60">
        Visible here only for extraction-quality review; customer screens never
        use these records as generation assets.
      </p>
      <div className="mt-4 grid gap-2">
        {creatives?.map((creative) => (
          <Link
            key={creative.id}
            href={`/internal/creative-intelligence/${creative.id}`}
            className="rounded-xl bg-white/5 p-4 text-sm transition hover:bg-white/10"
          >
            <div className="flex justify-between gap-4">
              <strong>
                {creative.advertiser_name ?? "Unknown advertiser"}
              </strong>
              <span className="text-white/50">
                {creative.fetch_status} · {creative.analysis_status}
              </span>
            </div>
            <p className="mt-2 line-clamp-2 text-white/60">
              {creative.headline ?? creative.body_text ?? "No copy captured"}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
