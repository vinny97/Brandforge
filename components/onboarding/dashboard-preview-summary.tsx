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
    <section className="rounded-xl border border-[#e4e1d9] bg-[#faf9f6] px-4 py-3">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
          <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-[#f2ecf7] text-[#75479a] sm:mt-0">
            <Sparkles size={14} />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#1c1b18]">
              {batch.period_label}
            </p>
            <p className="text-xs text-[#6d6961]">
              {ready
                ? `${ready} rendered preview${ready === 1 ? "" : "s"} ready.`
                : "Selected previews are rendering."}
              {locked
                ? ` ${locked} more personalised posts prepared to unlock.`
                : " Full plan unlocked."}
            </p>
          </div>
        </div>
        <Link
          href={`/app/onboarding?brandId=${batch.brand_id}&step=preview`}
          className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 self-start rounded-lg border border-[#dedad1] bg-white px-3 text-xs font-semibold text-[#2d2b27] transition hover:bg-[#f2efe8] sm:self-auto"
        >
          {locked ? (
            <>
              View plan <LockKeyhole size={13} />
            </>
          ) : (
            <>
              Open content <ArrowRight size={13} />
            </>
          )}
        </Link>
      </div>
    </section>
  );
}
