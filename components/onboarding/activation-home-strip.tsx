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
    <section className="mt-6 rounded-[28px] border border-[#e5d9ee] bg-gradient-to-br from-[#fff8f5] to-[#f5edfb] p-6 sm:p-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2 text-[#8255a5]">
            <Sparkles size={17} />
            <p className="text-xs font-bold uppercase tracking-[.16em]">
              Your first week
            </p>
          </div>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-.05em]">
            Content ready to review
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#625d68]">
            {rendered
              ? `${rendered} finished posts from onboarding.`
              : "Your onboarding posts are finishing."}{" "}
            {customerCopyForPlannedIdeas(plannedCount, 0)} Connect channels
            once, then approve and schedule from the calendar—BrandForge adapts
            each post for the network you choose.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/app/calendar"
            className="inline-flex h-11 items-center gap-2 rounded-full bg-[#201f29] px-5 text-sm font-semibold text-white"
          >
            <CalendarDays size={16} /> Open calendar
          </Link>
          <Link
            href={`/app/onboarding?brandId=${brand.id}&step=preview`}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-[#d8d0d8] bg-white px-5 text-sm font-semibold"
          >
            View previews <ArrowRight size={16} />
          </Link>
        </div>
      </div>
      {cards.length > 0 && (
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {cards.map((card) => (
            <div
              key={card.id}
              className="overflow-hidden rounded-2xl border border-white/80 bg-white shadow-sm"
            >
              <div className="relative aspect-[4/5] bg-[#2c2633]">
                {card.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={card.imageUrl}
                    alt=""
                    className="size-full object-cover"
                  />
                ) : (
                  <div className="flex size-full items-end p-4 text-sm font-semibold text-white/80">
                    Rendering…
                  </div>
                )}
              </div>
              <p className="p-3 text-sm font-semibold leading-5 text-[#302b34]">
                {card.title}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
