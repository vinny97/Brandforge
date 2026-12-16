/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Camera,
  Check,
  CircleAlert,
  ImagePlus,
  Lightbulb,
  Plus,
  Sparkles,
  Zap,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PostStatus } from "@/components/brandforge/post-status";
import { approvePost } from "@/app/actions/posts";
import { OpportunityActions } from "@/components/opportunities/opportunity-actions";
import {
  formatSupport,
  recommendedConnectedChannels,
  suggestedOpportunityPostingTime,
} from "@/lib/opportunities/presentation";
import {
  getActiveSocialConnections,
  getContentOpportunities,
  getMissionPosts,
  getMissionSettings,
  heroPriority,
  nextAutopilotSlot,
  platformLabel,
  postDateKey,
  relativeDayLabel,
  timelineDateKeys,
  timelineStatus,
  type TimelineStatus,
} from "@/lib/dashboard/mission-control";
import { getDashboardBrandIdeas } from "@/lib/dashboard/brand-ideas";
import { DashboardPromptComposer } from "@/components/mission-control/dashboard-prompt-composer";
import { QuickCreateTrigger } from "@/components/quick-create/quick-create-trigger";
import { formatInTimeZone } from "@/lib/content/scheduling";
import {
  getActivePlanForWorkspace,
  getPlanForBrand,
  getPlanHealth,
} from "@/lib/autopilot/plans";

const plannedStatuses = ["NEEDS_APPROVAL", "SCHEDULED", "PUBLISHING"];

function upcomingPosts(posts: Awaited<ReturnType<typeof getMissionPosts>>) {
  const now = Date.now();
  return posts
    .filter(
      (post) =>
        post.scheduled_for &&
        new Date(post.scheduled_for).getTime() >= now &&
        plannedStatuses.includes(post.status),
    )
    .sort(
      (left, right) =>
        new Date(left.scheduled_for!).getTime() -
        new Date(right.scheduled_for!).getTime(),
    );
}

function greetingFor(name?: string) {
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  return `${greeting}${name ? ` ${name}` : ""}`;
}

