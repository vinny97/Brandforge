import { requireInternalAdmin } from "@/lib/brandforge/page-context";

export default async function InternalPage() {
  const { database } = await requireInternalAdmin();
  const [queued, failed, workers] = await Promise.all([
    database
      .from("generation_jobs")
      .select("id", { head: true, count: "exact" })
      .eq("status", "QUEUED"),
    database
      .from("generation_jobs")
      .select("id", { head: true, count: "exact" })
      .eq("status", "FAILED"),
    database
      .from("worker_heartbeats")
      .select("*")
      .order("heartbeat_at", { ascending: false }),
  ]);
  return (
    <div>
      <p className="text-sm font-bold uppercase tracking-wider text-[#ff7c5b]">
        Internal
      </p>
      <h1 className="mt-3 text-4xl font-semibold">BrandForge operations</h1>
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {[
          ["Queued jobs", queued.count ?? 0],
          ["Failed jobs", failed.count ?? 0],
          ["Workers", workers.data?.length ?? 0],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl bg-white/5 p-6">
            <p className="text-sm text-white/50">{label}</p>
            <p className="mt-3 text-4xl font-semibold">{value}</p>
          </div>
        ))}
      </div>
      <div className="mt-8 flex flex-wrap gap-4 text-sm font-semibold">
        <a href="/internal/conversion-onboarding" className="text-[#ffb39f]">
          Conversion onboarding →
        </a>
        <a href="/internal/creative-intelligence" className="text-white/70">
          Creative intelligence →
        </a>
        <a href="/internal/jobs" className="text-white/70">
          Jobs →
        </a>
      </div>
    </div>
  );
}
