import { requireInternalAdmin } from "@/lib/brandforge/page-context";

export default async function InternalSystemPage() {
  const { database } = await requireInternalAdmin();
  const [{ data: workers }, { data: flags }, { data: contextSyncs }] =
    await Promise.all([
      database
        .from("worker_heartbeats")
        .select("*")
        .order("heartbeat_at", { ascending: false }),
      database.from("feature_flags").select("*").order("key"),
      database
        .from("context_sync_logs")
        .select(
          "provider,scope_key,status,started_at,completed_at,records_processed,error_message",
        )
        .order("started_at", { ascending: false })
        .limit(100),
    ]);
  const contextSummary = Object.values(
    (contextSyncs ?? []).reduce<
      Record<
        string,
        {
          provider: string;
          lastRun: string;
          lastSuccess: string | null;
          lastDurationMs: number | null;
          failures: number;
          recordsProcessed: number;
          staleScopes: string[];
        }
      >
    >((summary, run) => {
      const current = summary[run.provider] ?? {
        provider: run.provider,
        lastRun: run.started_at,
        lastSuccess: null,
        lastDurationMs: null,
        failures: 0,
        recordsProcessed: 0,
        staleScopes: [],
      };
      if (run.status === "SUCCEEDED" && !current.lastSuccess)
        current.lastSuccess = run.completed_at;
      if (current.lastDurationMs === null && run.completed_at)
        current.lastDurationMs =
          new Date(run.completed_at).getTime() -
          new Date(run.started_at).getTime();
      if (run.status === "FAILED") current.failures += 1;
      current.recordsProcessed += run.records_processed;
      if (
        run.status !== "SUCCEEDED" &&
        !current.staleScopes.includes(run.scope_key)
      )
        current.staleScopes.push(run.scope_key);
      summary[run.provider] = current;
      return summary;
    }, {}),
  );
  return (
    <div>
      <h1 className="text-3xl font-semibold">System</h1>
      <h2 className="mt-8 text-xl font-semibold">Workers</h2>
      <pre className="mt-3 overflow-auto rounded-2xl bg-black/30 p-5 text-xs">
        {JSON.stringify(workers ?? [], null, 2)}
      </pre>
      <h2 className="mt-8 text-xl font-semibold">Feature flags</h2>
      <pre className="mt-3 overflow-auto rounded-2xl bg-black/30 p-5 text-xs">
        {JSON.stringify(flags ?? [], null, 2)}
      </pre>
      <h2 className="mt-8 text-xl font-semibold">Context Hub</h2>
      <pre className="mt-3 overflow-auto rounded-2xl bg-black/30 p-5 text-xs">
        {JSON.stringify(contextSummary, null, 2)}
      </pre>
    </div>
  );
}
