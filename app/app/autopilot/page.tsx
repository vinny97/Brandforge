/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  CircleAlert,
  Clock3,
  LoaderCircle,
  Pause,
  Plus,
  Settings2,
  Sparkles,
  Zap,
} from "lucide-react";
import { FaLinkedinIn } from "react-icons/fa6";
import { SiInstagram, SiTiktok, SiX, SiYoutube } from "react-icons/si";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  listWorkspacePosts,
  type WorkspacePost,
} from "@/lib/content/post-query";
import { formatInTimeZone } from "@/lib/content/scheduling";
import { PostStatus } from "@/components/brandforge/post-status";
import { GenerationRefresh } from "@/components/brandforge/generation-refresh";

const channels = [
  { provider: "INSTAGRAM", label: "Instagram", Icon: SiInstagram },
  { provider: "TIKTOK", label: "TikTok", Icon: SiTiktok },
  { provider: "TWITTER", label: "X", Icon: SiX },
  { provider: "YOUTUBE", label: "YouTube", Icon: SiYoutube },
  { provider: "LINKEDIN", label: "LinkedIn", Icon: FaLinkedinIn },
] as const;

function isPostGenerating(post: WorkspacePost) {
  return (
    !post.imageUrl &&
    (["QUEUED", "PROCESSING"].includes(post.generationStatus ?? "") ||
      ["QUEUED", "PLANNING", "GENERATING_IMAGE", "RENDERING"].includes(
        post.projectStatus,
      ))
  );
}

function nextScheduledPost(posts: WorkspacePost[]) {
  const now = Date.now();
  return posts
    .filter(
      (post) =>
        post.scheduled_for &&
        new Date(post.scheduled_for).getTime() >= now &&
        ["NEEDS_APPROVAL", "SCHEDULED", "PUBLISHING"].includes(post.status),
    )
    .sort(
      (a, b) =>
        new Date(a.scheduled_for!).getTime() -
        new Date(b.scheduled_for!).getTime(),
    )[0];
}

