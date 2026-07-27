/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  Camera,
  Plus,
  Sparkles,
  Zap,
  CloudSun,
  Trophy,
  Globe2,
  LoaderCircle,
} from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  listWorkspacePosts,
  type WorkspacePost,
} from "@/lib/content/post-query";
import { formatInTimeZone } from "@/lib/content/scheduling";
import { PostStatus } from "@/components/brandforge/post-status";
import { approvePost } from "@/app/actions/posts";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  isContextHubEnabled,
  isOpportunityEngineV1Enabled,
} from "@/lib/config/features";
import { ContextService } from "@/lib/context-hub/context-service";
import type { ContextSignal } from "@/lib/context-hub/types";
import { OpportunityStore } from "@/lib/opportunities/store";
import { OpportunityActions } from "@/components/opportunities/opportunity-actions";
import type { Opportunity } from "@/lib/opportunities/types";
import { GenerationRefresh } from "@/components/brandforge/generation-refresh";

function isPostGenerating(post: WorkspacePost) {
  return (
    !post.imageUrl &&
    (["QUEUED", "PROCESSING"].includes(post.generationStatus ?? "") ||
      ["QUEUED", "PLANNING", "GENERATING_IMAGE", "RENDERING"].includes(
        post.projectStatus,
      ))
  );
}

