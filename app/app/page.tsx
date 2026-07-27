import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import {
  AutopilotSummary,
  ContentOpportunities,
  DashboardHero,
  DashboardSectionSkeleton,
  NeedsAttention,
  PublishingTimeline,
  QuickActions,
  StickyGenerateAction,
  UpcomingPosts,
} from "@/components/mission-control/mission-control";

export default async function AppHome() {
  const user = await requireUser();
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

  const displayName =
    typeof user.user_metadata?.display_name === "string"
      ? user.user_metadata.display_name
      : user.email?.split("@")[0];
  const workspaceId = membership.workspace_id;

  return (
    <div className="mx-auto max-w-[1440px] pb-16 lg:pb-0">
      <Suspense fallback={<DashboardSectionSkeleton className="min-h-64" />}>
        <DashboardHero workspaceId={workspaceId} name={displayName} />
      </Suspense>

      <Suspense
        fallback={<DashboardSectionSkeleton className="mt-6 min-h-48" />}
      >
        <PublishingTimeline workspaceId={workspaceId} />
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
          <QuickActions />
        </aside>
      </div>
      <StickyGenerateAction />
    </div>
  );
}
