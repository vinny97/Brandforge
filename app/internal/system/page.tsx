import { requireInternalAdmin } from "@/lib/brandforge/page-context";

export default async function InternalSystemPage() {
  const { database } = await requireInternalAdmin();
  const [{ data: workers }, { data: flags }] = await Promise.all([
    database
      .from("worker_heartbeats")
      .select("*")
      .order("heartbeat_at", { ascending: false }),
    database.from("feature_flags").select("*").order("key"),
  ]);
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
    </div>
  );
}
