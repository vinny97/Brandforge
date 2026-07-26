import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock3, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { OpportunityActions } from "@/components/opportunities/opportunity-actions";
import { OpportunityViewTracker } from "@/components/opportunities/opportunity-view-tracker";
import { isOpportunityEngineV1Enabled } from "@/lib/config/features";
import { requireOpportunityContext } from "@/lib/opportunities/api-context";
import { OpportunityStore } from "@/lib/opportunities/store";

export default async function OpportunityDetailPage({
  params,
}: {
  params: Promise<{ opportunityId: string }>;
}) {
  if (!isOpportunityEngineV1Enabled()) notFound();
  const context = await requireOpportunityContext();
  if (!context) notFound();
  const opportunity = await new OpportunityStore(
    context.database,
  ).findVisibleById(context.brand.id, (await params).opportunityId);
  if (!opportunity) notFound();
  return (
    <div className="mx-auto max-w-5xl">
      <OpportunityViewTracker id={opportunity.id} />
      <Link
        href="/app"
        className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-[#68646f]"
      >
        <ArrowLeft size={16} /> Back to opportunities
      </Link>
      <div className="rounded-[30px] bg-[#24232e] p-7 text-white sm:p-10">
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-full bg-[#e3bbff] px-3 py-1 text-xs font-bold text-[#43205d]">
            {opportunity.priority}
          </span>
          <span className="text-xs font-bold uppercase tracking-[.14em] text-white/55">
            {opportunity.category}
          </span>
        </div>
        <h1 className="mt-5 max-w-3xl text-4xl font-semibold tracking-[-.055em] sm:text-5xl">
          {opportunity.title}
        </h1>
        <p className="mt-4 max-w-3xl text-lg leading-8 text-white/70">
          {opportunity.summary}
        </p>
        <p className="mt-5 flex items-center gap-2 text-sm text-white/55">
          <Clock3 size={16} /> Available until{" "}
          {opportunity.expiresAt.toLocaleString("en-GB", {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        </p>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.3fr_.7fr]">
        <Card className="p-6 sm:p-8">
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="text-[#9c55c9]" />
            <h2 className="text-2xl font-semibold tracking-[-.04em]">
              Why this matters
            </h2>
          </div>
          <div className="mt-5 grid gap-3">
            {opportunity.reasons.map((reason) => (
              <div
                key={reason.code}
                className="rounded-2xl border border-[#ebe7ef] bg-[#faf8fc] p-4"
              >
                <div className="flex justify-between gap-4">
                  <p className="font-semibold">{reason.label}</p>
                  {reason.points > 0 && (
                    <span className="shrink-0 text-sm font-bold text-[#8f55b2]">
                      +{reason.points}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs uppercase tracking-[.1em] text-[#8a8590]">
                  {reason.source.replaceAll("_", " ")}
                </p>
              </div>
            ))}
          </div>
        </Card>
        <div className="grid gap-6">
          <Card className="p-6">
            <h2 className="text-lg font-semibold">Recommended formats</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              {opportunity.recommendedFormats.map((format) => (
                <span
                  key={format}
                  className="rounded-full bg-[#f1ecf5] px-3 py-1.5 text-xs font-semibold"
                >
                  {format.replaceAll("_", " ")}
                </span>
              ))}
            </div>
          </Card>
          {(opportunity.metadata.products?.length ||
            opportunity.metadata.services?.length) && (
            <Card className="p-6">
              <h2 className="text-lg font-semibold">Relevant offerings</h2>
              <ul className="mt-3 grid gap-2 text-sm text-[#68646f]">
                {[
                  ...(opportunity.metadata.products ?? []),
                  ...(opportunity.metadata.services ?? []),
                ].map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
      <OpportunityActions opportunity={opportunity} />
    </div>
  );
}
