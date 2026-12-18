import Link from "next/link";
import { ArrowRight, CalendarDays, Sparkles } from "lucide-react";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { countPlannedOnboardingIdeas } from "@/lib/onboarding/conversion/activation";
import { customerCopyForPlannedIdeas } from "@/lib/onboarding/conversion/copy";
import { isConversionOnboardingEnabledForWorkspace } from "@/lib/config/features";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { relationOne } from "@/lib/supabase/relations";

/**
 * Content-first homepage strip after conversion onboarding.
 */
export async function ActivationHomeStrip({
  workspaceId,
}: {
  workspaceId: string;
}) {
  if (!isConversionOnboardingEnabledForWorkspace(workspaceId)) return null;
  const database = createSupabaseAdminClient();
  const { data: brand } = await database
    .from("brands")
    .select("id,name")
    .eq("workspace_id", workspaceId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!brand) return null;

  const { data: batch } = await database
    .from("onboarding_preview_batches")
    .select("id,status")
    .eq("brand_id", brand.id)
    .eq("version", 1)
    .maybeSingle();
  if (!batch) return null;

  const { data: freeItems } = await database
    .from("onboarding_preview_items")
    .select("id,project_id,headline,topic,access_state")
    .eq("batch_id", batch.id)
    .in("access_state", ["FREE_PREVIEW", "UNLOCKED"])
    .order("preview_rank")
    .limit(3);

  const projectIds = (freeItems ?? []).flatMap((item) =>
    item.project_id ? [item.project_id] : [],
  );
  type VersionRow = {
    project_id: string;
    final_asset_id: string | null;
    assets: { storage_path: string } | { storage_path: string }[] | null;
  };
  const { data: versionsData } = projectIds.length
    ? await database
        .from("creative_versions")
        .select(
          "project_id,final_asset_id,assets!creative_versions_final_asset_id_fkey(storage_path)",
        )
        .in("project_id", projectIds)
        .order("version_number", { ascending: false })
    : { data: [] as VersionRow[] };
  const versions = (versionsData ?? []) as VersionRow[];
  const versionByProject = new Map<string, VersionRow>();
  for (const version of versions) {
    if (version.project_id && !versionByProject.has(version.project_id))
      versionByProject.set(version.project_id, version);
  }

  const storage = new SupabaseAssetStorage();
  const cards = await Promise.all(
    (freeItems ?? []).map(async (item) => {
      const version = item.project_id
        ? versionByProject.get(item.project_id)
        : null;
      const asset = relationOne(version?.assets) as {
        storage_path?: string;
      } | null;
      const imageUrl = asset?.storage_path
        ? await storage.createSignedUrl({
            path: asset.storage_path,
            expiresIn: 600,
          })
        : null;
      return {
        id: item.id,
        title: item.headline || item.topic,
        imageUrl,
        projectId: item.project_id,
      };
    }),
  );

  const plannedCount = await countPlannedOnboardingIdeas(database, brand.id);
  const rendered = cards.filter((card) => card.imageUrl).length;

  return (
    <section className="rounded-xl border border-[#e4e1d9] bg-white p-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[#75479a]">
            <Sparkles size={13} />
            <p className="text-[11px] font-semibold uppercase tracking-[.12em]">
              Ready from onboarding
            </p>
          </div>
          <h2 className="mt-0.5 text-sm font-semibold text-[#1c1b18]">
            {rendered
              ? `${rendered} finished post${rendered === 1 ? "" : "s"} ready to review`
              : "Your onboarding posts are finishing"}
          </h2>
          <p className="mt-0.5 text-xs text-[#6d6961]">
            {customerCopyForPlannedIdeas(plannedCount, 0)}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link
            href={`/app/onboarding?brandId=${brand.id}&step=preview`}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#dedad1] bg-white px-3 text-xs font-semibold text-[#2d2b27] transition hover:bg-[#f7f5f0]"
          >
            View previews <ArrowRight size={13} />
          </Link>
          <Link
            href="/app/calendar"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#181816] px-3 text-xs font-semibold text-white transition hover:bg-[#2f2e29]"
          >
            <CalendarDays size={13} /> Open calendar
          </Link>
        </div>
      </div>
      {cards.length > 0 && (
        <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
          {cards.map((card) => (
            <Link
              key={card.id}
              href={`/app/onboarding?brandId=${brand.id}&step=preview`}
              className="group flex items-center gap-3 rounded-lg border border-[#ece9e2] bg-[#faf9f6] p-2 transition hover:border-[#d5d0c5] hover:bg-white"
            >
              <div className="relative size-12 shrink-0 overflow-hidden rounded-md bg-[#2c2633]">
                {card.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={card.imageUrl}
                    alt=""
                    className="size-full object-cover"
                  />
                ) : (
                  <div className="flex size-full items-center justify-center text-[10px] font-medium text-white/75">
                    …
                  </div>
                )}
              </div>
              <p className="line-clamp-2 text-xs font-medium leading-4 text-[#2d2b27] group-hover:text-[#181816]">
                {card.title}
              </p>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