export async function DashboardHero({
  workspaceId,
  name,
}: {
  workspaceId: string;
  name?: string;
}) {
  const [posts, settings, socialConnections] = await Promise.all([
    getMissionPosts(workspaceId),
    getMissionSettings(workspaceId),
    getActiveSocialConnections(workspaceId),
  ]);
  const approvals = posts.filter((post) => post.status === "NEEDS_APPROVAL");
  const nextPost = upcomingPosts(posts)[0];
  const priorityKind = heroPriority({
    approvals: approvals.length,
    hasConnectedSocialAccount: socialConnections.length > 0,
    hasScheduledPost: Boolean(nextPost),
    hasContent: posts.length > 0,
  });
  const priority = {
    approval: {
      detail: `${approvals.length} post${approvals.length === 1 ? " is" : "s are"} waiting for approval.`,
      action: "Review posts",
      href: "/app/library?status=approval",
    },
    connection: {
      detail:
        "Connect the social account you want BrandForge to create for. You can start with just one.",
      action: "Choose a social account",
      href: "/app/settings",
    },
    schedule: {
      detail:
        "Your publishing calendar is clear. Create content to keep your audience engaged.",
      action: "Generate content",
      href: "/app/create",
    },
    queue: {
      detail: "Your content queue is empty. Start with a post for this week.",
      action: "Generate content",
      href: "/app/create",
    },
    healthy: {
      detail: nextPost
        ? `Everything is running smoothly. Your next post publishes ${formatInTimeZone(nextPost.scheduled_for!, settings.timezone, { weekday: "long", hour: "2-digit", minute: "2-digit" })}.`
        : "Everything is running smoothly.",
      action: "Open calendar",
      href: "/app/calendar",
    },
  }[priorityKind];

  const statusBadge =
    approvals.length > 0
      ? {
          label: `${approvals.length} awaiting approval`,
          dot: "bg-[#d99022]",
          pill: "border-[#eedcb7] bg-[#fffaf0] text-[#8a5708]",
        }
      : socialConnections.length === 0
        ? {
            label: "No channel connected",
            dot: "bg-[#c4c0b7]",
            pill: "border-[#e4e1d9] bg-white text-[#625e57]",
          }
        : nextPost
          ? {
              label: "Schedule active",
              dot: "bg-[#3d8a55]",
              pill: "border-[#cfe6d4] bg-[#f4fbf5] text-[#2c7041]",
            }
          : {
              label: "Queue empty",
              dot: "bg-[#c4c0b7]",
              pill: "border-[#e4e1d9] bg-white text-[#625e57]",
            };

  return (
    <header className="flex flex-col justify-between gap-3 border-b border-[#e8e5dd] pb-4 sm:flex-row sm:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-lg font-semibold tracking-[-.02em] text-[#1c1b18] sm:text-xl">
            {greetingFor(name)}
          </h1>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tabular-nums ${statusBadge.pill}`}
          >
            <span className={`size-1.5 rounded-full ${statusBadge.dot}`} />
            {statusBadge.label}
          </span>
        </div>
        <p className="mt-1 text-sm text-[#6d6961]">{priority.detail}</p>
      </div>
      <Link
        href={priority.href}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 self-start rounded-lg bg-[#181816] px-3.5 text-xs font-semibold text-white transition hover:bg-[#2f2e29] sm:self-auto"
      >
        {priority.action} <ArrowRight size={14} />
      </Link>
    </header>
  );
}

const timelineStyles: Record<
  TimelineStatus,
  { label: string; dot: string; pill: string }
> = {
  published: {
    label: "Published",
    dot: "bg-[#3d8a55]",
    pill: "bg-[#edf8f0] text-[#2c7041]",
  },
  scheduled: {
    label: "Scheduled",
    dot: "bg-[#5975c8]",
    pill: "bg-[#edf1ff] text-[#465a9d]",
  },
  approval: {
    label: "Approval needed",
    dot: "bg-[#d99022]",
    pill: "bg-[#fff3dc] text-[#96600c]",
  },
  empty: {
    label: "Empty",
    dot: "bg-[#c4c0b7]",
    pill: "bg-[#f1f0eb] text-[#77736b]",
  },
};

export async function PublishingTimeline({
  workspaceId,
}: {
  workspaceId: string;
}) {
  const [posts, settings] = await Promise.all([
    getMissionPosts(workspaceId),
    getMissionSettings(workspaceId),
  ]);
  const days = timelineDateKeys(settings.timezone).map((key) => {
    const dayPosts = posts.filter(
      (post) => postDateKey(post, settings.timezone) === key,
    );
    const status = timelineStatus(dayPosts);
    const lead = dayPosts.find((post) => {
      if (status === "published") return post.status === "PUBLISHED";
      if (status === "scheduled")
        return ["SCHEDULED", "PUBLISHING"].includes(post.status);
      return post.status === "NEEDS_APPROVAL";
    });
    return { key, status, lead };
  });

  return (
    <section aria-labelledby="publishing-timeline-heading">
      <div className="mb-2 flex items-center justify-between gap-4">
        <h2
          id="publishing-timeline-heading"
          className="text-sm font-semibold tracking-[-.01em] text-[#1c1b18]"
        >
          This week
        </h2>
        <Link
          href="/app/calendar"
          className="text-xs font-semibold text-[#625e57] hover:text-[#181816]"
        >
          Calendar <ArrowRight className="inline" size={13} />
        </Link>
      </div>
      <div className="overflow-x-auto pb-1">
        <div className="grid min-w-[600px] grid-cols-7 overflow-hidden rounded-xl border border-[#e4e1d9] bg-white">
          {days.map(({ key, status, lead }) => {
            const style = timelineStyles[status];
            return (
              <Link
                key={key}
                href="/app/calendar"
                className="group relative border-r border-[#ece9e2] px-3 py-2.5 last:border-r-0 transition hover:bg-[#faf9f6]"
                aria-label={`${relativeDayLabel(`${key}T12:00:00Z`, settings.timezone)}: ${style.label}${lead ? `, ${lead.title}` : ""}`}
              >
                <div className="flex items-baseline justify-between gap-1">
                  <p className="text-[10px] font-semibold uppercase tracking-[.1em] text-[#8a857d]">
                    {formatInTimeZone(`${key}T12:00:00Z`, settings.timezone, {
                      weekday: "short",
                    })}
                  </p>
                  <p className="text-xs font-semibold tabular-nums text-[#282722]">
                    {formatInTimeZone(`${key}T12:00:00Z`, settings.timezone, {
                      day: "numeric",
                    })}
                  </p>
                </div>
                <div className="mt-2.5 flex items-center gap-1.5">
                  <span
                    className={`size-1.5 shrink-0 rounded-full ${style.dot}`}
                  />
                  <span className="truncate text-[11px] font-medium text-[#66625a]">
                    {lead ? lead.title : style.label}
                  </span>
                </div>
                {lead && (
                  <div className="pointer-events-none absolute inset-x-1 top-full z-10 hidden rounded-lg border border-[#e1ddd5] bg-white p-2.5 text-xs shadow-[0_10px_24px_rgba(24,24,22,.1)] group-hover:block">
                    <p className="font-semibold text-[#25241f]">{lead.title}</p>
                    <p className="mt-0.5 capitalize text-[11px] text-[#716e66]">
                      {platformLabel(lead)}
                    </p>
                  </div>
                )}
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export async function DashboardCreatePrompt({
  workspaceId,
}: {
  workspaceId: string;
}) {
  const ideas = await getDashboardBrandIdeas(workspaceId);
  return <DashboardPromptComposer ideas={ideas} workspaceId={workspaceId} />;
}

export async function BrandIdeas({ workspaceId }: { workspaceId: string }) {
  const ideas = await getDashboardBrandIdeas(workspaceId);
  if (!ideas.length) return null;
  return (
    <section aria-labelledby="brand-ideas-heading">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2
          id="brand-ideas-heading"
          className="text-sm font-semibold tracking-[-.01em] text-[#1c1b18]"
        >
          Ideas for your business
        </h2>
        <Link
          href="/app/ideas"
          className="text-xs font-semibold text-[#625e57] hover:text-[#181816]"
        >
          See all <ArrowRight className="inline" size={13} />
        </Link>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {ideas.slice(0, 3).map((idea) => (
          <Card
            key={idea.id}
            className="flex flex-col rounded-xl p-4 transition duration-150 hover:border-[#d2cdc2] hover:shadow-[0_4px_12px_rgba(24,24,22,.05)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-md bg-[#f2ecf7] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[.08em] text-[#75479a]">
                {idea.format.replaceAll("_", " ")}
              </span>
              <Sparkles size={13} className="text-[#c35435]" />
            </div>
            <h3 className="mt-2.5 line-clamp-2 text-sm font-semibold leading-5 text-[#1c1b18]">
              {idea.title}
            </h3>
            <p className="mt-1.5 line-clamp-2 flex-1 text-xs leading-5 text-[#68645c]">
              {idea.hook}
            </p>
            <QuickCreateTrigger
              context={{
                workspaceId,
                source: "HOME",
                initialPrompt: idea.prompt,
                ideaId: idea.id.startsWith("brand-idea-") ? undefined : idea.id,
              }}
              fallbackHref={
                idea.id.startsWith("brand-idea-")
                  ? `/app/create?prompt=${encodeURIComponent(idea.prompt)}`
                  : `/app/create?ideaId=${idea.id}`
              }
              className="mt-3 inline-flex w-fit items-center gap-1 text-xs font-semibold text-[#181816] hover:text-[#c35435]"
            >
              Use this idea <ArrowRight size={12} />
            </QuickCreateTrigger>
          </Card>
        ))}
      </div>
    </section>
  );
}

export async function ContentOpportunities({
  workspaceId,
}: {
  workspaceId: string;
}) {
  const [opportunities, connections, settings] = await Promise.all([
    getContentOpportunities(workspaceId),
    getActiveSocialConnections(workspaceId),
    getMissionSettings(workspaceId),
  ]);
  const activeProviders = connections.map((connection) => connection.provider);
  const recommended = opportunities.filter((opportunity) =>
    recommendedConnectedChannels(opportunity, activeProviders).length,
  );
  return (
    <section aria-labelledby="content-opportunities-heading">
      <div className="mb-2 flex items-center justify-between gap-4">
        <h2
          id="content-opportunities-heading"
          className="text-sm font-semibold tracking-[-.01em] text-[#1c1b18]"
        >
          Recommended next posts
        </h2>
      </div>
      {recommended.length ? (
        <div className="grid gap-3">
          {recommended.slice(0, 3).map((opportunity) => {
            const channels = recommendedConnectedChannels(
              opportunity,
              activeProviders,
            );
            const suggestedAt = suggestedOpportunityPostingTime({
              opportunity,
              defaultPostTime: settings.default_post_time,
              timezone: settings.timezone,
            });
            const support = formatSupport(opportunity);
            return (
              <Card
                key={opportunity.id}
                className="rounded-xl p-4 transition duration-150 hover:border-[#d2cdc2] hover:shadow-[0_4px_12px_rgba(24,24,22,.05)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-[.1em] text-[#a34a32]">
                        {opportunity.category}
                      </span>
                      <span className="text-[10px] font-medium tabular-nums text-[#75479a]">
                        · Score {opportunity.score}/100
                      </span>
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-[#1c1b18]">
                      {opportunity.title}
                    </h3>
                  </div>
                  <Sparkles size={15} className="shrink-0 text-[#c35435]" />
                </div>
                <p className="mt-1.5 text-xs leading-5 text-[#6d6961]">
                  {opportunity.summary}
                </p>
                <div className="mt-3 grid gap-1.5 text-[11px] text-[#68646f] sm:grid-cols-2">
                  <p>
                    <strong className="font-semibold text-[#34312d]">Why now:</strong>{" "}
                    {opportunity.reasons
                      .slice(0, 2)
                      .map((reason) => reason.label)
                      .join(" · ")}
                  </p>
                  <p>
                    <strong className="font-semibold text-[#34312d]">Supports:</strong>{" "}
                    {support.join(" · ")}
                  </p>
                  <p>
                    <strong className="font-semibold text-[#34312d]">Channels:</strong>{" "}
                    {channels.join(" · ")}
                  </p>
                  <p>
                    <strong className="font-semibold text-[#34312d]">Post:</strong>{" "}
                    {suggestedAt.toLocaleString("en-GB", {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: settings.timezone,
                    })}
                  </p>
                </div>
                <OpportunityActions
                  opportunity={opportunity}
                  compact
                  primaryLabel="Create this post"
                />
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="flex flex-col justify-between gap-3 rounded-xl p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5 sm:items-center">
            <Lightbulb className="mt-0.5 shrink-0 text-[#c35435] sm:mt-0" size={16} />
            <div>
              <h3 className="text-sm font-semibold text-[#1c1b18]">
                No recommendations right now
              </h3>
              <p className="text-xs text-[#716e66]">
                Explore ideas or start a post for your next publishing slot.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3 text-xs font-semibold">
            <Link
              href="/app/ideas"
              className="text-[#4e4b45] hover:text-[#181816]"
            >
              Explore ideas
            </Link>
            <Link
              href="/app/create"
              className="inline-flex items-center gap-1 text-[#a34a32] hover:underline"
            >
              Generate post <ArrowRight size={13} />
            </Link>
          </div>
        </Card>
      )}
    </section>
  );
}

export async function UpcomingPosts({ workspaceId }: { workspaceId: string }) {
  const [posts, settings] = await Promise.all([
    getMissionPosts(workspaceId),
    getMissionSettings(workspaceId),
  ]);
  const upcoming = upcomingPosts(posts).slice(0, 4);
  return (
    <section aria-labelledby="upcoming-posts-heading">
      <div className="mb-2 flex items-center justify-between gap-4">
        <h2
          id="upcoming-posts-heading"
          className="text-sm font-semibold tracking-[-.01em] text-[#1c1b18]"
        >
          Upcoming posts
        </h2>
        <Link
          href="/app/library"
          className="shrink-0 text-xs font-semibold text-[#625e57] hover:text-[#181816]"
        >
          View all <ArrowRight className="inline" size={13} />
        </Link>
      </div>
      {upcoming.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {upcoming.map((post) => (
            <Card
              key={post.id}
              className="overflow-hidden rounded-xl transition duration-150 hover:border-[#d2cdc2] hover:shadow-[0_4px_12px_rgba(24,24,22,.05)]"
            >
              <div className="flex gap-3 p-3.5">
                <Link
                  href={`/app/projects/${post.project_id}`}
                  className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-[#f0eee8]"
                >
                  {post.imageUrl ? (
                    <img
                      src={post.imageUrl}
                      alt=""
                      className="size-full object-cover"
                    />
                  ) : (
                    <Camera size={18} className="text-[#a6a198]" />
                  )}
                </Link>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold uppercase tracking-[.1em] text-[#827d74]">
                    {platformLabel(post)}
                  </p>
                  <h3 className="mt-0.5 truncate text-sm font-semibold text-[#1c1b18]">
                    {post.title}
                  </h3>
                  <p className="mt-0.5 text-xs tabular-nums text-[#716e66]">
                    {formatInTimeZone(post.scheduled_for!, settings.timezone, {
                      weekday: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                  <div className="mt-2">
                    <PostStatus status={post.status} />
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-[#ece9e2] px-3.5 py-2">
                <Link
                  href={`/app/projects/${post.project_id}`}
                  className="text-xs font-semibold text-[#4e4b45] hover:text-[#181816]"
                >
                  Open post
                </Link>
                {post.status === "NEEDS_APPROVAL" && (
                  <form action={approvePost.bind(null, post.id)}>
                    <Button type="submit" size="sm" className="h-7 rounded-md px-2.5 text-xs">
                      <Check size={12} /> Approve
                    </Button>
                  </form>
                )}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="flex flex-col justify-between gap-3 rounded-xl p-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-sm font-semibold text-[#1c1b18]">
              No scheduled posts
            </h3>
            <p className="text-xs text-[#716e66]">
              Generate your first post to start filling your calendar.
            </p>
          </div>
          <Link
            href="/app/create"
            className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#a34a32] hover:underline"
          >
            Generate your first post <ArrowRight size={13} />
          </Link>
        </Card>
      )}
    </section>
  );
}

type AttentionItem = {
  title: string;
  detail: string;
  action: string;
  href: string;
  tone?: "warning" | "danger";
};

export async function NeedsAttention({ workspaceId }: { workspaceId: string }) {
  const [posts, socialConnections] = await Promise.all([
    getMissionPosts(workspaceId),
    getActiveSocialConnections(workspaceId),
  ]);
  const approvals = posts.filter((post) => post.status === "NEEDS_APPROVAL");
  const failed = posts.find((post) => post.status === "FAILED");
  const next = upcomingPosts(posts)[0];
  const items: AttentionItem[] = [
    ...(approvals.length
      ? [
          {
            title: `${approvals.length} post${approvals.length === 1 ? " needs" : "s need"} approval`,
            detail: "Publishing waits safely until you review them.",
            action: "Review",
            href: "/app/library?status=approval",
            tone: "warning" as const,
          },
        ]
      : []),
    ...(!socialConnections.length
      ? [
          {
            title: "No social account connected",
            detail:
              "Connect whichever network matters to you. One account is enough to get started.",
            action: "Choose",
            href: "/app/settings",
            tone: "warning" as const,
          },
        ]
      : []),
    ...(!next
      ? [
          {
            title: "No posts scheduled this week",
            detail: "Generate content to keep your calendar moving.",
            action: "Generate",
            href: "/app/create",
          },
        ]
      : []),
    ...(failed
      ? [
          {
            title: "A post needs attention",
            detail: failed.failure_reason || failed.title,
            action: "Open",
            href: `/app/projects/${failed.project_id}`,
            tone: "danger" as const,
          },
        ]
      : []),
  ];
  return (
    <Card className="rounded-xl p-4" aria-labelledby="needs-attention-heading">
      <div className="flex items-center gap-2">
        <CircleAlert size={15} className="text-[#bd7020]" />
        <h2
          id="needs-attention-heading"
          className="text-sm font-semibold text-[#1c1b18]"
        >
          Needs attention
        </h2>
      </div>
      {items.length ? (
        <div className="mt-3 grid divide-y divide-[#eeeae3]">
          {items.map((item) => (
            <div
              key={item.title}
              className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#1c1b18]">{item.title}</p>
                <p className="mt-0.5 text-[11px] leading-4 text-[#716e66]">
                  {item.detail}
                </p>
              </div>
              <Link
                href={item.href}
                className={`shrink-0 text-xs font-semibold ${item.tone === "danger" ? "text-[#b04631]" : "text-[#a34a32]"} hover:underline`}
              >
                {item.action} <ArrowRight className="inline" size={12} />
              </Link>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-3 rounded-lg bg-[#f4faf5] p-3">
          <p className="text-xs font-semibold text-[#2e6e43]">
            You&apos;re all caught up.
          </p>
          <p className="mt-0.5 text-[11px] leading-4 text-[#5e7866]">
            Everything that needs your input is handled.
          </p>
        </div>
      )}
    </Card>
  );
}

export async function AutopilotSummary({
  workspaceId,
}: {
  workspaceId: string;
}) {
  const activePlan = await getActivePlanForWorkspace(workspaceId);
  if (!activePlan) {
    return (
      <Card className="rounded-xl p-4" aria-labelledby="autopilot-heading">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Zap size={15} className="text-[#a34a32]" />
            <h2
              id="autopilot-heading"
              className="text-sm font-semibold text-[#1c1b18]"
            >
              Autopilot
            </h2>
          </div>
          <span className="rounded-full bg-[#f1f0eb] px-2 py-0.5 text-[10px] font-semibold text-[#77736b]">
            Off
          </span>
        </div>
        <p className="mt-2 text-xs leading-5 text-[#716e66]">
          Turn on Autopilot to automatically plan, generate, and queue weekly posts for your channels.
        </p>
        <Link
          href="/app/autopilot"
          className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#181816] px-3 text-xs font-semibold text-white transition hover:bg-[#2f2e29]"
        >
          Set up Autopilot <ArrowRight size={13} />
        </Link>
      </Card>
    );
  }
  const plan = await getPlanForBrand(activePlan.brand_id);
  if (plan) {
    const health = await getPlanHealth(plan);
    return (
      <Card className="rounded-xl p-4" aria-labelledby="autopilot-heading">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Zap size={15} className="text-[#a34a32]" />
            <h2
              id="autopilot-heading"
              className="text-sm font-semibold text-[#1c1b18]"
            >
              Autopilot
            </h2>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${health.status === "Healthy" ? "text-[#2e7b49]" : "text-[#8a6417]"}`}
          >
            <span
              className={`size-1.5 rounded-full ${health.status === "Healthy" ? "bg-[#41a660]" : "bg-[#d69816]"}`}
            />
            {health.status}
          </span>
        </div>
        <p className="mt-2.5 text-xs font-semibold text-[#1c1b18]">{health.detail}</p>
        <p className="mt-0.5 text-[11px] tabular-nums text-[#716e66]">
          {health.approvals} post{health.approvals === 1 ? "" : "s"} waiting
          approval · {plan.posts_per_week} posts/week
        </p>
        <Link
          href={`/app/autopilot?plan=${plan.id}`}
          className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#4e4b45] hover:text-[#181816]"
        >
          Open Autopilot <ArrowRight size={13} />
        </Link>
      </Card>
    );
  }
  const [settings, posts] = await Promise.all([
    getMissionSettings(workspaceId),
    getMissionPosts(workspaceId),
  ]);
  const nextGeneration = nextAutopilotSlot(settings, posts);
  const nextPublish = upcomingPosts(posts)[0];
  return (
    <Card className="rounded-xl p-4" aria-labelledby="autopilot-heading">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Zap size={15} className="text-[#a34a32]" />
          <h2
            id="autopilot-heading"
            className="text-sm font-semibold text-[#1c1b18]"
          >
            Autopilot
          </h2>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${settings.autopilot_enabled ? "text-[#2e7b49]" : "text-[#77736b]"}`}
        >
          <span
            className={`size-1.5 rounded-full ${settings.autopilot_enabled ? "bg-[#41a660]" : "bg-[#aaa69e]"}`}
          />
          {settings.autopilot_enabled ? "Active" : "Manual"}
        </span>
      </div>
      <div className="mt-3 grid gap-2 text-xs">
        <div className="flex justify-between gap-4">
          <span className="text-[#716e66]">Cadence</span>
          <strong className="tabular-nums">{settings.posts_per_week} posts/week</strong>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-[#716e66]">Approval</span>
          <strong>
            {settings.approval_required ? "Required" : "Automatic"}
          </strong>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-[#716e66]">Next generation</span>
          <strong className="text-right tabular-nums">
            {nextGeneration
              ? formatInTimeZone(nextGeneration, settings.timezone, {
                  weekday: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "—"}
          </strong>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-[#716e66]">Next publish</span>
          <strong className="text-right tabular-nums">
            {nextPublish
              ? formatInTimeZone(
                  nextPublish.scheduled_for!,
                  settings.timezone,
                  { weekday: "short", hour: "2-digit", minute: "2-digit" },
                )
              : "—"}
          </strong>
        </div>
      </div>
      <Link
        href="/app/autopilot"
        className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#4e4b45] hover:text-[#181816]"
      >
        Open Autopilot <ArrowRight size={13} />
      </Link>
    </Card>
  );
}

export function QuickActions() {
  const actions = [
    { label: "Generate Post", href: "/app/create", Icon: Plus },
    { label: "Upload Asset", href: "/app/brand/assets", Icon: ImagePlus },
    { label: "Calendar", href: "/app/calendar", Icon: CalendarDays },
    { label: "Ideas", href: "/app/ideas", Icon: Lightbulb },
  ];
  return (
    <section aria-labelledby="quick-actions-heading">
      <h2
        id="quick-actions-heading"
        className="mb-2 text-[11px] font-semibold uppercase tracking-[.12em] text-[#827d74]"
      >
        Quick actions
      </h2>
      <div className="grid grid-cols-2 gap-2">
        {actions.map(({ label, href, Icon }) => (
          <Link
            key={label}
            href={href}
            className="flex items-center gap-2 rounded-xl border border-[#e4e1d9] bg-white px-3 py-2.5 text-xs font-semibold text-[#2d2b27] transition hover:border-[#cfc9bd] hover:bg-[#faf9f6]"
          >
            <Icon size={14} className="text-[#a34a32]" />
            {label}
          </Link>
        ))}
      </div>
    </section>
  );
}

export function DashboardSectionSkeleton({
  className = "",
}: {
  className?: string;
}) {
  return (
    <div
      className={`animate-pulse rounded-xl border border-[#e6e2da] bg-white p-4 ${className}`}
      aria-hidden="true"
    >
      <div className="h-3 w-24 rounded-full bg-[#ece9e2]" />
      <div className="mt-3 h-5 w-2/3 rounded-md bg-[#f1efea]" />
      <div className="mt-2 h-3.5 w-full rounded-full bg-[#f1efea]" />
    </div>
  );
}

export function StickyGenerateAction() {
  return (
    <Link
      href="/app/create"
      className="fixed bottom-5 right-5 z-20 inline-flex h-12 items-center gap-2 rounded-full bg-[#ff5c35] px-5 text-sm font-semibold text-white shadow-[0_12px_28px_rgba(231,69,31,.28)] transition hover:-translate-y-0.5 lg:hidden"
    >
      <Plus size={17} /> Generate
    </Link>
  );
}
