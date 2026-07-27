import Link from "next/link";
import {
  CheckCircle2,
  Clock3,
  ExternalLink,
  Music2,
  RefreshCw,
  TriangleAlert,
  Upload,
} from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import {
  publishTikTokVideoNow,
  refreshTikTokPublishJob,
} from "@/app/actions/tiktok-publishing";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const jobStyles = {
  PROCESSING: "bg-[#fff4d6] text-[#936b00]",
  SUCCEEDED: "bg-[#e8f5e9] text-[#2e7d32]",
  FAILED: "bg-[#fff0ed] text-[#b14a32]",
} as const;

export default async function TikTokPublishPage({
  searchParams,
}: {
  searchParams: Promise<{ published?: string; error?: string }>;
}) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  const params = await searchParams;
  const admin = createSupabaseAdminClient();
  const [connectionResult, jobsResult] = membership
    ? await Promise.all([
        admin
          .from("social_connections")
          .select("id,account_name")
          .eq("workspace_id", membership.workspace_id)
          .eq("provider", "TIKTOK")
          .eq("status", "ACTIVE")
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        admin
          .from("tiktok_publishing_jobs")
          .select(
            "id,file_name,caption,privacy_level,status,composio_publish_id,error_message,external_post_url,created_at",
          )
          .eq("workspace_id", membership.workspace_id)
          .order("created_at", { ascending: false })
          .limit(12),
      ])
    : [{ data: null }, { data: [] }];
  const connected = Boolean(connectionResult.data);
  const jobs = jobsResult.data ?? [];

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-[#625d69]">
            <Music2 size={17} /> TikTok Content Posting API
          </div>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-.035em]">
            Publish a TikTok video
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#77736b]">
            Upload a finished video, review its caption and privacy settings,
            then explicitly publish it to the connected TikTok account.
          </p>
        </div>
        <Link
          href="/app/settings"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#5c347a]"
        >
          Manage connection <ExternalLink size={15} />
        </Link>
      </div>

      {params.published === "processing" && (
        <div className="mt-6 rounded-2xl border border-[#bfdfc1] bg-[#f2fbf2] px-5 py-4 text-sm text-[#286630]">
          TikTok received the publish request. It may take a moment to finish
          processing; refresh the status below to check it.
        </div>
      )}
      {params.error && (
        <div className="mt-6 rounded-2xl border border-[#f2c5bb] bg-[#fff6f3] px-5 py-4 text-sm text-[#9b3c27]">
          {params.error}
        </div>
      )}

      {!connected ? (
        <Card className="mt-6 p-7">
          <TriangleAlert className="text-[#b14a32]" />
          <h2 className="mt-4 text-lg font-semibold">Connect TikTok first</h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-[#77736b]">
            Connect the sandbox account in Settings before submitting a test
            video. BrandForge never stores your TikTok access token.
          </p>
          <Link
            href="/app/settings"
            className="mt-5 inline-flex rounded-full bg-[#171716] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Open settings
          </Link>
        </Card>
      ) : (
        <Card className="mt-6 p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-[#181816] text-white">
              <Music2 size={19} />
            </span>
            <div>
              <p className="text-sm font-semibold">
                Publishing to{" "}
                {connectionResult.data?.account_name ||
                  "your connected TikTok account"}
              </p>
              <p className="text-xs text-[#77736b]">
                Your sandbox account is ideal for the review demo.
              </p>
            </div>
          </div>
          <form action={publishTikTokVideoNow} className="mt-7 grid gap-6">
            <label className="grid gap-2 text-sm font-semibold">
              Video file
              <span className="flex min-h-32 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[#c9c4d2] bg-[#fbfafe] px-5 text-center text-sm font-normal text-[#77736b]">
                <Upload size={21} className="mb-2 text-[#5c347a]" />
                MP4, WebM or MOV, up to 100 MB
                <input
                  name="video"
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                  required
                  className="mt-3 block max-w-full text-xs"
                />
              </span>
            </label>
            <label className="grid gap-2 text-sm font-semibold">
              Caption
              <textarea
                name="caption"
                required
                maxLength={2200}
                rows={5}
                placeholder="Write the caption your audience will see…"
                className="rounded-2xl border border-[#d9d6df] bg-white px-4 py-3 text-sm font-normal outline-none ring-[#a968d5] focus:ring-2"
              />
            </label>
            <label className="grid gap-2 text-sm font-semibold">
              Visibility
              <select
                name="privacyLevel"
                defaultValue="SELF_ONLY"
                className="rounded-xl border border-[#d9d6df] bg-white px-4 py-3 text-sm font-normal"
              >
                <option value="SELF_ONLY">
                  Only me (recommended for sandbox testing)
                </option>
                <option value="FOLLOWER_OF_CREATOR">Followers</option>
                <option value="MUTUAL_FOLLOW_FRIENDS">Friends</option>
                <option value="PUBLIC_TO_EVERYONE">Everyone</option>
              </select>
            </label>
            <div className="grid gap-3 text-sm text-[#514c58] sm:grid-cols-3">
              <label className="flex items-center gap-2">
                <input name="disableComment" type="checkbox" /> Disable comments
              </label>
              <label className="flex items-center gap-2">
                <input name="disableDuet" type="checkbox" /> Disable Duet
              </label>
              <label className="flex items-center gap-2">
                <input name="disableStitch" type="checkbox" /> Disable Stitch
              </label>
            </div>
            <label className="flex items-start gap-3 rounded-2xl bg-[#f7f5fb] p-4 text-sm leading-6 text-[#514c58]">
              <input
                name="confirmPublish"
                type="checkbox"
                required
                className="mt-1"
              />
              <span>
                I confirm that I have the right to publish this video and want
                BrandForge to send it to my TikTok account now.
              </span>
            </label>
            <div>
              <Button type="submit" className="h-12 px-6">
                <Upload size={17} /> Publish to TikTok
              </Button>
            </div>
          </form>
        </Card>
      )}

      <section className="mt-8">
        <h2 className="text-lg font-semibold">
          Recent TikTok publish requests
        </h2>
        <div className="mt-4 grid gap-3">
          {jobs.length === 0 ? (
            <Card className="p-6 text-sm text-[#77736b]">
              Your TikTok publishing history will appear here.
            </Card>
          ) : (
            jobs.map((job) => (
              <Card
                key={job.id}
                className="flex flex-wrap items-center justify-between gap-4 p-5"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold">{job.file_name}</p>
                  <p className="mt-1 line-clamp-1 text-sm text-[#77736b]">
                    {job.caption}
                  </p>
                  {job.error_message && (
                    <p className="mt-2 max-w-2xl text-xs leading-5 text-[#b14a32]">
                      {job.error_message}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`rounded-full px-3 py-1.5 text-xs font-bold ${jobStyles[job.status as keyof typeof jobStyles] || jobStyles.PROCESSING}`}
                  >
                    {job.status === "PROCESSING" ? (
                      <Clock3 className="mr-1 inline" size={13} />
                    ) : job.status === "SUCCEEDED" ? (
                      <CheckCircle2 className="mr-1 inline" size={13} />
                    ) : (
                      <TriangleAlert className="mr-1 inline" size={13} />
                    )}
                    {job.status.toLowerCase()}
                  </span>
                  {job.status === "PROCESSING" && (
                    <form action={refreshTikTokPublishJob.bind(null, job.id)}>
                      <Button variant="outline" size="sm" type="submit">
                        <RefreshCw size={14} /> Refresh
                      </Button>
                    </form>
                  )}
                </div>
              </Card>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