export default async function AppHome({
  searchParams,
}: {
  searchParams: Promise<{ setup?: string }>;
}) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  const params = await searchParams;
  if (!membership)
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

  const admin = createSupabaseAdminClient();
  const [{ data: settings }, { data: connection }, { data: brands }, posts] =
    await Promise.all([
      admin
        .from("workspace_settings")
        .select("*")
        .eq("workspace_id", membership.workspace_id)
        .maybeSingle(),
      admin
        .from("social_connections")
        .select("id,account_name,status")
        .eq("workspace_id", membership.workspace_id)
        .eq("provider", "INSTAGRAM")
        .eq("status", "ACTIVE")
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      admin
        .from("brands")
        .select("id,name,onboarding_status")
        .eq("workspace_id", membership.workspace_id)
        .order("updated_at", { ascending: false }),
      listWorkspacePosts(membership.workspace_id),
    ]);
  const timezone = settings?.timezone ?? "Europe/London";
  const approvals = posts.filter((post) => post.status === "NEEDS_APPROVAL");
  const hasActiveGeneration = posts.some(isPostGenerating);
  const upcoming = posts
    .filter(
      (post) =>
        post.scheduled_for &&
        ["NEEDS_APPROVAL", "SCHEDULED", "PUBLISHING"].includes(post.status),
    )
    .sort(
      (a, b) =>
        new Date(a.scheduled_for!).getTime() -
        new Date(b.scheduled_for!).getTime(),
    )
    .slice(0, 7);
  const needsSetup = (brands ?? []).filter(
    (brand) =>
      !["REVIEW_REQUIRED", "COMPLETE"].includes(brand.onboarding_status),
  );
  let brandSignals: ContextSignal[] = [];
  const opportunityEnabled = isOpportunityEngineV1Enabled();
  let opportunities: Opportunity[] = [];
  if (opportunityEnabled && brands?.[0]) {
    try {
      opportunities = await new OpportunityStore(admin).listActive({
        brandId: brands[0].id,
        limit: 6,
        prioritizeNext24Hours: true,
      });
    } catch {
      opportunities = [];
    }
  } else if (isContextHubEnabled() && brands?.[0]) {
    try {
      brandSignals = (
        await new ContextService(admin).getContext(brands[0].id, { limit: 5 })
      ).signals;
    } catch {
      brandSignals = [];
    }
  }

  return (
    <div className="dashboard-page">
      <GenerationRefresh active={hasActiveGeneration} />
      {params.setup === "autopilot" && (
        <div
          role="status"
          className="mb-6 rounded-2xl border border-[#d7e8db] bg-[#eff8f1] px-5 py-4 text-sm text-[#265f39]"
        >
          Autopilot is ready. Connect Instagram before the first scheduled
          publishing time.
        </div>
      )}
      {params.setup === "starter-posts" && (
        <div
          role="status"
          className="mb-6 rounded-2xl border border-[#d7e8db] bg-[#eff8f1] px-5 py-4 text-sm text-[#265f39]"
        >
          Your first 3 posts are queued for the next 3 days. Images can take a
          minute or two; this page refreshes automatically as each one is ready.
        </div>
      )}
      {params.setup === "review-first" && (
        <div
          role="status"
          className="mb-6 rounded-2xl border border-[#d7e8db] bg-[#eff8f1] px-5 py-4 text-sm text-[#265f39]"
        >
          Your first 3 posts are being prepared as drafts. Review each one
          before choosing a publishing time.
        </div>
      )}
      {approvals.length > 0 && (
        <div className="mb-6 flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#efd6ae] bg-[#fff8e8] px-5 py-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-start gap-3 sm:items-center">
            <CircleAlert className="text-[#b87800]" size={20} />
            <div>
              <p className="font-semibold">
                {approvals.length} post
                {approvals.length === 1 ? " needs" : "s need"} your approval
              </p>
              <p className="mt-0.5 text-xs text-[#77684a]">
                Scheduled posts will wait safely until someone approves them.
              </p>
            </div>
          </div>
          <Link
            href="/app/library?status=approval"
            className="rounded-full bg-[#171716] px-4 py-2 text-sm font-semibold text-white"
          >
            Review posts
          </Link>
        </div>
      )}
      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,.8fr)]">
        <div className="relative overflow-hidden rounded-[28px] bg-[#181816] p-7 text-white shadow-[0_16px_36px_rgba(24,24,22,.16)] sm:p-9">
          <div className="absolute -right-20 -top-20 size-64 rounded-full bg-[#ff5c35]/25 blur-3xl" />
          <div className="absolute -bottom-24 right-1/3 size-56 rounded-full bg-[#f0c66d]/10 blur-3xl" />
          <div className="flex items-start justify-between gap-5">
            <div className="relative">
              <p className="text-xs font-bold uppercase tracking-[.16em] text-[#ffb49f]">
                BrandForge workspace
              </p>
              <h1 className="mt-3 max-w-2xl text-4xl font-semibold tracking-[-.06em] sm:text-5xl">
                Good to see you. Here&apos;s your content pulse.
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-6 text-white/65">
                Create branded posts, approve the plan, and let the publishing
                queue handle the rest.
              </p>
            </div>
            <span
              className={`relative hidden rounded-full px-3 py-1.5 text-xs font-semibold sm:inline-flex ${settings?.autopilot_enabled ? "bg-[#ffe1d8] text-[#9c321b]" : "bg-white/10 text-white/70"}`}
            >
              <Zap size={13} className="mr-1.5" /> Autopilot{" "}
              {settings?.autopilot_enabled ? "on" : "off"}
            </span>
          </div>
          <div className="relative mt-8">
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-xs font-bold uppercase tracking-[.15em] text-white/55">
                Your next posts
              </p>
              <Link
                href="/app/calendar"
                className="text-xs font-semibold text-[#ffb49f] hover:text-white"
              >
                Open calendar →
              </Link>
            </div>
            {upcoming.length ? (
              <div className="flex gap-3 overflow-x-auto pb-1">
                {upcoming.slice(0, 5).map((post) => (
                  <Link
                    key={post.id}
                    href={`/app/projects/${post.project_id}`}
                    className="group min-w-[118px] flex-1 overflow-hidden rounded-xl border border-white/10 bg-white/[.08] transition hover:-translate-y-0.5 hover:bg-white/[.13]"
                  >
                    {post.imageUrl ? (
                      <img
                        className="aspect-[4/3] w-full object-cover"
                        src={post.imageUrl}
                        alt=""
                      />
                    ) : (
                      <div className="grid aspect-[4/3] place-items-center bg-white/[.06] text-[10px] font-bold uppercase tracking-[.12em] text-white/45">
                        {isPostGenerating(post) ? "Generating" : "Draft"}
                      </div>
                    )}
                    <div className="p-2.5">
                      <p className="truncate text-xs font-semibold">
                        {post.title}
                      </p>
                      <p className="mt-1 text-[10px] text-white/50">
                        {formatInTimeZone(post.scheduled_for!, timezone, {
                          weekday: "short",
                          day: "numeric",
                        })}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <Link
                href="/app/create"
                className="flex items-center justify-between rounded-xl border border-dashed border-white/20 bg-white/[.06] px-4 py-4 text-sm font-medium text-white/75 hover:bg-white/[.1]"
              >
                Your publishing line is clear. Create the first post for this
                week.
                <Plus size={17} className="text-[#ffb49f]" />
              </Link>
            )}
          </div>
        </div>
        <Card className="flex flex-col p-6">
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#c24a2d]">
            Publishing readiness
          </p>
          <div className="mt-5 grid gap-3">
            <div className="flex items-center justify-between rounded-2xl bg-[#f5f3ed] p-4">
              <span className="flex items-center gap-3 text-sm font-semibold">
                <Camera size={18} /> Instagram
              </span>
              <span
                className={`text-xs font-bold ${connection ? "text-[#2e7d4f]" : "text-[#a94a31]"}`}
              >
                {connection
                  ? `@${connection.account_name || "connected"}`
                  : "Not connected"}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-[#f5f3ed] p-4">
              <span className="flex items-center gap-3 text-sm font-semibold">
                <Zap size={18} /> Autopilot
              </span>
              <span className="text-xs font-bold">
                {settings?.autopilot_enabled
                  ? `${settings.posts_per_week}× weekly`
                  : "Manual"}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-[#f5f3ed] p-4">
              <span className="flex items-center gap-3 text-sm font-semibold">
                <CheckCircle2 size={18} /> Approval
              </span>
              <span className="text-xs font-bold">
                {settings?.approval_required !== false
                  ? "Required"
                  : "Automatic"}
              </span>
            </div>
          </div>
          <Link
            href="/app/settings"
            className="mt-auto pt-5 text-sm font-semibold"
          >
            Manage integrations &amp; autopilot →
          </Link>
        </Card>
      </section>

      {needsSetup.length > 0 && (
        <Card className="mt-6 flex flex-wrap items-center justify-between gap-4 border-[#f0c6b8] bg-[#fff7f3] p-5">
          <div>
            <p className="font-semibold">Finish your brand profile</p>
            <p className="mt-1 text-sm text-[#6c6962]">
              A confirmed brand is required before creating content.
            </p>
          </div>
          <Link
            href="/app/brands"
            className="text-sm font-semibold underline underline-offset-4"
          >
            Review brand
          </Link>
        </Card>
      )}

      {false ? (
        <section className="mt-8 rounded-[28px] border border-[#eadfd6] bg-[linear-gradient(135deg,#fffaf7,#f8f1eb)] p-6 shadow-[0_12px_30px_rgba(45,31,23,.05)] sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[.16em] text-[#c24a2d]">
                Today&apos;s Opportunities
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-[-.04em]">
                What should this business post next?
              </h2>
              <p className="mt-1 text-sm text-[#706976]">
                Ranked recommendations with the evidence behind every score.
              </p>
            </div>
          </div>
          {opportunities.length ? (
            <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {opportunities.map((opportunity) => (
                <Card
                  key={opportunity.id}
                  className="flex flex-col border-[#e4e1d9] bg-white p-5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                        opportunity.priority === "HIGH"
                          ? "bg-[#ffe0d5] text-[#9b351b]"
                          : opportunity.priority === "MEDIUM"
                            ? "bg-[#fff0c7] text-[#875b00]"
                            : "bg-[#eeece6] text-[#625f58]"
                      }`}
                    >
                      {opportunity.priority} · {opportunity.score}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-[.12em] text-[#827d74]">
                      {opportunity.category}
                    </span>
                  </div>
                  <Link
                    href={`/app/opportunities/${opportunity.id}`}
                    className="mt-4 text-lg font-semibold leading-6 tracking-[-.025em] hover:underline"
                  >
                    {opportunity.title}
                  </Link>
                  <p className="mt-2 line-clamp-2 text-sm leading-6 text-[#716e66]">
                    {opportunity.summary}
                  </p>
                  <div className="mt-4 rounded-xl bg-[#faf9f5] p-3">
                    <p className="text-[10px] font-bold uppercase tracking-[.12em] text-[#c24a2d]">
                      Because
                    </p>
                    <ul className="mt-2 grid gap-1 text-xs text-[#625f58]">
                      {opportunity.reasons.slice(0, 2).map((reason) => (
                        <li key={reason.code}>• {reason.label}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="mt-auto">
                    <OpportunityActions opportunity={opportunity} compact />
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-[#d6d2c8] bg-white/60 p-6 text-sm text-[#716e66]">
              No active opportunities yet. The hourly refresh will evaluate
              approved brand knowledge, website offerings, and business context.
            </div>
          )}
        </section>
      ) : isContextHubEnabled() ? (
        <section className="mt-8 rounded-[28px] border border-[#dfe8ee] bg-[linear-gradient(135deg,#f8fbfd,#eef6f8)] p-6 shadow-[0_12px_30px_rgba(34,65,73,.05)] sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[.16em] text-[#427181]">
                Brand Signals
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-[-.04em]">
                What&apos;s happening this week
              </h2>
              <p className="mt-1 text-sm text-[#637177]">
                Cached facts matched to this brand. No recommendations or AI.
              </p>
            </div>
            <Link
              href="/app/brand/business-intelligence"
              className="text-sm font-semibold"
            >
              Manage signals →
            </Link>
          </div>
          {brandSignals.length ? (
            <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              {brandSignals.map((signal) => {
                const Icon =
                  signal.category === "WEATHER"
                    ? CloudSun
                    : ["FOOTBALL", "BOXING", "F1"].includes(signal.category)
                      ? Trophy
                      : Globe2;
                const allDayDate =
                  typeof signal.facts.forecastDate === "string"
                    ? signal.facts.forecastDate
                    : typeof signal.facts.date === "string"
                      ? signal.facts.date
                      : typeof signal.facts.startDate === "string"
                        ? signal.facts.startDate
                        : null;
                return (
                  <div
                    key={signal.id}
                    className="rounded-2xl border border-white/80 bg-white/85 p-4"
                  >
                    <div className="flex items-center justify-between">
                      <Icon size={17} className="text-[#427181]" />
                      {signal.freshness.stale && (
                        <span className="rounded-full bg-[#fff2d8] px-2 py-0.5 text-[10px] font-bold text-[#8a5c00]">
                          Cached
                        </span>
                      )}
                    </div>
                    <p className="mt-4 text-sm font-semibold leading-5">
                      {signal.title}
                    </p>
                    <p className="mt-2 text-xs text-[#6c777b]">
                      {allDayDate
                        ? new Intl.DateTimeFormat("en-GB", {
                            weekday: "short",
                            day: "numeric",
                            month: "short",
                            timeZone: "UTC",
                          }).format(new Date(`${allDayDate}T12:00:00Z`))
                        : formatInTimeZone(signal.startsAt, signal.timezone, {
                            weekday: "short",
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                    </p>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-[#bdcfd5] bg-white/60 p-5 text-sm text-[#637177]">
              Add a primary location and enable signal categories in Business
              Intelligence. Named sports interests are required for fixtures.
            </div>
          )}
        </section>
      ) : null}

      <section className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[.16em] text-[#c24a2d]">
              Next in the queue
            </p>
            <h2 className="text-3xl font-semibold tracking-[-.055em]">
              Upcoming posts
            </h2>
          </div>
          <Link href="/app/calendar" className="text-sm font-semibold">
            View full calendar →
          </Link>
        </div>
        {upcoming.length ? (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            {upcoming.map((post) => (
              <Card
                key={post.id}
                className="overflow-hidden transition hover:-translate-y-1 hover:shadow-[0_16px_30px_rgba(24,24,22,.1)]"
              >
                <Link
                  href={`/app/projects/${post.project_id}`}
                  className="block bg-[#e8e5dc]"
                >
                  {post.imageUrl ? (
                    <img
                      className="aspect-square w-full object-cover"
                      src={post.imageUrl}
                      alt={post.headline}
                    />
                  ) : (
                    <div className="grid aspect-square place-items-center px-3 text-center">
                      {isPostGenerating(post) ? (
                        <div>
                          <LoaderCircle
                            size={20}
                            className="mx-auto animate-spin text-[#ff5c35]"
                          />
                          <p className="mt-2 text-[10px] font-bold uppercase tracking-[.1em] text-[#c24a2d]">
                            Generating
                          </p>
                        </div>
                      ) : (
                        <p className="text-xs text-[#77736b]">
                          Preview unavailable
                        </p>
                      )}
                    </div>
                  )}
                </Link>
                <div className="p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[.1em] text-[#827d74]">
                    {formatInTimeZone(post.scheduled_for!, timezone, {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                    })}
                  </p>
                  <p className="mt-2 truncate text-xs font-semibold">
                    {post.title}
                  </p>
                  <div className="mt-3">
                    {isPostGenerating(post) ? (
                      <span className="rounded-full bg-[#fff0eb] px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-[#c24a2d]">
                        Generating
                      </span>
                    ) : (
                      <PostStatus status={post.status} />
                    )}
                  </div>
                  {post.imageUrl && post.status === "NEEDS_APPROVAL" && (
                    <form
                      action={approvePost.bind(null, post.id)}
                      className="mt-3"
                    >
                      <Button type="submit" size="sm" className="w-full">
                        Approve
                      </Button>
                    </form>
                  )}
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="mt-5 flex flex-wrap items-center justify-between gap-5 p-7">
            <div>
              <h3 className="text-xl font-semibold">The calendar is clear.</h3>
              <p className="mt-1 text-sm text-[#6c6962]">
                Create a post and choose when it should go live.
              </p>
            </div>
            <Link
              href="/app/create"
              className="inline-flex items-center gap-2 rounded-full bg-[#171716] px-5 py-3 text-sm font-semibold text-white"
            >
              <Plus size={16} /> Create post
            </Link>
          </Card>
        )}
      </section>

      {!opportunityEnabled && (
        <section className="mt-10 overflow-hidden rounded-[28px] border border-[#f0c6b8] bg-[linear-gradient(120deg,#fff9f6,#fff0eb_54%,#f8e4dc)] p-7 text-center shadow-[0_14px_32px_rgba(122,50,29,.07)] sm:p-10">
          <Sparkles className="mx-auto text-[#ff5c35]" />
          <h2 className="mt-4 text-3xl font-semibold tracking-[-.045em] sm:text-4xl">
            What should we post next?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-[#6c6962]">
            Give BrandForge an objective or offer. It returns a finished,
            on-brand Instagram post ready for review.
          </p>
          <Link
            href="/app/create"
            className="mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-[#ff5c35] px-6 font-semibold text-white shadow-[0_10px_22px_rgba(231,69,31,.2)] transition hover:bg-[#e7451f]"
          >
            <Sparkles size={17} /> Create the next post
          </Link>
        </section>
      )}
    </div>
  );
}
