import { reviewCreativePattern } from "@/app/actions/internal-creative-intelligence";
import { requireInternalAdmin } from "@/lib/brandforge/page-context";

export default async function InternalCreativeIntelligencePage() {
  const { database } = await requireInternalAdmin();
  const [{ data: patterns }, { data: creatives }] = await Promise.all([
    database.from("creative_patterns").select("id,name,description,format,objective,hook_formula,narrative_structure,visual_structure,business_types,required_assets,quality_score,originality_guidelines,forbidden_reuse_rules,status,created_at").in("status", ["PROPOSED", "APPROVED"]).order("created_at", { ascending: false }).limit(80),
    database.from("discovered_creatives").select("id,advertiser_name,source_url,body_text,headline,media_type,fetch_status,created_at").order("created_at", { ascending: false }).limit(30),
  ]);
  return <div>
    <p className="text-sm font-bold uppercase tracking-wider text-[#ff7c5b]">Creative Intelligence</p>
    <h1 className="mt-3 text-4xl font-semibold">Pattern review</h1>
    <p className="mt-2 max-w-2xl text-sm leading-6 text-white/60">Approve abstractions only. Never approve a pattern that includes source copy, identity, assets, a specific claim, or a near-replica composition.</p>
    <div className="mt-8 grid gap-4">
      {patterns?.length ? patterns.map((pattern) => <article key={pattern.id} className="rounded-2xl bg-white/5 p-5"><div className="flex flex-col justify-between gap-4 sm:flex-row"><div><div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-semibold">{pattern.name}</h2><span className="rounded-full bg-white/10 px-2 py-1 text-[11px] font-bold">{pattern.status}</span><span className="rounded-full bg-[#274732] px-2 py-1 text-[11px] font-bold">{Math.round(Number(pattern.quality_score) * 100)} quality</span></div><p className="mt-3 max-w-3xl text-sm leading-6 text-white/70">{pattern.description}</p><dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-white/45">Hook formula</dt><dd className="mt-1">{pattern.hook_formula}</dd></div><div><dt className="text-white/45">Structure</dt><dd className="mt-1">{(pattern.narrative_structure ?? []).join(" → ")}</dd></div><div><dt className="text-white/45">Visual treatment</dt><dd className="mt-1">{(pattern.visual_structure ?? []).join(", ") || "Not specified"}</dd></div><div><dt className="text-white/45">Required assets</dt><dd className="mt-1">{(pattern.required_assets ?? []).join(", ") || "None"}</dd></div></dl><div className="mt-4 rounded-xl border border-[#c4e5cd]/20 bg-[#193224] p-3 text-xs leading-5 text-[#d4f2db]"><strong>Originality guardrails:</strong> {(pattern.originality_guidelines ?? []).join(" ")}</div></div>{pattern.status === "PROPOSED" && <div className="flex shrink-0 gap-2"><form action={reviewCreativePattern.bind(null, pattern.id, "REJECTED")}><button className="h-10 rounded-full border border-white/20 px-4 text-sm font-semibold">Reject</button></form><form action={reviewCreativePattern.bind(null, pattern.id, "APPROVED")}><button className="h-10 rounded-full bg-[#ff6d4a] px-4 text-sm font-semibold text-white">Approve pattern</button></form></div>}</div></article>) : <p className="rounded-2xl bg-white/5 p-8 text-white/60">No proposed patterns yet.</p>}
    </div>
    <h2 className="mt-12 text-2xl font-semibold">Recent source records</h2>
    <p className="mt-2 text-sm text-white/60">Visible here only for extraction-quality review; customer screens never use these records as generation assets.</p>
    <div className="mt-4 grid gap-2">{creatives?.map((creative) => <div key={creative.id} className="rounded-xl bg-white/5 p-4 text-sm"><div className="flex justify-between gap-4"><strong>{creative.advertiser_name ?? "Unknown advertiser"}</strong><span className="text-white/50">{creative.fetch_status}</span></div><p className="mt-2 line-clamp-2 text-white/60">{creative.headline ?? creative.body_text ?? "No copy captured"}</p></div>)}</div>
  </div>;
}
