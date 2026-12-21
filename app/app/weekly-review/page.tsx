import { switchWorkspace } from "@/app/actions/workspaces";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { weeklySlots } from "@/lib/campaigns/weekly-review";
import { listWorkspacePosts } from "@/lib/content/post-query";
import { ReviewDeck } from "./review-deck";

export default async function WeeklyReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ slot?: string; week?: string; workspace?: string }>;
}) {
  const user = await requireUser(),
    workspace = await getCurrentWorkspace(user.id);
  if (!workspace) redirect("/app");
  const query = await searchParams;
  if (query.workspace && query.workspace !== workspace.workspace_id)
    return (
      <form action={switchWorkspace} className="space-y-4">
        <h1 className="text-2xl font-semibold">Review your posts</h1>
        <input type="hidden" name="workspaceId" value={query.workspace} />
        <input type="hidden" name="reviewWeek" value={query.week ?? ""} />
        <button className="rounded-full bg-black px-5 py-3 text-white">
          Open the workspace for this review
        </button>
      </form>
    );
  const { slots, zone, week, waiting, ready, saved, scheduled, published } =
    await weeklySlots(workspace.workspace_id, query.week);
  const ids = slots.flatMap((s) =>
    s.social_post_id ? [s.social_post_id] : [],
  );
  const posts = await listWorkspacePosts(
    workspace.workspace_id,
    ids.length,
    ids,
  );
  const cards = slots.flatMap((s) => {
    const p = posts.find((p) => p.id === s.social_post_id);
    if (!p) return [];
    return [
      {
        id: s.id,
        post: p.id,
        channel: s.campaign_channel_id,
        format: s.format,
        version: p.version_id,
        updated: p.updated_at,
        shown: s.scheduled_for,
        status:
          p.status === "PUBLISHED" || p.status === "PUBLISHING"
            ? p.status
            : s.status,
        caption: p.caption,
        tags: p.hashtags.join(" "),
        asset: p.imageUrl,
        video: p.mediaType === "VIDEO",
        project: p.project_id,
        brand: p.brandName,
        provider: p.provider,
        campaign: p.campaignName ?? "Campaign",
        reason:
          typeof s.metadata?.topic === "string" ? s.metadata.topic : p.title,
      },
    ];
  });
  const selected = query.slot;
  if (selected)
    cards.sort((a, b) => Number(b.id === selected) - Number(a.id === selected));
  return (
    <main className="mx-auto max-w-2xl space-y-5 pb-16">
      <Link href="/app">← Dashboard</Link>
      <h1 className="text-3xl font-semibold">Weekly review</h1>
      <p>
        Week of {week.key} · {zone}
      </p>
      <p className="text-sm text-[#6c6962]">
        {ready} ready to review · {saved} saved for later · {scheduled}{" "}
        scheduled · {published} published
      </p>
      <ReviewDeck
        cards={cards}
        preparing={waiting.some(
          (s) => !["FAILED", "BLOCKED"].includes(s.status),
        )}
        zone={zone}
        editable={["OWNER", "EDITOR", "ADMIN"].includes(workspace.role)}
      />
      {waiting.map((s) => (
        <p key={s.id} className="rounded-xl border p-3">
          {s.blocked_reason ??
            (["FAILED", "BLOCKED"].includes(s.status)
              ? "Generation needs attention"
              : "Preparing your post")}{" "}
          ·{" "}
          <Link className="underline" href={`/app/campaigns/${s.campaign_id}`}>
            View campaign
          </Link>
        </p>
      ))}
    </main>
  );
}
