import Link from "next/link";
import { ImagePlus, Upload, Video } from "lucide-react";

import { saveOwnMediaPost } from "@/app/actions/own-media";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default async function PostYourOwnPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  const params = await searchParams;
  const admin = createSupabaseAdminClient();
  const { data: brands } = membership
    ? await admin
        .from("brands")
        .select("id,name")
        .eq("workspace_id", membership.workspace_id)
        .in("onboarding_status", ["REVIEW_REQUIRED", "COMPLETE"])
        .order("updated_at", { ascending: false })
    : { data: [] };
  const returnTo = params.returnTo?.startsWith("/app/")
    ? params.returnTo
    : "/app/library";

  if (!brands?.length)
    return (
      <Card className="mx-auto max-w-xl p-10 text-center">
        <h1 className="text-3xl font-semibold">Set up a brand first</h1>
        <p className="mt-3 text-sm leading-6 text-[#6c6962]">
          Your uploaded media needs a brand so its caption, scheduling, and
          publishing permissions stay in the right workspace.
        </p>
        <Link
          href="/app/onboarding"
          className="mt-6 inline-flex rounded-full bg-[#171716] px-5 py-3 text-sm font-semibold text-white"
        >
          Set up brand
        </Link>
      </Card>
    );

  return (
    <div className="mx-auto max-w-3xl pb-12">
      <Link
        href={returnTo}
        className="text-sm font-semibold text-[#75479a] hover:text-[#5e3d78]"
      >
        ← Back
      </Link>
      <div className="mt-6">
        <p className="eyebrow">Post your own</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-[-.05em]">
          Upload media and schedule it
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6c6962]">
          Use a finished photo for Instagram, or a finished Reel/video for
          Instagram or TikTok. BrandForge stores the original file, caption,
          and publishing schedule together.
        </p>
      </div>

      <form action={saveOwnMediaPost} className="mt-8 grid gap-6">
        <input type="hidden" name="returnTo" value={returnTo} />
        <Card className="grid gap-5 p-6 sm:p-8">
          <label className="grid gap-2 text-sm font-semibold">
            Brand
            <select
              name="brandId"
              className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4 font-normal"
              defaultValue={brands[0]!.id}
            >
              {brands.map((brand) => (
                <option key={brand.id} value={brand.id}>
                  {brand.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-2 text-sm font-semibold">
            Where are you posting?
            <select
              name="platform"
              className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4 font-normal"
              defaultValue="INSTAGRAM"
            >
              <option value="INSTAGRAM">Instagram</option>
              <option value="TIKTOK">TikTok</option>
            </select>
          </label>
          <label className="grid gap-2 text-sm font-semibold">
            Photo or video
            <span className="flex min-h-40 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[#cfc9d2] bg-[#fbfaf8] px-6 text-center text-sm font-normal text-[#77736b]">
              <span className="mb-3 flex gap-2 text-[#75479a]">
                <ImagePlus size={22} /> <Video size={22} />
              </span>
              PNG, JPEG or WebP image up to 12 MB
              <br />
              MP4, WebM or MOV video up to your workspace limit
              <input
                type="file"
                name="file"
                accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime,.png,.jpg,.jpeg,.webp,.mp4,.webm,.mov"
                required
                className="mt-4 block max-w-full text-xs"
              />
            </span>
          </label>
        </Card>

        <Card className="grid gap-5 p-6 sm:p-8">
          <label className="grid gap-2 text-sm font-semibold">
            Post title
            <input
              name="title"
              maxLength={90}
              placeholder="Summer launch Reel"
              className="h-12 rounded-xl border border-[#d9d7d0] px-4 font-normal"
            />
          </label>
          <label className="grid gap-2 text-sm font-semibold">
            Caption
            <textarea
              name="caption"
              required
              maxLength={2200}
              rows={6}
              placeholder="Write the caption your audience will see…"
              className="rounded-xl border border-[#d9d7d0] px-4 py-3 font-normal"
            />
          </label>
          <label className="grid gap-2 text-sm font-semibold">
            Hashtags <span className="font-normal text-[#77736b]">Optional</span>
            <input
              name="hashtags"
              placeholder="#summer #newcollection"
              className="h-12 rounded-xl border border-[#d9d7d0] px-4 font-normal"
            />
          </label>
          <label className="grid gap-2 text-sm font-semibold">
            Schedule for <span className="font-normal text-[#77736b]">Required when scheduling</span>
            <input
              type="datetime-local"
              name="scheduledFor"
              className="h-12 rounded-xl border border-[#d9d7d0] px-4 font-normal"
            />
          </label>
        </Card>

        <div className="flex flex-wrap justify-end gap-3">
          <Button type="submit" name="intent" value="DRAFT" variant="outline">
            Save draft
          </Button>
          <Button type="submit" name="intent" value="SCHEDULE">
            <Upload size={16} /> Schedule post
          </Button>
          <Button type="submit" name="intent" value="PUBLISH_NOW" variant="outline">
            Publish now
          </Button>
        </div>
      </form>
    </div>
  );
}
