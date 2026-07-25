import { getBrandForgePageContext } from "@/lib/brandforge/page-context";
import { Card } from "@/components/ui/card";

export default async function UsageSettingsPage() {
  const context = await getBrandForgePageContext({ allowNoBrand: true });
  const { data: events } = await context.database
    .from("usage_events")
    .select("event_type, provider, model, quantity, estimated_cost, created_at")
    .eq("workspace_id", context.workspaceId)
    .order("created_at", { ascending: false })
    .limit(100);
  return (
    <div>
      <p className="eyebrow mb-3">Safeguards</p>
      <h1 className="text-4xl font-semibold tracking-[-.05em]">Usage</h1>
      <div className="mt-8 grid gap-3">
        {events?.map((event, index) => (
          <Card
            key={`${event.created_at}-${index}`}
            className="flex items-center justify-between gap-4 p-4"
          >
            <div>
              <p className="font-semibold">{event.event_type}</p>
              <p className="mt-1 text-xs text-[#8a867e]">
                {event.provider || "internal"} · {event.model || "default"}
              </p>
            </div>
            <p className="text-sm font-semibold">{event.quantity}</p>
          </Card>
        ))}
        {!events?.length && (
          <Card className="p-8 text-center text-[#6c6962]">
            No billable AI usage has been recorded.
          </Card>
        )}
      </div>
    </div>
  );
}
