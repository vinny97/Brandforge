import Link from "next/link";
import { Megaphone, Plus } from "lucide-react";
import { getBrandForgePageContext } from "@/lib/brandforge/page-context";
import { Card } from "@/components/ui/card";

export default async function CampaignsPage() {
  const context = await getBrandForgePageContext();
  const { data: campaigns, error } = await context.database
    .from("campaigns")
    .select("*, campaign_items(count)")
    .eq("workspace_id", context.workspaceId)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow mb-3">Campaign planner</p>
          <h1 className="text-4xl font-semibold tracking-[-.05em]">
            Campaigns
          </h1>
          <p className="mt-3 text-[#6c6962]">
            Plan the sequence first, then generate assets with controlled worker
            concurrency.
          </p>
        </div>
        <Link
          href="/app/campaigns/new"
          className="inline-flex h-11 items-center gap-2 rounded-full bg-[#171716] px-5 text-sm font-semibold text-white"
        >
          <Plus size={16} /> New campaign
        </Link>
      </div>
      <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {campaigns?.map((campaign) => (
          <Link key={campaign.id} href={`/app/campaigns/${campaign.id}`}>
            <Card className="h-full p-6 transition hover:-translate-y-0.5">
              <div className="flex items-center justify-between">
                <span className="grid size-11 place-items-center rounded-2xl bg-[#fff0eb] text-[#ff5c35]">
                  <Megaphone size={19} />
                </span>
                <span className="text-xs font-bold">{campaign.status}</span>
              </div>
              <h2 className="mt-5 text-xl font-semibold">{campaign.name}</h2>
              <p className="mt-2 line-clamp-2 text-sm text-[#6c6962]">
                {campaign.objective}
              </p>
              <p className="mt-5 text-xs text-[#8a867e]">
                {(
                  campaign.campaign_items as Array<{ count: number }> | null
                )?.[0]?.count ?? 0}{" "}
                planned pieces
              </p>
            </Card>
          </Link>
        ))}
      </div>
      {!campaigns?.length && (
        <Card className="mt-8 p-10 text-center">
          <h2 className="text-2xl font-semibold">Build your first campaign.</h2>
          <p className="mt-2 text-[#6c6962]">
            Start with 3, 7 or 14 coordinated pieces.
          </p>
        </Card>
      )}
    </div>
  );
}
