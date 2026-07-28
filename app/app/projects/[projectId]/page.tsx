/* eslint-disable @next/next/no-img-element */
import { notFound } from "next/navigation";
import {
  CalendarPlus,
  Check,
  Clapperboard,
  Download,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
} from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import {
  regenerateCreative,
  restoreCreative,
  saveCreativeEdit,
} from "@/app/actions/creatives";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { Button } from "@/components/ui/button";
import { templateRegistry } from "@/lib/rendering/renderer";
import {
  approvePost,
  publishPostNow,
  rejectPost,
  savePostCopy,
  scheduleProjectPost,
} from "@/app/actions/posts";
import { PostStatus } from "@/components/brandforge/post-status";
import { BrandMotionPreview } from "@/components/remotion/brand-motion-preview";
import {
  formatInTimeZone,
  toDateTimeLocal,
  type SocialPostStatus,
} from "@/lib/content/scheduling";
import { GenerationRefresh } from "@/components/brandforge/generation-refresh";

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ post?: string }>;
}) {
  const user = await requireUser();
  const { projectId } = await params;
  const admin = createSupabaseAdminClient();
  const { data: project, error } = await admin
    .from("creative_projects")
    .select("*, brands(*)")
    .eq("id", projectId)
    .single();
  if (error || !project) notFound();
  await requireWorkspaceAccess(user.id, project.workspace_id);
  const { data: versions } = await admin
    .from("creative_versions")
    .select("*, assets!creative_versions_final_asset_id_fkey(storage_path)")
    .eq("project_id", project.id)
    .order("version_number", { ascending: false });
  const storage = new SupabaseAssetStorage();
  const signedVersions = await Promise.all(
    (versions || []).map(async (version) => ({
      ...version,
      imageUrl: version.assets?.storage_path
        ? await storage.createSignedUrl({ path: version.assets.storage_path })
        : null,
    })),
  );
  const current = signedVersions[0];
  const [{ data: post }, { data: settings }, { data: generationJob }] =
    await Promise.all([
      admin
        .from("social_posts")
        .select("*")
        .eq("project_id", project.id)
        .not("status", "eq", "CANCELLED")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      admin
        .from("workspace_settings")
        .select("timezone,approval_required")
        .eq("workspace_id", project.workspace_id)
        .maybeSingle(),
      admin
        .from("generation_jobs")
        .select("status,user_error_message")
        .eq("project_id", project.id)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
  const timezone = settings?.timezone ?? "Europe/London";
  const pageState = await searchParams;
  if (!current?.imageUrl) {
    const isGenerating =
      ["QUEUED", "PROCESSING"].includes(generationJob?.status ?? "") ||
      ["QUEUED", "PLANNING", "GENERATING_IMAGE", "RENDERING"].includes(
        project.status,
      );
    return (
      <Card className="p-10">
        <GenerationRefresh active={isGenerating} />
        <p className="eyebrow mb-3">{project.status.replaceAll("_", " ")}</p>
        <h1 className="text-3xl font-semibold tracking-[-.04em]">
          {generationJob?.status === "FAILED" || project.status === "FAILED"
            ? "This creative could not be completed."
            : "We’re preparing your creative."}
        </h1>
        {generationJob?.status === "FAILED" || project.status === "FAILED" ? (
          <p className="mt-4 max-w-2xl rounded-xl bg-[#fff1ed] p-4 text-sm leading-6 text-[#96351f]">
            {generationJob?.user_error_message ||
              "Image generation failed. Retry the visual from this project once the image provider is available."}
          </p>
        ) : (
          <ol
            className="mt-6 grid gap-3 text-sm text-[#6c6962]"
            aria-live="polite"
          >
            {[
              "Preparing your brief",
              "Planning the creative",
              "Generating the visual",
              "Applying your brand",
              "Finalising the design",
            ].map((item, index) => (
              <li key={item} className="flex items-center gap-3">
                <span
                  className={`size-2 rounded-full ${index === 0 ? "bg-[#ff5c35]" : "bg-[#d6d2c9]"}`}
                />
                {item}
              </li>
            ))}
          </ol>
        )}
      </Card>
    );
  }
  return (
    <div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow mb-3">Creative project</p>
          <h1 className="text-4xl font-semibold tracking-[-.05em]">
            {project.title}
          </h1>
          <p className="mt-2 text-sm text-[#6c6962]">
            {project.brands.name} · {project.output_format.replaceAll("_", " ")}{" "}
            · Version {current.version_number}
          </p>
        </div>
        <a
          href={`/app/projects/${project.id}/download`}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-[#171716] px-5 text-sm font-semibold text-white"
        >
          <Download size={17} />
          Download PNG
        </a>
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Card className="overflow-hidden bg-[#e9e7df] p-4 sm:p-8">
          <img
            className="mx-auto h-auto max-h-[78vh] w-auto rounded-xl object-contain shadow-[0_20px_60px_rgba(20,19,16,.2)]"
            src={current.imageUrl}
            alt={`${current.headline} creative`}
          />
        </Card>
        <div className="grid gap-5">
          <Card id="publishing" className="scroll-mt-6 p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow mb-2">Instagram</p>
                <h2 className="text-xl font-semibold tracking-[-.03em]">
                  Publishing
                </h2>
              </div>
              {post && <PostStatus status={post.status as SocialPostStatus} />}
            </div>
            {pageState.post === "scheduled" && (
              <p
                role="status"
                className="mt-4 rounded-xl bg-[#e8f5e9] px-4 py-3 text-sm text-[#2e7d32]"
              >
                Post added to the calendar.
              </p>
            )}
            {post?.scheduled_for && (
              <p className="mt-4 flex items-center gap-2 rounded-xl bg-[#f4f2ec] p-3 text-sm font-semibold">
                <CalendarPlus size={16} />{" "}
                {formatInTimeZone(post.scheduled_for, timezone, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            )}
            {post && (
              <form
                action={savePostCopy.bind(null, post.id)}
                className="mt-5 grid gap-4"
              >
                <FormField label="Instagram caption" htmlFor="postCaption">
                  <Textarea
                    id="postCaption"
                    name="caption"
                    maxLength={2200}
                    defaultValue={post.caption}
                  />
                </FormField>
                <FormField label="Hashtags" htmlFor="postHashtags">
                  <Input
                    id="postHashtags"
                    name="hashtags"
                    defaultValue={(post.hashtags ?? []).join(" ")}
                  />
                </FormField>
                <Button
                  type="submit"
                  size="sm"
                  variant="outline"
                  className="w-fit"
                >
                  <Save size={15} /> Save post copy
                </Button>
              </form>
            )}
            {!post?.external_permalink &&
              !["PUBLISHING", "PUBLISHED"].includes(post?.status ?? "") && (
                <form
                  action={scheduleProjectPost.bind(null, project.id)}
                  className="mt-5 grid gap-3 border-t border-[#e5e2da] pt-5"
                >
                  <FormField
                    label="Publish date and time"
                    htmlFor="scheduledFor"
                  >
                    <Input
                      id="scheduledFor"
                      name="scheduledFor"
                      type="datetime-local"
                      required
                      defaultValue={
                        post?.scheduled_for
                          ? toDateTimeLocal(post.scheduled_for, timezone)
                          : undefined
                      }
                    />
                  </FormField>
                  <p className="text-xs leading-5 text-[#77736b]">
                    Times use {timezone.replaceAll("_", " ")}.{" "}
                    {settings?.approval_required !== false && !post?.approved_at
                      ? "This will wait for approval before publishing."
                      : "This will enter the publishing queue."}
                  </p>
                  <Button type="submit">
                    <CalendarPlus size={16} />{" "}
                    {post?.scheduled_for
                      ? "Update schedule"
                      : "Add to calendar"}
                  </Button>
                </form>
              )}
            <div className="mt-4 flex flex-wrap gap-2">
              {post?.status === "NEEDS_APPROVAL" && (
                <>
                  <form action={approvePost.bind(null, post.id)}>
                    <Button type="submit" size="sm">
                      <Check size={15} /> Approve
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
              {post &&
                ["APPROVED", "SCHEDULED", "FAILED"].includes(post.status) && (
                  <form action={publishPostNow.bind(null, post.id)}>
                    <Button type="submit" size="sm" variant="outline">
                      <Send size={15} /> Publish now
                    </Button>
                  </form>
                )}
              {post?.external_permalink && (
                <a
                  href={post.external_permalink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center gap-2 rounded-full bg-[#171716] px-4 text-xs font-semibold text-white"
                >
                  View on Instagram <ExternalLink size={14} />
                </a>
              )}
            </div>
            {!post && (
              <p className="mt-4 text-sm leading-6 text-[#6c6962]">
                Save or schedule this creative to create its publishing record.
              </p>
            )}
          </Card>
          <Card className="p-6">
            <h2 className="text-xl font-semibold tracking-[-.03em]">
              Refine this version
            </h2>
            <p className="mt-1 text-sm text-[#77736b]">
              Text and template edits re-render without calling AI.
            </p>
            <form
              action={saveCreativeEdit.bind(null, project.id)}
              className="mt-6 grid gap-5"
            >
              <FormField label="Headline" htmlFor="headline">
                <Input
                  id="headline"
                  name="headline"
                  maxLength={90}
                  defaultValue={current.headline}
                />
              </FormField>
              <FormField label="Supporting copy" htmlFor="supportingCopy">
                <Textarea
                  id="supportingCopy"
                  name="supportingCopy"
                  maxLength={180}
                  defaultValue={current.supporting_copy || ""}
                />
              </FormField>
              <FormField label="Call to action" htmlFor="callToAction">
                <Input
                  id="callToAction"
                  name="callToAction"
                  maxLength={40}
                  defaultValue={current.call_to_action}
                />
              </FormField>
              <FormField label="Caption" htmlFor="caption">
                <Textarea
                  id="caption"
                  name="caption"
                  maxLength={2200}
                  defaultValue={current.caption}
                />
              </FormField>
              <FormField label="Hashtags" htmlFor="hashtags">
                <Input
                  id="hashtags"
                  name="hashtags"
                  defaultValue={(current.hashtags || []).join(" ")}
                />
              </FormField>
              <FormField label="Template" htmlFor="templateKey">
                <select
                  id="templateKey"
                  name="templateKey"
                  className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4"
                  defaultValue={current.template_key}
                >
                  {Object.entries(templateRegistry).map(([key, value]) => (
                    <option key={key} value={key}>
                      {value.label}
                    </option>
                  ))}
                </select>
              </FormField>
              <Button type="submit">
                <Save size={17} />
                Save as new version
              </Button>
            </form>
          </Card>
          <Card className="p-6">
            <h2 className="font-semibold">Regenerate</h2>
            <div className="mt-4 grid gap-2">
              <form
                action={regenerateCreative.bind(
                  null,
                  project.id,
                  "REGENERATE_COPY",
                )}
              >
                <Button
                  type="submit"
                  variant="outline"
                  className="w-full justify-start"
                >
                  <RefreshCw size={16} />
                  Regenerate copy
                </Button>
              </form>
              <form
                action={regenerateCreative.bind(
                  null,
                  project.id,
                  "REGENERATE_VISUAL",
                )}
              >
                <Button
                  type="submit"
                  variant="outline"
                  className="w-full justify-start"
                >
                  <RefreshCw size={16} />
                  Regenerate visual
                </Button>
              </form>
              <form
                action={regenerateCreative.bind(
                  null,
                  project.id,
                  "REGENERATE_ALL",
                )}
              >
                <Button
                  type="submit"
                  variant="outline"
                  className="w-full justify-start"
                >
                  <RefreshCw size={16} />
                  Regenerate everything
                </Button>
              </form>
            </div>
          </Card>
        </div>
      </div>
      <section className="mt-10">
        <Card className="grid items-center gap-8 overflow-hidden p-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:p-8">
          <div>
            <div className="mb-4 inline-flex size-11 items-center justify-center rounded-2xl bg-[#171716] text-white">
              <Clapperboard size={20} />
            </div>
            <p className="eyebrow mb-3">Powered by Remotion</p>
            <h2 className="text-2xl font-semibold tracking-[-.04em]">
              Animated Reel preview
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[#6c6962]">
              The same approved visual and brand copy are turned into an
              eight-second vertical motion design. Open Remotion Studio to
              refine timing, transitions and future video templates.
            </p>
            <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold text-[#5f5c55]">
              <span className="rounded-full bg-[#f1efe9] px-3 py-2">
                1080 × 1920
              </span>
              <span className="rounded-full bg-[#f1efe9] px-3 py-2">
                8 seconds
              </span>
              <span className="rounded-full bg-[#f1efe9] px-3 py-2">
                30 fps
              </span>
            </div>
          </div>
          <div className="mx-auto w-full max-w-[300px]">
            <BrandMotionPreview
              inputProps={{
                brandName: project.brands.name,
                headline: current.headline,
                supportingCopy: current.supporting_copy,
                callToAction: current.call_to_action,
                primaryColour: project.brands.primary_colour,
                accentColour: project.brands.accent_colour,
                backgroundColour:
                  project.brands.light_background_colour || "#FFFDF9",
                foregroundColour:
                  project.brands.dark_background_colour || "#211A17",
                imageUrl: current.imageUrl || undefined,
              }}
            />
          </div>
        </Card>
      </section>
      <section className="mt-10">
        <h2 className="text-2xl font-semibold tracking-[-.04em]">
          Version history
        </h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {signedVersions.map((version) => (
            <Card key={version.id} className="overflow-hidden">
              <img
                className="aspect-square w-full object-cover"
                src={version.imageUrl}
                alt={`Version ${version.version_number} thumbnail`}
              />
              <div className="p-4">
                <div className="flex items-center justify-between">
                  <p className="font-semibold">
                    Version {version.version_number}
                  </p>
                  <span className="text-xs text-[#77736b]">
                    {version.change_type.replaceAll("_", " ")}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#77736b]">
                  {new Date(version.created_at).toLocaleString()} ·{" "}
                  {
                    templateRegistry[
                      version.template_key as keyof typeof templateRegistry
                    ]?.label
                  }
                </p>
                <div className="mt-4 flex gap-2">
                  <a
                    href={version.imageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-full border border-[#d9d7d0] px-3 py-2 text-xs font-semibold"
                  >
                    Preview
                  </a>
                  <form
                    action={restoreCreative.bind(null, project.id, version.id)}
                  >
                    <Button type="submit" size="sm" variant="ghost">
                      <RotateCcw size={14} />
                      Restore
                    </Button>
                  </form>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
