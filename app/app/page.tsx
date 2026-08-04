import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { resolvePostAuthDestinationForUser } from "@/lib/onboarding/destination";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getActivePlanForWorkspace } from "@/lib/autopilot/plans";
import { getActiveCampaignAutopilotForWorkspace } from "@/lib/autopilot/campaign-adapter";
import { isUnifiedCampaignsDomainEnabled } from "@/lib/config/features";
import {
  AutopilotSummary,
  BrandIdeas,
  ContentOpportunities,
  DashboardCreatePrompt,
  DashboardHero,
  DashboardSectionSkeleton,
  NeedsAttention,
  PublishingTimeline,
  QuickActions,
  StickyGenerateAction,
  UpcomingPosts,
} from "@/components/mission-control/mission-control";
import { QuickCreateTrigger } from "@/components/quick-create/quick-create-trigger";
import { BusinessUpdateForm } from "@/components/mission-control/business-update-form";
import { Card } from "@/components/ui/card";
import { DashboardPreviewSummary } from "@/components/onboarding/dashboard-preview-summary";
import { ActivationHomeStrip } from "@/components/onboarding/activation-home-strip";

export default async function AppHome({
  searchParams,
}: {
  searchParams: Promise<{
    businessUpdate?: string;
    welcome?: string;
    prepared?: string;
  }>;
}) {
  const user = await requireUser();
  const query = await searchParams;
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) {
    return (
      <div className="mx-auto max-w-2xl py-12">
        <p className="eyebrow mb-3">Welcome to BrandForge</p>
        <h1 className="text-5xl font-semibold tracking-[-.06em]">
          First, teach us the business.
        </h1>
        <p className="mt-4 text-lg leading-8 text-[#6c6962]">
          Create a workspace and brand profile so every future post starts with
          the right context.
        </p>
        <Link
          href="/app/onboarding"
          className="mt-8 inline-flex h-13 items-center gap-2 rounded-full bg-[#ff5c35] px-7 font-semibold text-white"
        >
          Start brand setup <ArrowRight size={18} />
        </Link>
      </div>
    );
  }

  const onboardingDestination = await resolvePostAuthDestinationForUser({
    userId: user.id,
    requestedPath: "/app",
  });
  if (onboardingDestination !== "/app") redirect(onboardingDestination);

  const displayName =
    typeof user.user_metadata?.display_name === "string"
      ? user.user_metadata.display_name
      : user.email?.split("@")[0];
  const workspaceId = membership.workspace_id;
  const activePlan = isUnifiedCampaignsDomainEnabled()
    ? await getActiveCampaignAutopilotForWorkspace(workspaceId)
    : await getActivePlanForWorkspace(workspaceId);

  return (
    <div className="mx-auto max-w-[1440px] pb-16 lg:pb-0">
      <Suspense fallback={<DashboardSectionSkeleton className="min-h-64" />}>
        <DashboardHero workspaceId={workspaceId} name={displayName} />
      </Suspense>

      {query.welcome === "ready" && (
        <Card className="mt-6 border-[#cfe6d4] bg-[#f4fbf5] p-6 sm:p-7">
          <p className="eyebrow text-[#2f7046]">Workspace ready</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-[-.05em]">
            Your BrandForge workspace is ready.
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#526758]">
            Your confirmed business profile is now available across BrandForge.
            Start with a connected account, approved media, or a first post—your
            workspace is prepared rather than empty.
          </p>
          <div className="mt-5 flex flex-wrap gap-3 text-sm font-semibold">
            <Link href="/app/settings">Connect social accounts</Link>
            <Link href="/app/brand/assets">Review assets</Link>
            <QuickCreateTrigger
              context={{ workspaceId, source: "HOME" }}
              fallbackHref="/app/create"
            >
              Create your first post
            </QuickCreateTrigger>
          </div>
          {query.prepared === "1" && (
            <p className="mt-5 text-xs font-medium text-[#526758]">
              More optional discoveries will stay proposed until you review
              them.
            </p>
          )}
        </Card>
      )}

      <Suspense fallback={null}>
        <ActivationHomeStrip workspaceId={workspaceId} />
      </Suspense>

      <Suspense fallback={null}>
        <DashboardPreviewSummary workspaceId={workspaceId} />
      </Suspense>

      <Suspense
        fallback={<DashboardSectionSkeleton className="mt-6 min-h-64" />}
      >
        <DashboardCreatePrompt workspaceId={workspaceId} />
      </Suspense>

      {!activePlan && (
        <section className="mt-6 rounded-[28px] border border-[#e5d9ee] bg-gradient-to-br from-[#fff8f5] to-[#f5edfb] p-7 sm:p-9">
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#9161b0]">
            Your marketing, handled
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-.05em]">
            🚀 Turn on Autopilot
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#625d68]">
            BrandForge finds content opportunities, creates branded content,
            adapts it for your platforms and keeps your publishing plan moving.
          </p>
          <Link
            href="/app/autopilot"
            className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-[#201f29] px-5 text-sm font-semibold text-white"
          >
            Set up Autopilot <ArrowRight size={16} />
          </Link>
        </section>
      )}

      <Suspense
        fallback={<DashboardSectionSkeleton className="mt-6 min-h-48" />}
      >
        <PublishingTimeline workspaceId={workspaceId} />
      </Suspense>

      <Suspense
        fallback={<DashboardSectionSkeleton className="mt-9 min-h-64" />}
      >
        <BrandIdeas workspaceId={workspaceId} />
      </Suspense>

      <div className="mt-9 grid gap-8 xl:grid-cols-[minmax(0,1.85fr)_minmax(300px,.9fr)]">
        <div className="min-w-0">
          <Suspense
            fallback={<DashboardSectionSkeleton className="min-h-72" />}
          >
            <ContentOpportunities workspaceId={workspaceId} />
          </Suspense>
          <Suspense
            fallback={<DashboardSectionSkeleton className="mt-9 min-h-72" />}
          >
            <UpcomingPosts workspaceId={workspaceId} />
          </Suspense>
        </div>

        <aside className="min-w-0">
          <Suspense
            fallback={<DashboardSectionSkeleton className="min-h-48" />}
          >
            <NeedsAttention workspaceId={workspaceId} />
          </Suspense>
          <Suspense
            fallback={<DashboardSectionSkeleton className="mt-6 min-h-56" />}
          >
            <AutopilotSummary workspaceId={workspaceId} />
          </Suspense>
          <BusinessUpdateForm saved={query.businessUpdate === "saved"} />
          <QuickActions />
        </aside>
      </div>
      <StickyGenerateAction />
    </div>
  );
}
