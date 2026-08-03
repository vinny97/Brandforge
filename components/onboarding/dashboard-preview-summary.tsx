import Link from "next/link";
import { ArrowRight, LockKeyhole, Sparkles } from "lucide-react";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function DashboardPreviewSummary({
  workspaceId,
}: {
  workspaceId: string;
}) {
  const database = createSupabaseAdminClient();
  const { data: batch, error } = await database
    .from("onboarding_preview_batches")
    .select(
      "id,brand_id,status,period_label,onboarding_preview_items(access_state,generation_status,creative_projects(status))",
    )
    .eq("workspace_id", workspaceId)
    .in("status", ["READY", "UNLOCKED"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !batch) return null;
  const items = batch.onboarding_preview_items ?? [];
  const locked = items.filter((item) => item.access_state === "LOCKED").length;
  const ready = items.filter((item) => {
    const project = Array.isArray(item.creative_projects)
      ? item.creative_projects[0]
      : item.creative_projects;
    return (
      ["MEDIA_READY", "COMPLETE"].includes(item.generation_status) ||
      project?.status === "READY"
    );
  }).length;
  return (
    <section className="mt-6 rounded-[28px] border border-[#e5d9ee] bg-gradient-to-br from-[#fff8f5] to-[#f5edfb] p-6 sm:p-8">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2 text-[#8255a5]">
            <Sparkles size={17} />
            <p className="text-xs font-bold uppercase tracking-[.16em]">
              Your content plan
            </p>
          </div>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-.05em]">
            {batch.period_label}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#625d68]">
            {ready
              ? `${ready} rendered previews are ready to review.`
              : "Your selected previews are being rendered now."}
            {locked
              ? ` ${locked} more personalised posts are prepared for when you’re ready to unlock them.`
              : " Your full plan is unlocked."}
          </p>
        </div>
        <Link
          href={`/app/onboarding?brandId=${batch.brand_id}&step=preview`}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#201f29] px-5 text-sm font-semibold text-white"
        >
          {locked ? (
            <>
              View plan <LockKeyhole size={16} />
            </>
          ) : (
            <>
              Open content <ArrowRight size={16} />
            </>
          )}
        </Link>
      </div>
    </section>
  );
}
