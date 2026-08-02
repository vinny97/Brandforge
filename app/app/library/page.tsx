/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import {
  CalendarPlus,
  ExternalLink,
  LoaderCircle,
  Plus,
  Send,
  TriangleAlert,
} from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  listWorkspacePosts,
  type WorkspacePost,
} from "@/lib/content/post-query";
import {
  formatInTimeZone,
  type SocialPostStatus,
} from "@/lib/content/scheduling";
import { PostStatus } from "@/components/brandforge/post-status";
import {
  approvePost,
  cancelPost,
  publishPostNow,
  rejectPost,
} from "@/app/actions/posts";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { GenerationRefresh } from "@/components/brandforge/generation-refresh";
import { CampaignContext } from "@/components/campaigns/campaign-context";
import { QuickCreateTrigger } from "@/components/quick-create/quick-create-trigger";
import { createCreativeEditorLaunchHref } from "@/lib/creative-editor/launch-context";

const filters: Array<{
  label: string;
  value: string;
  statuses?: SocialPostStatus[];
}> = [
  { label: "All", value: "all" },
  { label: "Needs approval", value: "approval", statuses: ["NEEDS_APPROVAL"] },
  { label: "Drafts", value: "drafts", statuses: ["DRAFT", "APPROVED"] },
  {
    label: "Scheduled",
    value: "scheduled",
    statuses: ["SCHEDULED", "PUBLISHING"],
  },
  { label: "Published", value: "published", statuses: ["PUBLISHED"] },
];

const providerLabels: Record<string, string> = {
  INSTAGRAM: "Instagram",
  FACEBOOK: "Facebook",
  LINKEDIN: "LinkedIn",
  TWITTER: "X",
  TIKTOK: "TikTok",
  YOUTUBE: "YouTube",
};

function isPostGenerating(post: WorkspacePost) {
  return (
    !post.imageUrl &&
    (["QUEUED", "PROCESSING"].includes(post.generationStatus ?? "") ||
      ["QUEUED", "PLANNING", "GENERATING_IMAGE", "RENDERING"].includes(
        post.projectStatus,
      ))
  );
}

