import Link from "next/link";
import { notFound } from "next/navigation";
import {
  pauseCampaign,
  pauseCampaignChannel,
  resumeCampaign,
  resumeCampaignChannel,
} from "@/app/actions/campaign-lifecycle";
import { getBrandForgePageContext } from "@/lib/brandforge/page-context";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CampaignPreview } from "@/components/campaigns/campaign-creation-form";
import { CampaignSequenceEditor } from "@/components/campaigns/campaign-sequence-editor";
import type { CampaignPreviewItem } from "@/lib/campaigns/seven-day-preview";
import { QuickCreateTrigger } from "@/components/quick-create/quick-create-trigger";
import { createCreativeEditorLaunchHref } from "@/lib/creative-editor/launch-context";

export default async function CampaignPage({
  params,
}: {
  params: Promise<{ campaignId: string }>;
}) {
  const context = await getBrandForgePageContext();
  const { campaignId } = await params;
  const [{ data: campaign }, { data: items }, { data: channels }] =
    await Promise.all([
      context.database
        .from("campaigns")
        .select("*")
        .eq("id", campaignId)
        .eq("workspace_id", context.workspaceId)
        .maybeSingle(),
      context.database
        .from("campaign_items")
        .select("*")
        .eq("campaign_id", campaignId)
        .order("sequence_number"),
      context.database
        .from("campaign_channels")
        .select(
          "id,provider,status,effective_publishing_mode,capability_reason",
        )
        .eq("campaign_id", campaignId)
        .order("provider"),
    ]);
  if (!campaign) notFound();
  const previewItems = (items ?? [])
    .filter((item) => item.preview_metadata && item.status !== "REJECTED")
    .map((item) => ({
      ...(item.preview_metadata as Record<string, unknown>),
      id: item.id,
    })) as CampaignPreviewItem[];
  const campaignStrategy = campaign.strategy as {
    timezone?: string;
    sequence?: Array<{
      stage?: string;
      objective?: string;
      keyMessage?: string;
      recommendedFormat?: string;
    }>;
  } | null;
  const sequenceItems =
    campaignStrategy?.sequence?.length
      ? campaignStrategy.sequence.map((stage, index) => {
          const matchingItem = (items ?? [])[index];
          return {
            id: matchingItem?.id ?? `stage-${index}`,
            stage: stage.stage ?? `STAGE_${index + 1}`,
            objective: stage.objective ?? matchingItem?.objective ?? "Stage",
            keyMessage:
              stage.keyMessage ?? matchingItem?.brief ?? campaign.objective,
            format:
              stage.recommendedFormat ??
              String(matchingItem?.creative_type ?? "IMAGE"),
            status: matchingItem?.status,
            platform: matchingItem?.platform,
          };
        })
      : (items ?? []).map((item) => ({
          id: item.id,
          stage: `STAGE_${item.sequence_number}`,
          objective: item.objective,
          keyMessage: item.brief,
          format: String(item.creative_type).replaceAll("_", " "),
          status: item.status,
          platform: item.platform,
        }));
  return (
    <div>
      <Link href="/app/campaigns" className="text-sm font-semibold">
        ← Campaigns
      </Link>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow mb-3">{campaign.status}</p>
          <h1 className="text-4xl font-semibold tracking-[-.05em]">
            {campaign.name}
          </h1>
          <p className="mt-3 max-w-2xl text-[#6c6962]">{campaign.objective}</p>
        </div>
        <div className="flex items-center gap-2">
          <QuickCreateTrigger
            context={{
              workspaceId: context.workspaceId,
              source: "CAMPAIGN",
              campaignId: campaign.id,
              initialPrompt: campaign.objective,
            }}
            fallbackHref={`/app/create?prompt=${encodeURIComponent(campaign.objective)}`}
            className="inline-flex h-9 items-center rounded-full bg-[#171716] px-4 text-sm font-semibold text-white"
          >
            Create campaign post
          </QuickCreateTrigger>
          <span className="rounded-full bg-[#f1efe9] px-4 py-2 text-xs font-bold">
            {items?.length ?? 0} pieces
          </span>
          {campaign.status === "ACTIVE" && (
            <form action={pauseCampaign.bind(null, campaign.id)}>
              <Button type="submit" size="sm" variant="outline">
                Pause campaign
              </Button>
            </form>
          )}
          {campaign.status === "PAUSED" && (
            <form action={resumeCampaign.bind(null, campaign.id)}>
              <Button type="submit" size="sm">
                Resume campaign
              </Button>
            </form>
          )}
        </div>
      </div>
      {(channels ?? []).length > 0 && (
        <Card className="mt-7 p-5">
          <h2 className="text-lg font-semibold">Channels</h2>
          <p className="mt-1 text-sm text-[#6c6962]">
            Pausing a channel retains its scheduled posts but stops new planning
            and automatic publishing for that platform.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {channels?.map((channel) => (
              <div
                key={channel.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#e5e2da] p-4"
              >
                <div>
                  <p className="font-semibold">
                    {channel.provider === "TWITTER" ? "X" : channel.provider}
                  </p>
                  <p className="mt-1 text-xs text-[#77736b]">
                    {channel.status.toLowerCase()} ·{" "}
                    {channel.effective_publishing_mode.toLowerCase()}
                  </p>
                </div>
                {campaign.status === "ACTIVE" &&
                  channel.status === "ACTIVE" && (
                    <form
                      action={pauseCampaignChannel.bind(null, {
                        campaignId: campaign.id,
                        campaignChannelId: channel.id,
                      })}
                    >
                      <Button type="submit" size="sm" variant="outline">
                        Pause
                      </Button>
                    </form>
                  )}
                {campaign.status === "ACTIVE" &&
                  channel.status === "PAUSED" && (
                    <form
                      action={resumeCampaignChannel.bind(null, {
                        campaignId: campaign.id,
                        campaignChannelId: channel.id,
                      })}
                    >
                      <Button type="submit" size="sm">
                        Resume
                      </Button>
                    </form>
                  )}
              </div>
            ))}
          </div>
        </Card>
      )}
      {sequenceItems.length > 0 && (
        <CampaignSequenceEditor
          items={sequenceItems}
          campaignName={campaign.name}
        />
      )}
      {previewItems.length ? (
        <div className="mt-8">
          <CampaignPreview
            preview={{
              campaignId: campaign.id,
              timezone: campaignStrategy?.timezone ?? "Europe/London",
              items: previewItems,
            }}
          />
        </div>
      ) : (
        <div className="mt-8 grid gap-4">
          {items?.map((item) => (
            <Card
              key={item.id}
              className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#171716] text-sm font-bold text-white">
                {item.sequence_number}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">{item.objective}</p>
                  <span className="rounded-full bg-[#f1efe9] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider">
                    {item.status}
                  </span>
                </div>
                <p className="mt-2 text-sm leading-6 text-[#6c6962]">
                  {item.brief}
                </p>
                <p className="mt-2 text-xs uppercase tracking-wider text-[#8a867e]">
                  {item.platform} ·{" "}
                  {String(item.creative_type).replaceAll("_", " ")} ·{" "}
                  {item.planned_date}
                </p>
              </div>
              {item.project_id ? (
                <Link
                  href={createCreativeEditorLaunchHref({
                    source: "CAMPAIGN",
                    projectId: item.project_id,
                    campaignItemId: item.id,
                    returnPath: `/app/campaigns/${campaign.id}`,
                  })}
                  className="text-sm font-semibold"
                >
                  Edit design →
                </Link>
              ) : (
                <QuickCreateTrigger
                  context={{
                    workspaceId: context.workspaceId,
                    source: "CAMPAIGN",
                    campaignId: campaign.id,
                    campaignItemId: item.id,
                    platform: item.platform,
                    suggestedDate: new Date(
                      `${item.planned_date}T09:00:00.000Z`,
                    ).toISOString(),
                    initialPrompt: `${item.objective}\n${item.brief}`.slice(
                      0,
                      500,
                    ),
                  }}
                  fallbackHref={`/app/create?prompt=${encodeURIComponent(`${item.objective}\n${item.brief}`)}`}
                  className="inline-flex h-9 items-center rounded-full bg-[#171716] px-4 text-sm font-semibold text-white"
                >
                  Generate
                </QuickCreateTrigger>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
