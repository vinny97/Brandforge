import { WeeklyReviewSummary } from "@/components/mission-control/weekly-review-summary";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { resolvePostAuthDestinationForUser } from "@/lib/onboarding/destination";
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

  return (
    <div className="mx-auto max-w-[1360px] pb-16 lg:pb-6">
      <Suspense fallback={<DashboardSectionSkeleton className="min-h-20" />}>
        <DashboardHero workspaceId={workspaceId} name={displayName} />
      </Suspense>

      <Suspense fallback={null}>
        <WeeklyReviewSummary workspaceId={workspaceId} />
      </Suspense>
      {query.welcome === "ready" && (
        <Card className="mt-4 border-[#cfe6d4] bg-[#f4fbf5] p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[.12em] text-[#2f7046]">
                Workspace ready
              </p>
              <h2 className="mt-0.5 text-base font-semibold tracking-[-.02em] text-[#1c2b21]">
                Your BrandForge workspace is ready.
              </h2>
              <p className="mt-1 max-w-2xl text-xs leading-5 text-[#526758]">
                Your confirmed business profile is live. Connect a social account, review assets, or create your first post.
                {query.prepared === "1"
                  ? " Optional discoveries stay proposed until you review them."
                  : ""}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[#245937]">
              <Link href="/app/settings" className="hover:underline">
                Connect accounts
              </Link>
              <Link href="/app/brand/assets" className="hover:underline">
                Review assets
              </Link>
              <QuickCreateTrigger
                context={{ workspaceId, source: "HOME" }}
                fallbackHref="/app/create"
                className="rounded-lg bg-[#205934] px-3 py-1.5 text-white hover:bg-[#194729]"
              >
                Create first post
              </QuickCreateTrigger>
            </div>
          </div>
        </Card>
      )}

      <div className="mt-5 grid gap-6 xl:grid-cols-[minmax(0,1.85fr)_minmax(290px,.85fr)]">
        <div className="min-w-0 space-y-5">
          <Suspense fallback={null}>
            <ActivationHomeStrip workspaceId={workspaceId} />
          </Suspense>

          <Suspense fallback={null}>
            <DashboardPreviewSummary workspaceId={workspaceId} />
          </Suspense>

          <Suspense
            fallback={<DashboardSectionSkeleton className="min-h-36" />}
          >
            <DashboardCreatePrompt workspaceId={workspaceId} />
          </Suspense>

          <Suspense
            fallback={<DashboardSectionSkeleton className="min-h-28" />}
          >
            <PublishingTimeline workspaceId={workspaceId} />
          </Suspense>

          <Suspense
            fallback={<DashboardSectionSkeleton className="min-h-48" />}
          >
            <BrandIdeas workspaceId={workspaceId} />
          </Suspense>

          <Suspense
            fallback={<DashboardSectionSkeleton className="min-h-48" />}
          >
            <UpcomingPosts workspaceId={workspaceId} />
          </Suspense>

          <Suspense
            fallback={<DashboardSectionSkeleton className="min-h-48" />}
          >
            <ContentOpportunities workspaceId={workspaceId} />
          </Suspense>
        </div>

        <aside className="min-w-0 space-y-4">
          <Suspense
            fallback={<DashboardSectionSkeleton className="min-h-36" />}
          >
            <NeedsAttention workspaceId={workspaceId} />
          </Suspense>
          <Suspense
            fallback={<DashboardSectionSkeleton className="min-h-36" />}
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
