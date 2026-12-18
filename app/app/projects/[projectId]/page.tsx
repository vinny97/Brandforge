/* eslint-disable @next/next/no-img-element */
import { notFound } from "next/navigation";
import { Clapperboard, Download, RefreshCw, RotateCcw } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { regenerateCreative, restoreCreative } from "@/app/actions/creatives";
import { requestAiVideo } from "@/app/actions/ai-video";
import { postAiReel } from "@/app/actions/own-media";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { templateRegistry } from "@/lib/rendering/renderer";
import { internalTemplateDefinitions } from "@/lib/templates/internal-template-definitions";
import {
  qualifiedDefinitions,
  qualifyTemplateDefinitions,
} from "@/lib/templates/qualification";
import { BrandMotionPreview } from "@/components/remotion/brand-motion-preview";
import { GenerationRefresh } from "@/components/brandforge/generation-refresh";
import { WhyThisPost } from "@/components/content-generation/why-this-post";
import { relationOne } from "@/lib/supabase/relations";
import { ProjectInspector } from "@/components/projects/project-inspector";
import { createCreativeEditorLaunchHref } from "@/lib/creative-editor/launch-context";
import { SlideshowSourceControls } from "@/components/projects/slideshow-source-controls";
import { isAdaptiveOutcomeFeedbackEnabled } from "@/lib/config/features";

function conceptSelectionFromMetadata(metadata: unknown) {
  if (!metadata || typeof metadata !== "object") return null;
  const record = metadata as Record<string, unknown>;
  const selection = record.conceptSelection;
  if (!selection || typeof selection !== "object") return null;
  const value = selection as Record<string, unknown>;
  const fitReasons = Array.isArray(value.fitReasons)
    ? value.fitReasons.filter((item): item is string => typeof item === "string")
    : undefined;
  const considered = Array.isArray(value.considered) ? value.considered : [];
  return {
    selectionReason:
      typeof value.selectionReason === "string" ? value.selectionReason : null,
    whyThisPost:
      typeof value.whyThisPost === "string" ? value.whyThisPost : null,
    consideredCount: considered.length || undefined,
    fitReasons,
    mediaStrategy:
      typeof value.mediaStrategy === "string" ? value.mediaStrategy : null,
    contentPillar:
      typeof value.contentPillar === "string" ? value.contentPillar : null,
  };
}

