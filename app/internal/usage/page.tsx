import { requireInternalAdmin } from "@/lib/brandforge/page-context";

export default async function InternalUsagePage() {
  const { database } = await requireInternalAdmin();
  const { data: usage } = await database
    .from("usage_events")
    .select("event_type,provider,model,quantity,estimated_cost,created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  return (
    <div>
      <h1 className="text-3xl font-semibold">Usage events</h1>
      <pre className="mt-6 overflow-auto rounded-2xl bg-black/30 p-5 text-xs leading-6">
        {JSON.stringify(usage ?? [], null, 2)}
      </pre>
    </div>
  );
}
