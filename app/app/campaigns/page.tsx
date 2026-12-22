import Link from "next/link";
import { Megaphone, Plus } from "lucide-react";
import { getBrandForgePageContext } from "@/lib/brandforge/page-context";
import { Card } from "@/components/ui/card";
import { ModuleIntroModal } from "@/components/ui/module-intro-modal";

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
      <div className="flex flex-wrap items-center justify-end gap-2.5">
        <ModuleIntroModal
          moduleKey="campaigns"
          eyebrow="Multi-post planning"
          title="Welcome to Campaigns"
          description="Plan a coordinated series of posts around a launch, seasonal offer, or business goal across all your connected channels."
          steps={[
            {
              title: "Set your goal",
              detail:
                "Describe the offer, launch, or outcome you want to drive.",
            },
            {
              title: "Preview your 7-day plan",
              detail:
                "Review the recommended mix of formats, hooks, and channels.",
            },
            {
              title: "Activate & schedule",
              detail:
                "Approve drafts or let BrandForge publish automatically on schedule.",
            },
          ]}
          highlight={{
            title: "Coordinated across platforms",
            detail:
              "Every campaign adapts your core message to Instagram, TikTok, Facebook, and more without duplicating work.",
            tone: "tip",
          }}
        />
        <Link
          href="/app/campaigns/new"
          className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-[#18181B] px-4 text-sm font-semibold text-white transition hover:bg-[#27272A]"
        >
          <Plus size={16} /> New campaign
        </Link>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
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
        <Card className="mt-4 p-10 text-center">
          <h2 className="text-2xl font-semibold">Build your first campaign.</h2>
          <p className="mt-2 text-[#6c6962]">
            Start with 3, 7 or 14 coordinated pieces.
          </p>
        </Card>
      )}
    </div>
  );
}