function templateIdFromRenderRecipe(metadata: unknown) {
  if (!metadata || typeof metadata !== "object") return null;
  const recipe = (metadata as { renderRecipe?: unknown }).renderRecipe;
  if (!recipe || typeof recipe !== "object") return null;
  const template = (recipe as { template?: unknown }).template;
  if (!template || typeof template !== "object") return null;
  const id = (template as { id?: unknown }).id;
  return typeof id === "string" ? id : null;
}

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{
    post?: string;
    video?: string;
    supportingVisual?: string;
  }>;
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
    .select(
      "*, assets!creative_versions_final_asset_id_fkey(storage_path,mime_type)",
    )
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
  const isVideoCreative = Boolean(
    current?.assets?.mime_type?.startsWith("video/"),
  );
  const { data: slideshowSlides, error: slideshowSlidesError } =
    project.creative_type === "TIKTOK_SLIDESHOW" && current
      ? await admin
          .from("carousel_slides")
          .select(
            "id,slide_number,role,selected_source_type,source_preference_override",
          )
          .eq("creative_version_id", current.id)
          .order("slide_number", { ascending: true })
      : { data: [], error: null };
  if (slideshowSlidesError) throw slideshowSlidesError;
  const [
    { data: post },
    { data: settings },
    { data: generationJob },
    { data: aiVideoJobs },
    { data: selectableAssets },
  ] = await Promise.all([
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
    admin
      .from("ai_video_jobs")
      .select(
        "id,status,quality_tier,product_type,provider_model,safe_failure_code,created_at,assets!ai_video_jobs_output_asset_id_fkey(storage_path)",
      )
      .eq("project_id", project.id)
      .order("created_at", { ascending: false })
      .limit(3),
    admin
      .from("assets")
      .select("id,source,type,subject_tags,created_at")
      .eq("workspace_id", project.workspace_id)
      .eq("brand_id", project.brand_id)
      .eq("approval_status", "APPROVED")
      .eq("eligibility_status", "READY_TO_USE")
      .eq("do_not_use", false)
      .in("source", ["UPLOAD", "WEBSITE_IMPORT"])
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  const timezone = settings?.timezone ?? "Europe/London";
  const editableTemplates = qualifiedDefinitions(
    internalTemplateDefinitions,
    qualifyTemplateDefinitions(internalTemplateDefinitions),
  );
  const pageState = await searchParams;
  const signedAiVideos = await Promise.all(
    (aiVideoJobs ?? []).map(async (job) => ({
      ...job,
      videoUrl: relationOne(job.assets)?.storage_path
        ? await storage.createSignedUrl({
            path: relationOne(job.assets)!.storage_path,
          })
        : null,
    })),
  );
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
          <div className="mt-4 max-w-2xl rounded-xl bg-[#fff1ed] p-4 text-sm leading-6 text-[#96351f]">
            <p>
              {generationJob?.user_error_message ||
                "BrandForge could not validate this design. Retry the visual."}
            </p>
            <form
              className="mt-4"
              action={regenerateCreative.bind(
                null,
                project.id,
                "REGENERATE_VISUAL",
              )}
            >
              <Button type="submit" size="sm" variant="outline">
                <RefreshCw size={15} /> Retry visual
              </Button>
            </form>
          </div>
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
        <div className="flex gap-2">
          {!isVideoCreative && (
            <a
              href={createCreativeEditorLaunchHref({
                source: "PROJECT",
                projectId: project.id,
                creativeVersionId: current.id,
                returnPath: `/app/projects/${project.id}`,
              })}
              className="inline-flex h-11 items-center gap-2 rounded-full border border-[#d7d3ca] bg-white px-5 text-sm font-semibold"
            >
              Edit design
            </a>
          )}
          <a
            href={`/app/projects/${project.id}/download`}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-[#171716] px-5 text-sm font-semibold text-white"
          >
            <Download size={17} />
            {isVideoCreative ? "Download MP4" : "Download PNG"}
          </a>
        </div>
      </div>
      {(() => {
        const whyDetail = conceptSelectionFromMetadata(
          current.generation_metadata,
        );
        return whyDetail ? (
          <div className="mb-5 max-w-xl">
            <WhyThisPost detail={whyDetail} />
          </div>
        ) : null;
      })()}
      <div className="project-editor-workspace">
        <Card className="project-editor-canvas overflow-hidden bg-[#e9e7df] p-4 sm:p-8">
          <div className="project-editor-preview">
            {isVideoCreative ? (
              <video
                className="h-auto max-h-[calc(100dvh-15rem)] w-auto max-w-full rounded-xl object-contain shadow-[0_20px_60px_rgba(20,19,16,.2)]"
                src={current.imageUrl}
                controls
                playsInline
              />
            ) : (
              <img
                className="h-auto max-h-[calc(100dvh-15rem)] w-auto max-w-full rounded-xl object-contain shadow-[0_20px_60px_rgba(20,19,16,.2)]"
                src={current.imageUrl}
                alt={`${current.headline} creative`}
              />
            )}
          </div>
        </Card>
        <ProjectInspector
          projectId={project.id}
          current={{
            headline: current.headline,
            supportingCopy: current.supporting_copy || "",
            callToAction: current.call_to_action,
            caption: current.caption,
            hashtags: current.hashtags || [],
            templateId: templateIdFromRenderRecipe(current.generation_metadata),
          }}
          post={
            post
              ? {
                  id: post.id,
                  status: post.status,
                  caption: post.caption,
                  hashtags: post.hashtags ?? [],
                  scheduledFor: post.scheduled_for ?? null,
                  approvedAt: post.approved_at ?? null,
                  campaignId: post.campaign_id ?? null,
                  externalPermalink: post.external_permalink ?? null,
                }
              : null
          }
          templateOptions={editableTemplates.map((template) => ({
            key: template.id,
            label: template.name,
          }))}
          assetOptions={(selectableAssets ?? []).map((asset) => ({
            id: asset.id,
            label: asset.subject_tags?.length
              ? asset.subject_tags.join(", ")
              : asset.source === "UPLOAD"
                ? "Customer upload"
                : "Approved website asset",
          }))}
          timezone={timezone}
          approvalRequired={settings?.approval_required !== false}
          scheduledNotice={pageState.post === "scheduled"}
          supportingVisualNotice={pageState.supportingVisual === "queued"}
          showOutcomeFeedback={isAdaptiveOutcomeFeedbackEnabled()}
          mediaType={isVideoCreative ? "VIDEO" : "IMAGE"}
        />
      </div>
      {slideshowSlides?.length ? (
        <SlideshowSourceControls
          projectId={project.id}
          creativeVersionId={current.id}
          slides={slideshowSlides.map((slide) => ({
            id: slide.id,
            slideNumber: slide.slide_number,
            role: slide.role,
            selectedSourceType: slide.selected_source_type,
            sourcePreferenceOverride:
              slide.source_preference_override ?? "automatic",
          }))}
        />
      ) : null}
      {!isVideoCreative && (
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
      )}
      {!isVideoCreative && (
        <section className="mt-10">
          <Card className="p-6 lg:p-8">
            <div className="flex flex-wrap items-start justify-between gap-5">
              <div>
                <div className="mb-4 inline-flex size-11 items-center justify-center rounded-2xl bg-[#171716] text-white">
                  <Clapperboard size={20} />
                </div>
                <p className="eyebrow mb-3">AI video</p>
                <h2 className="text-2xl font-semibold tracking-[-.04em]">
                  Turn this creative into a video
                </h2>
                <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6c6962]">
                  AI video is prepared from this approved image, then assembled
                  with your brand and call to action. Every video stays in
                  review before it can be used or published.
                </p>
              </div>
              <span className="rounded-full bg-[#fff1ed] px-3 py-2 text-xs font-semibold text-[#96351f]">
                Approval required
              </span>
            </div>
            {pageState.video === "queued" && (
              <p
                role="status"
                className="mt-5 rounded-xl bg-[#e8f5e9] px-4 py-3 text-sm text-[#2e7d32]"
              >
                Your AI video is being prepared. We’ll keep it in review when it
                is ready.
              </p>
            )}
            <div className="mt-6 grid gap-3 md:grid-cols-2">
              <form
                action={requestAiVideo.bind(
                  null,
                  project.id,
                  "WAN_3_0",
                  "STANDARD",
                  "CLIP",
                )}
              >
                <Button
                  type="submit"
                  variant="outline"
                  className="h-auto w-full justify-between px-4 py-4 text-left"
                >
                  <span>
                    <span className="block">Wan 3.0 video</span>
                    <span className="mt-1 block text-xs font-normal text-[#77736b]">
                      One vertical clip
                    </span>
                  </span>
                  <span>10 credits</span>
                </Button>
              </form>
              <form
                action={requestAiVideo.bind(
                  null,
                  project.id,
                  "WAN_3_0",
                  "STANDARD",
                  "REEL",
                )}
              >
                <Button
                  type="submit"
                  variant="outline"
                  className="h-auto w-full justify-between px-4 py-4 text-left"
                >
                  <span>
                    <span className="block">Wan 3.0 Reel</span>
                    <span className="mt-1 block text-xs font-normal text-[#77736b]">
                      Branded clip, captions and CTA
                    </span>
                  </span>
                  <span>20 credits</span>
                </Button>
              </form>
              <form
                action={requestAiVideo.bind(null, project.id, "WAN_3_0_PRIME", "BETTER", "CLIP")}
              >
                <Button
                  type="submit"
                  variant="outline"
                  className="h-auto w-full justify-between px-4 py-4 text-left"
                >
                  <span>
                    <span className="block">Wan 3.0 Prime video</span>
                    <span className="mt-1 block text-xs font-normal text-[#77736b]">
                      One vertical clip
                    </span>
                  </span>
                  <span>20 credits</span>
                </Button>
              </form>
              <form
                action={requestAiVideo.bind(null, project.id, "WAN_3_0_PRIME", "BETTER", "REEL")}
              >
                <Button
                  type="submit"
                  variant="outline"
                  className="h-auto w-full justify-between px-4 py-4 text-left"
                >
                  <span>
                    <span className="block">Wan 3.0 Prime Reel</span>
                    <span className="mt-1 block text-xs font-normal text-[#77736b]">
                      Branded clip, captions and CTA
                    </span>
                  </span>
                  <span>35 credits</span>
                </Button>
              </form>
            </div>
            {signedAiVideos.length > 0 && (
              <div className="mt-7 grid gap-4 md:grid-cols-3">
                {signedAiVideos.map((video) => (
                  <div
                    key={video.id}
                    className="rounded-2xl border border-[#e5e2da] p-4"
                  >
                    <p className="text-sm font-semibold">
                      {video.provider_model === "alibaba/wan-3.0-prime"
                        ? "Wan 3.0 Prime"
                        : video.provider_model === "alibaba/wan-3.0"
                          ? "Wan 3.0"
                          : video.quality_tier === "BETTER"
                            ? "Better quality"
                            : "Standard AI video"}{" "}
                      · {video.product_type === "REEL" ? "Reel" : "Clip"}
                    </p>
                    <p className="mt-1 text-xs text-[#77736b]">
                      {video.status.replaceAll("_", " ")}
                    </p>
                    {video.videoUrl ? (
                      <video
                        className="mt-3 aspect-[9/16] w-full rounded-xl bg-[#171716] object-cover"
                        controls
                        src={video.videoUrl}
                      />
                    ) : null}
                    {video.safe_failure_code ? (
                      <p className="mt-3 text-xs leading-5 text-[#96351f]">
                        This video could not be completed. Your credits were
                        returned.
                      </p>
                    ) : null}
                    {video.status === "SUCCEEDED" &&
                    video.product_type === "REEL" ? (
                      <form
                        className="mt-3"
                        action={postAiReel.bind(null, project.id, video.id)}
                      >
                        <Button type="submit" size="sm" className="w-full">
                          Post this Reel
                        </Button>
                      </form>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </section>
      )}
      <section className="mt-10">
        <h2 className="text-2xl font-semibold tracking-[-.04em]">
          Version history
        </h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {signedVersions.map((version) => (
            <Card key={version.id} className="overflow-hidden">
              {version.assets?.mime_type?.startsWith("video/") ? (
                <video
                  className="aspect-square w-full object-cover"
                  src={version.imageUrl ?? undefined}
                  controls
                  playsInline
                />
              ) : (
                <img
                  className="aspect-square w-full object-cover"
                  src={version.imageUrl}
                  alt={`Version ${version.version_number} thumbnail`}
                />
              )}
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
