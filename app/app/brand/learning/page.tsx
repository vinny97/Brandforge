import { Check, RotateCcw, X } from "lucide-react";
import { setBrandPreferenceStatus } from "@/app/actions/brandforge-production";
import { getBrandForgePageContext } from "@/lib/brandforge/page-context";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default async function BrandLearningPage() {
  const context = await getBrandForgePageContext();
  const [{ data: preferences }, { data: events }] = await Promise.all([
    context.database
      .from("brand_preferences")
      .select("*")
      .eq("brand_id", context.brand.id)
      .order("last_observed_at", { ascending: false }),
    context.database
      .from("brand_learning_events")
      .select("*")
      .eq("brand_id", context.brand.id)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);
  return (
    <div>
      <p className="eyebrow mb-3">Preference memory</p>
      <h1 className="text-4xl font-semibold tracking-[-.05em]">
        What BrandForge has learned
      </h1>
      <p className="mt-3 max-w-2xl text-[#6c6962]">
        One edit creates a tentative observation. Repetition increases
        confidence; explicit confirmation turns it into a rule.
      </p>
      <div className="mt-8 grid gap-4">
        {preferences?.map((preference) => (
          <Card
            key={preference.id}
            className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap gap-2">
                <p className="font-semibold">
                  {preference.key.replaceAll("_", " ")}
                </p>
                <span className="rounded-full bg-[#f1efe9] px-2.5 py-1 text-[10px] font-bold uppercase">
                  {preference.status}
                </span>
              </div>
              <p className="mt-2 text-sm text-[#6c6962]">
                {JSON.stringify(preference.value)}
              </p>
              <p className="mt-2 text-xs text-[#8a867e]">
                {preference.evidence_count} observations ·{" "}
                {Math.round(Number(preference.confidence) * 100)}% confidence
              </p>
            </div>
            {preference.status === "TENTATIVE" && (
              <div className="flex gap-2">
                <form
                  action={setBrandPreferenceStatus.bind(
                    null,
                    preference.id,
                    "CONFIRMED",
                  )}
                >
                  <Button type="submit" size="sm">
                    <Check size={15} /> Keep
                  </Button>
                </form>
                <form
                  action={setBrandPreferenceStatus.bind(
                    null,
                    preference.id,
                    "REJECTED",
                  )}
                >
                  <Button type="submit" size="sm" variant="secondary">
                    <X size={15} /> Reject
                  </Button>
                </form>
              </div>
            )}
          </Card>
        ))}
        {!preferences?.length && (
          <Card className="p-8 text-center">
            <RotateCcw className="mx-auto text-[#ff5c35]" />
            <h2 className="mt-4 text-xl font-semibold">
              Learning begins with review.
            </h2>
            <p className="mt-2 text-sm text-[#6c6962]">
              Edits, approvals and rejections will appear here.
            </p>
          </Card>
        )}
      </div>
      <h2 className="mt-10 text-2xl font-semibold">Recent learning events</h2>
      <div className="mt-4 grid gap-2">
        {events?.map((event) => (
          <div
            key={event.id}
            className="flex items-center justify-between rounded-2xl border border-[#dedcd5] bg-white px-4 py-3 text-sm"
          >
            <span className="font-semibold">{event.event_type}</span>
            <time className="text-xs text-[#8a867e]">
              {new Date(event.created_at).toLocaleString("en-GB")}
            </time>
          </div>
        ))}
      </div>
    </div>
  );
}
