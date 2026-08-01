import { createCampaign } from "@/app/actions/brandforge-production";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { CampaignCreationForm } from "@/components/campaigns/campaign-creation-form";
import { isUnifiedCampaignsDomainEnabled } from "@/lib/config/features";
import { getBrandForgePageContext } from "@/lib/brandforge/page-context";
import { isBusinessIntelligenceAvailableForWorkspace } from "@/lib/opportunities/rollout";

const unifiedProviders = [
  "INSTAGRAM",
  "FACEBOOK",
  "LINKEDIN",
  "TWITTER",
  "TIKTOK",
  "YOUTUBE",
] as const;

export default async function NewCampaignPage({
  searchParams,
}: {
  searchParams: Promise<{ opportunityId?: string }>;
}) {
  if (isUnifiedCampaignsDomainEnabled()) {
    const context = await getBrandForgePageContext();
    const opportunityId = (await searchParams).opportunityId;
    const intelligenceAvailable = await isBusinessIntelligenceAvailableForWorkspace(
      context.database,
      context.workspaceId,
    );
    const { data: connections, error } = await context.database
      .from("social_connections")
      .select("provider,status")
      .eq("workspace_id", context.workspaceId)
      .eq("status", "ACTIVE")
      .in("provider", unifiedProviders);
    if (error) throw error;
    const activeProviders = Array.from(
      new Set((connections ?? []).map((connection) => connection.provider)),
    ).filter((provider): provider is (typeof unifiedProviders)[number] =>
      unifiedProviders.includes(provider as (typeof unifiedProviders)[number]),
    );
    const { data: opportunity } = opportunityId && context.brand && intelligenceAvailable
      ? await context.database
          .from("opportunities")
          .select("title,summary,metadata")
          .eq("id", opportunityId)
          .eq("brand_id", context.brand.id)
          .in("status", ["NEW", "VIEWED"])
          .gt("expires_at", new Date().toISOString())
          .maybeSingle()
      : { data: null };
    const metadata = (opportunity?.metadata ?? {}) as {
      audience?: string | null;
      recommendedFormats?: string[];
      reasons?: Array<{ label?: string }>;
      supports?: Array<{ label?: string }>;
    };
    const canonicalOffer = [
      opportunity?.summary,
      metadata.supports?.length
        ? `Verified support: ${metadata.supports.map((support) => support.label).filter(Boolean).join("; ")}`
        : "",
      metadata.reasons?.length
        ? `Why now: ${metadata.reasons.map((reason) => reason.label).filter(Boolean).join("; ")}`
        : "",
    ].filter(Boolean).join("\n");
    const channelForFormat: Record<string, (typeof unifiedProviders)[number]> = {
      INSTAGRAM_POST: "INSTAGRAM", STORY: "INSTAGRAM", FACEBOOK: "FACEBOOK",
      LINKEDIN: "LINKEDIN", X: "TWITTER", REEL: "TIKTOK",
    };
    const suggestedChannels = Array.from(new Set(
      (metadata.recommendedFormats ?? [])
        .map((format) => channelForFormat[format])
        .filter((provider): provider is (typeof unifiedProviders)[number] => Boolean(provider)),
    ));
    return (
      <div className="mx-auto max-w-5xl">
        <p className="eyebrow mb-3">New campaign</p>
        <h1 className="text-4xl font-semibold tracking-[-.05em]">
          Turn a clear goal into a channel-ready strategy.
        </h1>
        <p className="mt-3 max-w-2xl text-[#6c6962]">
          We&apos;ll tailor the plan to each selected channel and show the
          publishing limits before anything is created.
        </p>
        <div className="mt-8">
          <CampaignCreationForm
            activeProviders={activeProviders}
            initialBrief={opportunity ? {
              goal: opportunity.title,
              offer: canonicalOffer,
              audience: metadata.audience ?? undefined,
              channels: suggestedChannels,
              opportunityId: opportunityId,
            } : undefined}
          />
        </div>
      </div>
    );
  }
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="mx-auto max-w-4xl">
      <p className="eyebrow mb-3">Brief your campaign planner</p>
      <h1 className="text-4xl font-semibold tracking-[-.05em]">
        Plan the campaign before producing it.
      </h1>
      <Card className="mt-8 p-6 sm:p-9">
        <form action={createCampaign} className="grid gap-6">
          <FormField label="Campaign name" htmlFor="name">
            <Input id="name" name="name" required placeholder="Autumn launch" />
          </FormField>
          <FormField label="Objective" htmlFor="objective">
            <Input
              id="objective"
              name="objective"
              required
              placeholder="Generate qualified product trials"
            />
          </FormField>
          <FormField label="Offer or key message" htmlFor="offer">
            <Textarea id="offer" name="offer" />
          </FormField>
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="Start date" htmlFor="startDate">
              <Input
                id="startDate"
                name="startDate"
                type="date"
                defaultValue={today}
                required
              />
            </FormField>
            <FormField label="End date" htmlFor="endDate">
              <Input
                id="endDate"
                name="endDate"
                type="date"
                min={today}
                required
              />
            </FormField>
          </div>
          <fieldset>
            <legend className="text-sm font-semibold">Platforms</legend>
            <div className="mt-3 flex flex-wrap gap-3">
              {["instagram", "facebook", "linkedin", "tiktok"].map(
                (platform) => (
                  <label
                    key={platform}
                    className="rounded-full border border-[#d9d7d0] bg-white px-4 py-2 text-sm capitalize"
                  >
                    <input
                      className="mr-2"
                      type="checkbox"
                      name="platform"
                      value={platform}
                      defaultChecked={platform === "instagram"}
                    />
                    {platform}
                  </label>
                ),
              )}
            </div>
          </fieldset>
          <FormField label="Campaign size" htmlFor="size">
            <select
              id="size"
              name="size"
              defaultValue="7"
              className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4"
            >
              <option value="3">Quick · 3 pieces</option>
              <option value="7">Standard · 7 pieces</option>
              <option value="14">Full · 14 pieces</option>
            </select>
          </FormField>
          <FormField label="Additional instructions" htmlFor="instructions">
            <Textarea id="instructions" name="instructions" />
          </FormField>
          <Button type="submit" size="lg" className="w-fit">
            Create campaign plan
          </Button>
        </form>
      </Card>
    </div>
  );
}
