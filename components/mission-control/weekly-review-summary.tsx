import Link from "next/link";
import { weeklySlots } from "@/lib/campaigns/weekly-review";

function plural(count: number, singular: string, pluralForm = `${singular}s`) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export async function WeeklyReviewSummary({
  workspaceId,
}: {
  workspaceId: string;
}) {
  const {
    slots,
    readyThisWeek: ready,
    overdueReady,
    preparing,
    failed,
    saved,
    scheduled,
    published,
    week,
    hasActiveCampaigns,
  } = await weeklySlots(workspaceId);

  if (!slots.length) {
    if (!hasActiveCampaigns) return null;
    return (
      <section className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-white p-6">
        <div>
          <h2 className="text-xl font-semibold">Your week is empty</h2>
          <p className="mt-1 text-sm text-[#6c6962]">
            No posts are queued for the week of {week.key} yet.
          </p>
        </div>
        <Link
          href="/app/campaigns"
          className="rounded-full border border-[#d9d5cd] px-5 py-3 text-sm font-semibold text-[#171716] transition hover:bg-[#faf8f5]"
        >
          View campaigns
        </Link>
      </section>
    );
  }

  const preparingCount = preparing.length;
  const failedCount = failed.length;
  const reviewedCount = scheduled + published;

  let title = "Weekly review";
  let detail = "";
  let cta = "View your week";

  if (ready > 0 && preparingCount === 0 && failedCount === 0) {
    title = "Your week is ready";
    detail = `${plural(ready, "post")} ready to review`;
    cta = "Review your posts";
  } else if (ready > 0) {
    title = "Part of your week is ready";
    detail = `${plural(ready, "post")} ready to review`;
    if (preparingCount) detail += ` · ${preparingCount} preparing`;
    if (failedCount) detail += ` · ${failedCount} need${failedCount === 1 ? "s" : ""} attention`;
    cta = "Review ready posts";
  } else if (preparingCount > 0) {
    title = "Preparing your week";
    detail = `${plural(preparingCount, "post")} still being prepared`;
    if (failedCount) detail += ` · ${failedCount} need${failedCount === 1 ? "s" : ""} attention`;
    cta = "View your week";
  } else if (failedCount > 0) {
    title = "This week needs attention";
    detail = `${plural(failedCount, "post")} couldn’t be prepared`;
    cta = "Review your week";
  } else if (reviewedCount > 0) {
    title = "This week is planned";
    detail = `${scheduled} scheduled · ${published} published`;
    cta = "View your week";
  }

  if (overdueReady > 0) {
    if (!detail) {
      title = "Earlier posts need review";
      cta = "Review earlier posts";
    }
    detail += `${detail ? " · " : ""}${plural(overdueReady, "earlier post")} awaiting review`;
  }

  if (saved > 0) {
    detail += `${detail ? " · " : ""}${plural(saved, "draft")} saved for later`;
  }

  return (
    <section className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-white p-6">
      <div>
        <h2 className="text-xl font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-[#6c6962]">{detail}</p>
      </div>
      <Link
        href="/app/weekly-review"
        className="rounded-full bg-black px-5 py-3 text-sm font-semibold text-white"
      >
        {cta} →
      </Link>
    </section>
  );
}
