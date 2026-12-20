import Link from "next/link";
import { weeklySlots } from "@/lib/campaigns/weekly-review";
export async function WeeklyReviewSummary({
  workspaceId,
}: {
  workspaceId: string;
}) {
  const { slots, ready, waiting, week } = await weeklySlots(workspaceId);
  if (!slots.length) return null;
  const thisWeekReady = slots.some(
    (slot) =>
      slot.status === "NEEDS_APPROVAL" &&
      Date.parse(slot.scheduled_for) >= Date.parse(week.start),
  );
  const failed = waiting.filter((slot) =>
    ["BLOCKED", "FAILED"].includes(slot.status),
  ).length;
  return (
    <section className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-white p-6">
      <div>
        <h2 className="text-xl font-semibold">
          {thisWeekReady && !waiting.length
            ? "Your week is ready"
            : "Weekly review"}
        </h2>
        <p>
          {ready} ready to review
          {waiting.length > failed
            ? ` · ${waiting.length - failed} preparing`
            : ""}
          {failed ? ` · ${failed} need attention` : ""}
        </p>
      </div>
      <Link
        className="rounded-full bg-black px-5 py-3 text-white"
        href="/app/weekly-review"
      >
        {ready ? "Review your posts" : "View your week"} →
      </Link>
    </section>
  );
}
