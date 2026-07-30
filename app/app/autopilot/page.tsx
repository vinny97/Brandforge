import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Pause,
  Play,
  Settings2,
  Sparkles,
  Zap,
} from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  getPlanForBrand,
  getPlanHealth,
  isAutopilotSchemaUnavailable,
  providerLabels,
  type AutopilotProvider,
} from "@/lib/autopilot/plans";
import {
  createAutopilotDraft,
  generateAutopilotContentNow,
  setAutopilotPlanState,
} from "@/app/actions/autopilot";
import { Card } from "@/components/ui/card";
import { isUnifiedCampaignsDomainEnabled } from "@/lib/config/features";
import { getCampaignAutopilotForBrand } from "@/lib/autopilot/campaign-adapter";
import { CampaignControlCenter } from "@/components/autopilot/campaign-control-center";

export default async function AutopilotPage({
  searchParams,
}: {
  searchParams: Promise<{ brand?: string; plan?: string; activated?: string }>;
}) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership)
    return (
      <div className="mx-auto max-w-2xl py-12 text-center">
        <h1 className="text-4xl font-semibold">Set up your brand first.</h1>
        <Link
          href="/app/onboarding"
          className="mt-6 inline-flex font-semibold text-[#75479a]"
        >
          Complete brand setup <ArrowRight size={16} className="ml-1" />
        </Link>
      </div>
    );
  const params = await searchParams;
  const admin = createSupabaseAdminClient();
  let brandId = params.brand;
  if (!brandId && params.plan) {
    const { data: selectedPlan, error: selectedPlanError } = await admin
      .from("autopilot_plans")
      .select("brand_id,workspace_id")
      .eq("id", params.plan)
      .maybeSingle();
    if (selectedPlanError && !isAutopilotSchemaUnavailable(selectedPlanError))
      throw selectedPlanError;
    if (selectedPlan && selectedPlan.workspace_id === membership.workspace_id)
      brandId = selectedPlan.brand_id;
  }
  const { data: brands, error: brandError } = await admin
    .from("brands")
    .select("id,name,onboarding_status")
    .eq("workspace_id", membership.workspace_id)
    .in("onboarding_status", ["REVIEW_REQUIRED", "COMPLETE"])
    .order("updated_at", { ascending: false });
  if (brandError) throw brandError;
  const selectedBrand =
    (brands ?? []).find((brand) => brand.id === brandId) ?? brands?.[0] ?? null;
  if (!selectedBrand)
    return (
      <div className="mx-auto max-w-2xl py-12 text-center">
        <h1 className="text-4xl font-semibold">Set up your brand first.</h1>
        <p className="mt-3 text-[#6c6962]">
          BrandForge needs a completed brand profile before it can run
          Autopilot.
        </p>
        <Link
          href="/app/onboarding"
          className="mt-6 inline-flex font-semibold text-[#75479a]"
        >
          Complete brand setup
        </Link>
      </div>
    );
  await requireWorkspaceAccess(user.id, membership.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
    "VIEWER",
  ]);
  if (isUnifiedCampaignsDomainEnabled()) {
    const campaignModel = await getCampaignAutopilotForBrand(selectedBrand.id);
    if (campaignModel)
      return (
        <CampaignControlCenter
          brandName={selectedBrand.name}
          model={campaignModel}
        />
      );
  }
  const plan = await getPlanForBrand(selectedBrand.id);
  if (!plan || plan.state === "DRAFT")
    return (
      <div className="mx-auto max-w-3xl py-8 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#fff0eb] text-[#ff5c35]">
          <Zap />
        </span>
        <h1 className="mt-5 text-4xl font-semibold tracking-[-.055em]">
          Turn on Autopilot
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[#6c6962]">
          BrandForge will find opportunities, create branded content, adapt it
          for your platforms and keep your plan moving.
        </p>
        <Card className="mt-8 p-7 text-left">
          <ul className="grid gap-3 text-sm text-[#4d4952]">
            <li>✓ Find content opportunities</li>
            <li>✓ Create branded content</li>
            <li>✓ Adapt it for every platform</li>
            <li>✓ Schedule your posts</li>
          </ul>
          <form action={createAutopilotDraft.bind(null, selectedBrand.id)}>
            <button className="mt-7 inline-flex h-12 items-center gap-2 rounded-full bg-[#201f29] px-6 font-semibold text-white">
              Set up Autopilot <ArrowRight size={17} />
            </button>
          </form>
        </Card>
      </div>
    );
  const health = await getPlanHealth(plan);
  const selectedPlatforms = plan.platforms as Array<{
    provider: AutopilotProvider;
    social_connections: { status?: string; account_name?: string } | null;
  }>;
  return (
    <div className="mx-auto max-w-5xl pb-14">
      {params.activated && (
        <p
          role="status"
          className="mb-6 rounded-xl bg-[#eaf7ee] px-4 py-3 text-sm font-semibold text-[#2f7046]"
        >
          🎉 Autopilot is active. We&apos;re preparing your first content.
        </p>
      )}
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#9161b0]">
            Content engine
          </p>
          <h1 className="mt-2 text-5xl font-semibold tracking-[-.06em]">
            Autopilot
          </h1>
          <p className="mt-3 text-sm leading-6 text-[#6c6962]">
            Your Weekly Plan is active for {selectedBrand.name}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {plan.state === "ACTIVE" ? (
            <form action={setAutopilotPlanState.bind(null, plan.id, "PAUSED")}>
              <button className="inline-flex h-11 items-center gap-2 rounded-full border border-[#dedbe4] bg-white px-4 text-sm font-semibold">
                <Pause size={16} /> Pause
              </button>
            </form>
          ) : (
            <form action={setAutopilotPlanState.bind(null, plan.id, "ACTIVE")}>
              <button className="inline-flex h-11 items-center gap-2 rounded-full border border-[#dedbe4] bg-white px-4 text-sm font-semibold">
                <Play size={16} /> Resume
              </button>
            </form>
          )}
          <form action={generateAutopilotContentNow.bind(null, plan.id)}>
            <button
              disabled={plan.state !== "ACTIVE"}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[#201f29] px-5 text-sm font-semibold text-white disabled:opacity-40"
            >
              <Sparkles size={16} /> Generate now
            </button>
          </form>
          <Link
            href={`/app/autopilot/edit?plan=${plan.id}`}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-[#dedbe4] bg-white px-4 text-sm font-semibold"
          >
            <Settings2 size={16} /> Edit Weekly Plan
          </Link>
        </div>
      </div>
      <Card className="mt-8 overflow-hidden">
        <div className="bg-gradient-to-r from-[#24212c] to-[#593f6c] px-6 py-7 text-white">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[.16em] text-[#e0b7fa]">
                Autopilot
              </p>
              <h2 className="mt-2 text-3xl font-semibold">{health.status}</h2>
              <p className="mt-2 text-sm text-white/75">{health.detail}</p>
            </div>
            <span
              className={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-bold ${plan.state === "ACTIVE" ? "bg-[#eaf7ee] text-[#2f7046]" : "bg-white/15 text-white"}`}
            >
              <span className="size-2 rounded-full bg-current" />
              {plan.state === "ACTIVE" ? "Active" : "Paused"}
            </span>
          </div>
        </div>
        <div className="grid gap-px bg-[#e8e5eb] md:grid-cols-3">
          <div className="bg-white p-5">
            <p className="text-xs font-bold uppercase tracking-[.12em] text-[#8a8490]">
              Weekly Plan
            </p>
            <p className="mt-2 text-lg font-semibold">
              {plan.posts_per_week === 3
                ? "Light"
                : plan.posts_per_week === 5
                  ? "Growth"
                  : plan.posts_per_week === 7
                    ? "Daily"
                    : "Custom"}
            </p>
            <p className="mt-1 text-sm text-[#6c6962]">
              {plan.posts_per_week} posts/week ·{" "}
              {plan.approval_required
                ? "Approval required"
                : "Automatic where available"}
            </p>
          </div>
          <div className="bg-white p-5">
            <p className="text-xs font-bold uppercase tracking-[.12em] text-[#8a8490]">
              Platforms
            </p>
            <p className="mt-2 text-lg font-semibold">
              {selectedPlatforms
                .map((item) => providerLabels[item.provider])
                .join(", ")}
            </p>
            <p className="mt-1 text-sm text-[#6c6962]">
              {health.disconnected.length
                ? `${health.disconnected.length} need attention`
                : "All selected accounts connected"}
            </p>
          </div>
          <div className="bg-white p-5">
            <p className="text-xs font-bold uppercase tracking-[.12em] text-[#8a8490]">
              Next up
            </p>
            <p className="mt-2 text-lg font-semibold">
              {health.nextPublish?.scheduled_for
                ? new Intl.DateTimeFormat("en-GB", {
                    weekday: "long",
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: plan.timezone,
                  }).format(new Date(health.nextPublish.scheduled_for))
                : "Preparing content"}
            </p>
            <p className="mt-1 text-sm text-[#6c6962]">
              {health.approvals} post{health.approvals === 1 ? "" : "s"} waiting
              for approval
            </p>
          </div>
        </div>
      </Card>
      <section className="mt-9">
        <div className="flex items-center gap-2">
          <Clock3 size={18} className="text-[#75479a]" />
          <h2 className="text-xl font-semibold">Activity</h2>
        </div>
        <div className="mt-4 divide-y divide-[#e7e3e9] overflow-hidden rounded-2xl border border-[#e7e3e9] bg-white">
          {plan.activity.length ? (
            plan.activity.map(
              (event: { id: string; message: string; created_at: string }) => (
                <div
                  key={event.id}
                  className="flex items-center justify-between gap-5 px-5 py-4"
                >
                  <div className="flex items-center gap-3">
                    <CheckCircle2
                      size={17}
                      className="shrink-0 text-[#36a661]"
                    />
                    <p className="text-sm font-medium">{event.message}</p>
                  </div>
                  <time
                    dateTime={event.created_at}
                    className="shrink-0 text-xs text-[#777382]"
                  >
                    {new Intl.DateTimeFormat("en-GB", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: plan.timezone,
                    }).format(new Date(event.created_at))}
                  </time>
                </div>
              ),
            )
          ) : (
            <p className="px-5 py-8 text-center text-sm text-[#777382]">
              Your Autopilot activity will appear here.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
