import { Clock3, Sparkles } from "lucide-react";
import { OpportunityActions } from "@/components/opportunities/opportunity-actions";
import { Card } from "@/components/ui/card";
import {
  formatSupport,
  recommendedConnectedChannels,
  suggestedOpportunityPostingTime,
} from "@/lib/opportunities/presentation";
import type { Opportunity } from "@/lib/opportunities/types";

export function RecommendationList({
  opportunities,
  activeProviders,
  defaultPostTime,
  timezone,
}: {
  opportunities: Opportunity[];
  activeProviders: string[];
  defaultPostTime: string;
  timezone: string;
}) {
  const visible = opportunities.filter((opportunity) =>
    recommendedConnectedChannels(opportunity, activeProviders).length,
  );
  if (!visible.length)
    return (
      <Card className="p-7 text-sm text-[#6c6962]">
        No supported recommendations right now. BrandForge will only suggest a
        post when it can connect a fresh signal to your business and a
        connected channel.
      </Card>
    );
  return (
    <div className="grid gap-4">
      {visible.map((opportunity) => {
        const channels = recommendedConnectedChannels(opportunity, activeProviders);
        const suggestedAt = suggestedOpportunityPostingTime({
          opportunity,
          defaultPostTime,
          timezone,
        });
        const support = formatSupport(opportunity);
        return (
          <Card key={opportunity.id} className="p-6 sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[.14em] text-[#9c55c9]">
                  {opportunity.category} · score {opportunity.score}/100
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-[-.04em]">
                  {opportunity.title}
                </h2>
              </div>
              <Sparkles className="shrink-0 text-[#9c55c9]" size={20} />
            </div>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-[#67625a]">
              {opportunity.summary}
            </p>
            <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
              <div><dt className="font-semibold">Why it is relevant now</dt><dd className="mt-1 text-[#67625a]">{opportunity.reasons.slice(0, 3).map((reason) => reason.label).join(" · ")}</dd></div>
              <div><dt className="font-semibold">Verified support</dt><dd className="mt-1 text-[#67625a]">{support.join(" · ")}</dd></div>
              <div><dt className="font-semibold">Recommended channels</dt><dd className="mt-1 text-[#67625a]">{channels.join(" · ")}</dd></div>
              <div><dt className="flex items-center gap-1 font-semibold"><Clock3 size={14} /> Suggested post time</dt><dd className="mt-1 text-[#67625a]">{suggestedAt.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: timezone })}</dd></div>
            </dl>
            <OpportunityActions opportunity={opportunity} primaryLabel="Create this post" />
          </Card>
        );
      })}
    </div>
  );
}
