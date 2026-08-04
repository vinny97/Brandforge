import Link from "next/link";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isConversionOnboardingEnabledForWorkspace } from "@/lib/config/features";
import { customerCopyForPlannedIdeas } from "@/lib/onboarding/conversion/copy";

/**
 * Shows planned (not fully rendered) onboarding ideas on the calendar page.
 */
export async function PlannedIdeasCalendarPanel({
  workspaceId,
}: {
  workspaceId: string;
}) {
  if (!isConversionOnboardingEnabledForWorkspace(workspaceId)) return null;
  const database = createSupabaseAdminClient();
  const { data: brand } = await database
    .from("brands")
    .select("id")
    .eq("workspace_id", workspaceId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!brand) return null;

  const { data: ideas } = await database
    .from("onboarding_planned_concepts")
    .select(
      "id,title,hook,objective,category,recommended_format,suggested_day,status,is_premium_render",
    )
    .eq("brand_id", brand.id)
    .in("status", ["PLANNED", "SELECTED_FOR_RENDER", "RENDERED"])
    .order("suggested_day", { ascending: true })
    .limit(20);

  if (!ideas?.length) return null;
  const plannedOnly = ideas.filter((item) => !item.is_premium_render);
  const rendered = ideas.filter((item) => item.is_premium_render).length;

  return (
    <section className="mt-6 rounded-2xl border border-[#e5e2da] bg-white p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.14em] text-[#8b5a9f]">
            First-week plan
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-[-.03em]">
            {customerCopyForPlannedIdeas(plannedOnly.length, 0)}
          </h2>
          <p className="mt-1 text-xs text-[#6c6962]">
            {rendered} premium onboarding posts · {plannedOnly.length} planned
            ideas (not all fully rendered)
          </p>
        </div>
        <Link
          href={`/app/onboarding?brandId=${brand.id}&step=preview`}
          className="text-sm font-semibold text-[#75479a]"
        >
          Open previews →
        </Link>
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {ideas.slice(0, 12).map((idea) => (
          <li
            key={idea.id}
            className="rounded-xl border border-[#ebe6ea] bg-[#fbf8f4] p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[.1em] text-[#9161b0]">
                Day {idea.suggested_day ?? "—"} ·{" "}
                {idea.recommended_format ?? "IMAGE"}
              </span>
              {idea.is_premium_render && (
                <span className="rounded-full bg-[#edf7f0] px-2 py-0.5 text-[10px] font-bold text-[#2f7046]">
                  Rendered
                </span>
              )}
            </div>
            <p className="mt-2 text-sm font-semibold leading-5">{idea.hook}</p>
            <p className="mt-1 text-xs text-[#6c6962]">{idea.category}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
