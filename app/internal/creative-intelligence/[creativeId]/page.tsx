import Link from "next/link";
import { notFound } from "next/navigation";

import { requeueCreativeAnalysis } from "@/app/actions/internal-creative-intelligence";
import { requireInternalAdmin } from "@/lib/brandforge/page-context";

function prettyPayload(payload: unknown) {
  try {
    return JSON.stringify(payload, null, 2);
  } catch {
    return "Raw payload could not be displayed.";
  }
}

export default async function CreativeSourceRecordPage({
  params,
}: {
  params: Promise<{ creativeId: string }>;
}) {
  const { creativeId } = await params;
  const { database } = await requireInternalAdmin();
  const { data: creative } = await database
    .from("discovered_creatives")
    .select(
      "id,advertiser_name,advertiser_page_name,source_url,destination_url,media_type,media_urls,headline,body_text,cta,raw_payload,fetch_status,analysis_status,analysis_error,first_seen_at,last_seen_at,creative_sources(label,competitor_name),creative_eligibilities(eligible,reasons,media_quality_score,copy_availability_score,pattern_usefulness_score,relevance_score,evaluated_at)",
    )
    .eq("id", creativeId)
    .maybeSingle();
  if (!creative) notFound();
  const source = Array.isArray(creative.creative_sources)
    ? creative.creative_sources[0]
    : creative.creative_sources;
  const eligibility = Array.isArray(creative.creative_eligibilities)
    ? creative.creative_eligibilities[0]
    : creative.creative_eligibilities;

  return (
    <div>
      <Link
        href="/internal/creative-intelligence"
        className="text-sm font-semibold text-[#ffb39f]"
      >
        ← Collection review
      </Link>
      <p className="mt-7 text-sm font-bold uppercase tracking-wider text-[#ff7c5b]">
        Raw provider record
      </p>
      <h1 className="mt-3 text-3xl font-semibold">
        {creative.advertiser_name ?? "Unknown advertiser"}
      </h1>
      <p className="mt-2 text-sm text-white/60">
        {source?.label ?? "Unknown source"} · {creative.media_type} ·{" "}
        {creative.fetch_status}
        {" · "}
        {creative.analysis_status}
      </p>
      <form
        action={requeueCreativeAnalysis.bind(null, creative.id)}
        className="mt-4"
      >
        <button className="rounded-full border border-white/20 px-4 py-2 text-sm font-semibold text-[#ffb39f]">
          Re-queue eligibility and analysis
        </button>
      </form>
      {creative.analysis_error && (
        <p className="mt-4 rounded-xl bg-[#5a2626] p-3 text-sm text-[#ffd5cd]">
          {creative.analysis_error}
        </p>
      )}
      <dl className="mt-8 grid gap-4 rounded-2xl bg-white/5 p-5 text-sm md:grid-cols-2">
        <div>
          <dt className="text-white/45">Source URL</dt>
          <dd className="mt-1 break-all text-white/80">
            {creative.source_url}
          </dd>
        </div>
        <div>
          <dt className="text-white/45">Destination URL</dt>
          <dd className="mt-1 break-all text-white/80">
            {creative.destination_url ?? "None"}
          </dd>
        </div>
        <div>
          <dt className="text-white/45">First seen</dt>
          <dd className="mt-1 text-white/80">
            {new Date(creative.first_seen_at).toLocaleString("en-GB")}
          </dd>
        </div>
        <div>
          <dt className="text-white/45">Last seen</dt>
          <dd className="mt-1 text-white/80">
            {new Date(creative.last_seen_at).toLocaleString("en-GB")}
          </dd>
        </div>
      </dl>
      <section className="mt-8">
        <h2 className="text-xl font-semibold">Eligibility gate</h2>
        {eligibility ? (
          <div className="mt-4 rounded-2xl bg-white/5 p-5 text-sm">
            <div className="flex items-center justify-between gap-4">
              <span className="font-semibold">
                {eligibility.eligible
                  ? "Eligible for analysis"
                  : "Not analysed"}
              </span>
              <span className="text-white/55">
                {new Date(eligibility.evaluated_at).toLocaleString("en-GB")}
              </span>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              {[
                ["Media", eligibility.media_quality_score],
                ["Copy", eligibility.copy_availability_score],
                ["Pattern", eligibility.pattern_usefulness_score],
                ["Relevance", eligibility.relevance_score],
              ].map(([label, score]) => (
                <div key={String(label)}>
                  <p className="text-xs text-white/45">{label}</p>
                  <p className="mt-1 font-semibold">
                    {Math.round(Number(score) * 100)}%
                  </p>
                </div>
              ))}
            </div>
            <ul className="mt-4 list-disc space-y-1 pl-5 text-white/70">
              {(eligibility.reasons ?? []).map((reason: string) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-3 text-sm text-white/60">
            Eligibility has not run yet.
          </p>
        )}
      </section>
      <section className="mt-8">
        <h2 className="text-xl font-semibold">Normalised creative</h2>
        <dl className="mt-4 grid gap-4 rounded-2xl bg-white/5 p-5 text-sm">
          <div>
            <dt className="text-white/45">Headline</dt>
            <dd className="mt-1 whitespace-pre-wrap text-white/80">
              {creative.headline ?? "None"}
            </dd>
          </div>
          <div>
            <dt className="text-white/45">Body</dt>
            <dd className="mt-1 whitespace-pre-wrap text-white/80">
              {creative.body_text ?? "None"}
            </dd>
          </div>
          <div>
            <dt className="text-white/45">Media</dt>
            <dd className="mt-1 break-all text-white/80">
              {(creative.media_urls ?? []).join("\n") || "None"}
            </dd>
          </div>
        </dl>
      </section>
      <section className="mt-8">
        <h2 className="text-xl font-semibold">Raw provider payload</h2>
        <p className="mt-2 text-sm text-white/60">
          Internal troubleshooting only. Do not carry source wording, images or
          identity into generation.
        </p>
        <pre className="mt-4 max-h-[38rem] overflow-auto rounded-2xl bg-black/30 p-5 text-xs leading-5 text-white/75">
          {prettyPayload(creative.raw_payload)}
        </pre>
      </section>
    </div>
  );
}
