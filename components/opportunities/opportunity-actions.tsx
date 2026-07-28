import {
  beginOpportunityContent,
  beginOpportunityCampaign,
  dismissOpportunity,
  muteOpportunityCategory,
  remindOpportunityTomorrow,
} from "@/app/actions/opportunities";
import { Button } from "@/components/ui/button";
import type { Opportunity } from "@/lib/opportunities/types";

export function OpportunityActions({
  opportunity,
  compact = false,
  primaryLabel = "Create content",
}: {
  opportunity: Opportunity;
  compact?: boolean;
  primaryLabel?: string;
}) {
  const supported = opportunity.recommendedFormats.some((format) =>
    ["INSTAGRAM_POST", "STORY"].includes(format),
  );
  return (
    <div className={`flex flex-wrap gap-2 ${compact ? "mt-4" : "mt-7"}`}>
      {supported ? (
        <>
          <form action={beginOpportunityContent.bind(null, opportunity.id)}>
            <Button type="submit" size={compact ? "sm" : "default"}>
              {primaryLabel}
            </Button>
          </form>
          <form action={beginOpportunityCampaign.bind(null, opportunity.id)}>
            <Button type="submit" size={compact ? "sm" : "default"} variant="outline">
              Plan campaign
            </Button>
          </form>
        </>
      ) : (
        <Button size={compact ? "sm" : "default"} disabled>
          Format not yet supported
        </Button>
      )}
      {!compact && (
        <>
          <form action={remindOpportunityTomorrow.bind(null, opportunity.id)}>
            <Button type="submit" variant="secondary">
              Remind tomorrow
            </Button>
          </form>
          <form
            action={dismissOpportunity.bind(null, opportunity.id, "FOREVER")}
          >
            <Button type="submit" variant="secondary">
              Dismiss forever
            </Button>
          </form>
          <form action={muteOpportunityCategory.bind(null, opportunity.id)}>
            <Button type="submit" variant="secondary">
              Mute {opportunity.category.toLowerCase()}
            </Button>
          </form>
        </>
      )}
      <form action={dismissOpportunity.bind(null, opportunity.id, "ONCE")}>
        <Button type="submit" variant="ghost" size={compact ? "sm" : "default"}>
          Dismiss
        </Button>
      </form>
    </div>
  );
}