export default async function AutopilotPage({
  searchParams,
}: {
  searchParams: Promise<{ brand?: string }>;
}) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  const selectedBrandParam = (await searchParams).brand;

  if (!membership) {
    return (
      <div className="mx-auto max-w-2xl py-12 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#f1e8f8] text-[#75479a]">
          <Zap />
        </span>
        <h1 className="mt-5 text-4xl font-semibold tracking-[-.055em]">
          Set up your brand first.
        </h1>
        <p className="mt-3 text-[#6c6962]">
          BrandForge needs your business details before it can run an
          automation.
        </p>
        <Link
          href="/app/onboarding"
          className="mt-7 inline-flex h-12 items-center gap-2 rounded-full bg-[#201f29] px-6 font-semibold text-white"
        >
          Complete setup <ArrowRight size={17} />
        </Link>
      </div>
    );
  }

  const admin = createSupabaseAdminClient();
  const [{ data: settings }, { data: brands }, { data: connections }, posts] =
    await Promise.all([
      admin
        .from("workspace_settings")
        .select(
          "autopilot_enabled,approval_required,posts_per_week,default_post_time,timezone",
        )
        .eq("workspace_id", membership.workspace_id)
        .maybeSingle(),
      admin
        .from("brands")
        .select("id,name,onboarding_status")
        .eq("workspace_id", membership.workspace_id)
        .order("updated_at", { ascending: false }),
      admin
        .from("social_connections")
        .select("provider,status,account_name")
        .eq("workspace_id", membership.workspace_id)
        .in("provider", [
          "INSTAGRAM",
          "TIKTOK",
          "TWITTER",
          "YOUTUBE",
          "LINKEDIN",
        ])
        .eq("status", "ACTIVE"),
      listWorkspacePosts(membership.workspace_id),
    ]);

  const automations = (brands ?? []).filter((brand) =>
    ["REVIEW_REQUIRED", "COMPLETE"].includes(brand.onboarding_status),
  );
  const selectedBrand =
    automations.find((brand) => brand.id === selectedBrandParam) ??
    automations[0] ??
    null;
  const timezone = settings?.timezone ?? "Europe/London";
  const connectedProviders = new Set(
    (connections ?? []).map((connection) => connection.provider),
  );
  const selectedPosts = selectedBrand
    ? posts.filter((post) => post.brandId === selectedBrand.id)
    : [];
  const selectedAutopilotPosts = selectedPosts.filter(
    (post) => post.is_autopilot,
  );
  const visiblePosts =
    selectedAutopilotPosts.length > 0 ? selectedAutopilotPosts : selectedPosts;
  const hasActiveGeneration = posts.some(isPostGenerating);

  const metrics = [
    {
      label: "Created",
      value: visiblePosts.length,
      Icon: Sparkles,
      tone: "text-[#75479a] bg-[#f3eafa]",
    },
    {
      label: "To approve",
      value: visiblePosts.filter((post) => post.status === "NEEDS_APPROVAL")
        .length,
      Icon: CircleAlert,
      tone: "text-[#9a6812] bg-[#fff6df]",
    },
    {
      label: "Scheduled",
      value: visiblePosts.filter((post) =>
        ["SCHEDULED", "PUBLISHING"].includes(post.status),
      ).length,
      Icon: CalendarClock,
      tone: "text-[#4f58a0] bg-[#eef0ff]",
    },
    {
      label: "Published",
      value: visiblePosts.filter((post) => post.status === "PUBLISHED").length,
      Icon: CheckCircle2,
      tone: "text-[#2f7046] bg-[#eaf7ee]",
    },
  ];

  return (
    <div className="mx-auto max-w-[1500px]">
      <GenerationRefresh active={hasActiveGeneration} />

      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#9161b0]">
            Content engine
          </p>
          <h1 className="mt-2 text-4xl font-semibold tracking-[-.055em] sm:text-5xl">
            Autopilot
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6c6962]">
            See every active content automation, what it has created and what is
            publishing next.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/app/settings"
            className="inline-flex h-11 items-center gap-2 rounded-full border border-[#dedbe4] bg-white px-4 text-sm font-semibold"
          >
            <Settings2 size={16} /> Settings
          </Link>
          <Link
            href="/app/create"
            className="inline-flex h-11 items-center gap-2 rounded-full bg-[#201f29] px-5 text-sm font-semibold text-white shadow-[0_8px_18px_rgba(31,29,40,.16)]"
          >
            <Plus size={17} /> Create post
          </Link>
        </div>
      </div>

      <section className="mt-7 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {automations.map((brand) => {
          const brandPosts = posts.filter((post) => post.brandId === brand.id);
          const autopilotPosts = brandPosts.filter((post) => post.is_autopilot);
          const cardPosts =
            autopilotPosts.length > 0 ? autopilotPosts : brandPosts;
          const previews = cardPosts.slice(0, 3);
          const nextPost = nextScheduledPost(cardPosts);
          const isSelected = selectedBrand?.id === brand.id;

          return (
            <article
              key={brand.id}
              className={`overflow-hidden rounded-[24px] border bg-white shadow-[0_12px_30px_rgba(34,31,48,.06)] transition ${isSelected ? "border-[#b784dc] ring-4 ring-[#efe3f8]" : "border-[#e7e4eb]"}`}
            >
              <div className="flex items-center justify-between gap-4 px-5 py-4">
                <span
                  className={`inline-flex items-center gap-2 text-xs font-bold ${settings?.autopilot_enabled ? "text-[#2f7046]" : "text-[#777382]"}`}
                >
                  <span
                    className={`size-2 rounded-full ${settings?.autopilot_enabled ? "bg-[#35b968]" : "bg-[#aaa6b1]"}`}
                  />
                  {settings?.autopilot_enabled ? "Running" : "Manual"}
                </span>
                <span className="text-xs text-[#8a8691]">
                  {settings?.posts_per_week ?? 3} posts / week
                </span>
              </div>

              <div className="grid aspect-[16/8.8] grid-cols-3 gap-px bg-[#dedbe4]">
                {previews.map((post) => (
                  <Link
                    key={post.id}
                    href={`/app/projects/${post.project_id}`}
                    className="relative overflow-hidden bg-[#ebe8ef]"
                    aria-label={`Open ${post.title}`}
                  >
                    {post.imageUrl ? (
                      <img
                        src={post.imageUrl}
                        alt=""
                        className="size-full object-cover transition duration-500 hover:scale-[1.04]"
                      />
                    ) : (
                      <span className="grid size-full place-items-center">
                        {isPostGenerating(post) ? (
                          <LoaderCircle
                            className="animate-spin text-[#8255a5]"
                            size={20}
                          />
                        ) : (
                          <Sparkles className="text-[#aaa3b0]" size={20} />
                        )}
                      </span>
                    )}
                  </Link>
                ))}
                {Array.from({ length: Math.max(0, 3 - previews.length) }).map(
                  (_, index) => (
                    <div
                      key={`empty-${index}`}
                      className="grid place-items-center bg-[#f3f1f5]"
                    >
                      <Sparkles className="text-[#c5c0ca]" size={19} />
                    </div>
                  ),
                )}
              </div>

              <div className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-semibold">{brand.name}</h2>
                    <p className="mt-1 text-xs text-[#777382]">
                      {cardPosts.length} post
                      {cardPosts.length === 1 ? "" : "s"} created
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {channels.map(({ provider, label, Icon }) => {
                      const connected = connectedProviders.has(provider);
                      return (
                        <span
                          key={provider}
                          title={`${label}: ${connected ? "connected" : "not connected"}`}
                          className={`grid size-7 place-items-center rounded-full ${connected ? "bg-[#f1e8f8] text-[#5e347d]" : "bg-[#f2f1f3] text-[#bbb7c0]"}`}
                        >
                          <Icon size={13} />
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-5 flex items-center gap-3 rounded-2xl bg-[#f7f5f9] px-4 py-3">
                  <Clock3 size={17} className="text-[#7b4d9c]" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[.12em] text-[#918c98]">
                      Next post
                    </p>
                    <p className="mt-0.5 truncate text-sm font-semibold">
                      {nextPost?.scheduled_for
                        ? formatInTimeZone(nextPost.scheduled_for, timezone, {
                            weekday: "short",
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "No post scheduled"}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#777382]">
                    {settings?.autopilot_enabled ? (
                      <Zap size={14} />
                    ) : (
                      <Pause size={14} />
                    )}
                    {settings?.approval_required !== false
                      ? "Approval on"
                      : "Auto-publish"}
                  </span>
                  <Link
                    href={`/app/autopilot?brand=${brand.id}#content`}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-[#623981]"
                  >
                    Open automation <ArrowRight size={15} />
                  </Link>
                </div>
              </div>
            </article>
          );
        })}

        <Link
          href="/app/brands/new"
          className="grid min-h-[380px] place-items-center rounded-[24px] border-2 border-dashed border-[#d9d4df] bg-[#faf9fc] p-8 text-center transition hover:border-[#b784dc] hover:bg-[#f8f3fb]"
        >
          <span>
            <span className="mx-auto grid size-12 place-items-center rounded-full bg-white text-[#75479a] shadow-sm">
              <Plus />
            </span>
            <strong className="mt-4 block">Add another brand</strong>
            <span className="mt-2 block text-sm text-[#777382]">
              Create a separate content automation.
            </span>
          </span>
        </Link>
      </section>

      {!automations.length && (
        <div className="mt-7 rounded-[28px] border border-[#e5e1e9] bg-white p-10 text-center">
          <h2 className="text-2xl font-semibold tracking-[-.04em]">
            No automations yet
          </h2>
          <p className="mt-2 text-sm text-[#6c6962]">
            Complete a brand profile to start its content engine.
          </p>
          <Link
            href="/app/brands/new"
            className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-[#201f29] px-5 text-sm font-semibold text-white"
          >
            <Plus size={17} /> Add brand
          </Link>
        </div>
      )}

      {selectedBrand && (
        <section id="content" className="mt-10 scroll-mt-6">
          <div className="overflow-hidden rounded-[28px] border border-[#e5e1e9] bg-white shadow-[0_16px_40px_rgba(35,31,49,.06)]">
            <div className="border-b border-[#ebe8ef] bg-gradient-to-r from-[#25232d] to-[#4d3a5d] px-6 py-7 text-white sm:px-8">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[.16em] text-[#e0b7fa]">
                    Automation overview
                  </p>
                  <h2 className="mt-2 text-3xl font-semibold tracking-[-.045em]">
                    {selectedBrand.name}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  {channels.map(({ provider, label, Icon }) => (
                    <span
                      key={provider}
                      title={`${label}: ${connectedProviders.has(provider) ? "connected" : "not connected"}`}
                      className={`grid size-9 place-items-center rounded-full ${connectedProviders.has(provider) ? "bg-white text-[#33283c]" : "bg-white/10 text-white/35"}`}
                    >
                      <Icon size={16} />
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-px bg-[#e8e5eb] md:grid-cols-4">
              {metrics.map(({ label, value, Icon, tone }) => (
                <div key={label} className="bg-white p-5 sm:p-6">
                  <span
                    className={`grid size-9 place-items-center rounded-xl ${tone}`}
                  >
                    <Icon size={17} />
                  </span>
                  <p className="mt-5 text-3xl font-semibold tracking-[-.04em]">
                    {value}
                  </p>
                  <p className="mt-1 text-xs font-medium text-[#777382]">
                    {label}
                  </p>
                </div>
              ))}
            </div>

            <div className="p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-xl font-semibold">Created posts</h3>
                  <p className="mt-1 text-sm text-[#777382]">
                    Workflow analytics are shown here. Engagement analytics will
                    appear on published posts when platform reporting is
                    connected.
                  </p>
                </div>
                <Link
                  href="/app/library"
                  className="text-sm font-semibold text-[#623981]"
                >
                  View all posts →
                </Link>
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visiblePosts.map((post) => (
                  <Link
                    key={post.id}
                    href={`/app/projects/${post.project_id}`}
                    className="group overflow-hidden rounded-2xl border border-[#e6e2e9] bg-white transition hover:-translate-y-0.5 hover:shadow-[0_12px_24px_rgba(31,28,40,.09)]"
                  >
                    <div className="overflow-hidden bg-[#efedf1]">
                      {post.imageUrl ? (
                        <img
                          src={post.imageUrl}
                          alt={post.headline}
                          className="aspect-[4/5] w-full object-cover transition duration-500 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="grid aspect-[4/5] place-items-center">
                          {isPostGenerating(post) ? (
                            <LoaderCircle className="animate-spin text-[#8255a5]" />
                          ) : (
                            <Sparkles className="text-[#aaa3b0]" />
                          )}
                        </div>
                      )}
                    </div>
                    <div className="p-4">
                      <div className="flex items-center justify-between gap-2">
                        <PostStatus status={post.status} />
                        {post.is_autopilot && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#75479a]">
                            <Zap size={11} /> Auto
                          </span>
                        )}
                      </div>
                      <h4 className="mt-3 line-clamp-1 text-sm font-semibold">
                        {post.title}
                      </h4>
                      {post.scheduled_for && (
                        <p className="mt-2 text-xs text-[#777382]">
                          {formatInTimeZone(post.scheduled_for, timezone, {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      )}
                    </div>
                  </Link>
                ))}
              </div>

              {!visiblePosts.length && (
                <div className="mt-6 rounded-2xl bg-[#f7f5f9] p-8 text-center">
                  <Sparkles className="mx-auto text-[#9368af]" />
                  <h4 className="mt-4 font-semibold">No posts created yet</h4>
                  <p className="mt-1 text-sm text-[#777382]">
                    Create the first post or switch Autopilot on in settings.
                  </p>
                  <Link
                    href="/app/create"
                    className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-[#201f29] px-4 text-sm font-semibold text-white"
                  >
                    <Plus size={16} /> Create post
                  </Link>
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