export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  const activeFilter = (await searchParams).status ?? "all";
  const { data: settings } = membership
    ? await createSupabaseAdminClient()
        .from("workspace_settings")
        .select("timezone")
        .eq("workspace_id", membership.workspace_id)
        .maybeSingle()
    : { data: null };
  const timezone = settings?.timezone ?? "Europe/London";
  const allPosts = membership
    ? await listWorkspacePosts(membership.workspace_id)
    : [];
  const statusFilter = filters.find(
    (filter) => filter.value === activeFilter,
  )?.statuses;
  const posts = statusFilter
    ? allPosts.filter((post) => statusFilter.includes(post.status))
    : allPosts;
  const hasActiveGeneration = posts.some(isPostGenerating);
  return (
    <div>
      <GenerationRefresh active={hasActiveGeneration} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {filters.map((filter) => {
            const count = filter.statuses
              ? allPosts.filter((post) =>
                  filter.statuses!.includes(post.status),
                ).length
              : allPosts.length;
            return (
              <Link
                key={filter.value}
                href={`/app/library?status=${filter.value}`}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${activeFilter === filter.value ? "bg-[#171716] text-white" : "border border-[#d9d7d0] bg-white text-[#5f5b54]"}`}
              >
                {filter.label} <span className="ml-1 opacity-60">{count}</span>
              </Link>
            );
          })}
        </div>
        {membership && (
          <QuickCreateTrigger
            context={{
              workspaceId: membership.workspace_id,
              source: "POSTS",
            }}
            fallbackHref="/app/create"
            className="inline-flex h-11 items-center gap-2 rounded-full bg-[#171716] px-5 text-sm font-semibold text-white"
          >
            <Plus size={17} /> Create post
          </QuickCreateTrigger>
        )}
      </div>
      <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {posts.map((post) => (
          <Card key={post.id} className="group overflow-hidden">
            <Link
              href={`/app/projects/${post.project_id}`}
              className="block overflow-hidden bg-[#e7e4dc]"
            >
              {post.imageUrl ? (
                post.mediaType === "VIDEO" ? (
                  <video
                    className="aspect-square w-full object-cover transition duration-500 group-hover:scale-[1.015]"
                    src={post.imageUrl}
                    muted
                    playsInline
                    preload="metadata"
                    aria-label={post.headline}
                  />
                ) : (
                  <img
                    className="aspect-square w-full object-cover transition duration-500 group-hover:scale-[1.015]"
                    src={post.imageUrl}
                    alt={post.headline}
                  />
                )
              ) : (
                <div className="grid aspect-square place-items-center px-8 text-center">
                  {isPostGenerating(post) ? (
                    <div>
                      <LoaderCircle className="mx-auto animate-spin text-[#8e55ba]" />
                      <p className="mt-4 text-sm font-semibold text-[#4f4955]">
                        Generating image
                      </p>
                      <p className="mt-1 text-xs leading-5 text-[#817a86]">
                        BrandForge is creating and rendering this post.
                      </p>
                    </div>
                  ) : post.generationStatus === "FAILED" ||
                    post.projectStatus === "FAILED" ? (
                    <div>
                      <TriangleAlert className="mx-auto text-[#b14a32]" />
                      <p className="mt-4 text-sm font-semibold text-[#7f3524]">
                        Image generation failed
                      </p>
                      <p className="mt-1 text-xs leading-5 text-[#8b655c]">
                        {post.generationError ||
                          "Open the post to retry generation."}
                      </p>
                    </div>
                  ) : (
                    <p className="text-sm text-[#77736b]">
                      Preview unavailable
                    </p>
                  )}
                </div>
              )}
            </Link>
            <div className="p-5">
              <div className="flex items-center justify-between gap-3">
                {isPostGenerating(post) ? (
                  <span className="rounded-full bg-[#f1e8f8] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#6f3f91]">
                    Generating
                  </span>
                ) : (
                  <PostStatus status={post.status} />
                )}
                <span className="text-xs text-[#77736b]">
                  {providerLabels[post.provider] ?? post.provider}
                </span>
              </div>
              <CampaignContext
                campaignId={post.campaign_id}
                campaignName={post.campaignName}
                campaignStatus={post.campaignStatus}
                className="mt-3"
              />
              <Link
                href={`/app/projects/${post.project_id}`}
                className="mt-4 block"
              >
                <h2 className="font-semibold">{post.title}</h2>
                <p className="mt-1 text-xs text-[#77736b]">{post.brandName}</p>
                <p className="mt-3 line-clamp-2 text-sm leading-6 text-[#5f5b54]">
                  {post.caption}
                </p>
              </Link>
              {post.scheduled_for && (
                <p className="mt-4 flex items-center gap-2 text-xs font-semibold text-[#5f5b54]">
                  <CalendarPlus size={14} />{" "}
                  {formatInTimeZone(post.scheduled_for, timezone, {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              )}
              {post.failure_reason && (
                <p className="mt-4 rounded-xl bg-[#fff1ed] p-3 text-xs leading-5 text-[#96351f]">
                  {post.failure_reason}
                </p>
              )}
              <div className="mt-5 flex flex-wrap gap-2 border-t border-[#e5e2da] pt-4">
                <Link
                  href={createCreativeEditorLaunchHref({
                    source:
                      post.status === "NEEDS_APPROVAL" ? "APPROVAL" : "LIBRARY",
                    projectId: post.project_id,
                    creativeVersionId: post.version_id,
                    ...(post.status === "NEEDS_APPROVAL"
                      ? { postId: post.id }
                      : {}),
                    returnPath: "/app/library",
                  })}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#d9d7d0] px-3 text-xs font-semibold"
                >
                  Edit design
                </Link>
                {post.imageUrl && post.status === "NEEDS_APPROVAL" && (
                  <>
                    <form action={approvePost.bind(null, post.id)}>
                      <Button type="submit" size="sm">
                        Approve
                      </Button>
                    </form>
                    {post.campaign_id && (
                      <form action={rejectPost.bind(null, post.id)}>
                        <Button type="submit" size="sm" variant="outline">
                          Reject
                        </Button>
                      </form>
                    )}
                  </>
                )}
                {post.imageUrl &&
                  !["PUBLISHING", "PUBLISHED", "CANCELLED"].includes(
                    post.status,
                  ) && (
                    <Link
                      href={`/app/projects/${post.project_id}#publishing`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#d9d7d0] px-3 text-xs font-semibold"
                    >
                      <CalendarPlus size={14} /> Schedule
                    </Link>
                  )}
                {post.imageUrl &&
                  ["APPROVED", "SCHEDULED", "FAILED"].includes(post.status) && (
                    <form action={publishPostNow.bind(null, post.id)}>
                      <Button type="submit" size="sm" variant="outline">
                        <Send size={14} /> Publish now
                      </Button>
                    </form>
                  )}
                {post.external_permalink && (
                  <a
                    href={post.external_permalink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#d9d7d0] px-3 text-xs font-semibold"
                  >
                    View live <ExternalLink size={13} />
                  </a>
                )}
                {!["PUBLISHING", "PUBLISHED", "CANCELLED"].includes(
                  post.status,
                ) && (
                  <form
                    action={cancelPost.bind(null, post.id)}
                    className="ml-auto"
                  >
                    <button
                      className="px-2 py-2 text-xs font-semibold text-[#8b4434]"
                      type="submit"
                    >
                      Cancel
                    </button>
                  </form>
                )}
              </div>
            </div>
          </Card>
        ))}
        {!posts.length && (
          <Card className="p-12 text-center sm:col-span-2 xl:col-span-3">
            <h2 className="text-2xl font-semibold tracking-[-.04em]">
              Nothing in this view yet.
            </h2>
            <p className="mt-2 text-[#6c6962]">
              Create a post or choose another filter.
            </p>
            <Link
              href="/app/create"
              className="mt-6 inline-flex rounded-full bg-[#171716] px-6 py-3 font-semibold text-white"
            >
              Create a post
            </Link>
          </Card>
        )}
      </div>
    </div>
  );
}
