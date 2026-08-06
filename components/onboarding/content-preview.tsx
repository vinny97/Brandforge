import { CheckCircle2, Loader2, LockKeyhole, RefreshCw, Sparkles } from "lucide-react";
import { PreviewFeedbackControls } from "@/components/onboarding/preview-feedback-controls";
import { UpgradeMoment } from "@/components/onboarding/upgrade-moment";
import { canShowUpgradeMoment } from "@/lib/onboarding/conversion/quality-gate";
import {
  FREE_PREVIEW_RENDER_COUNT,
  LOCKED_PLAN_PLUS_COUNT,
} from "@/lib/onboarding/conversion/free-preview-policy";
import { previewLoadingLabel } from "@/lib/onboarding/preview-writeback";
import {
  beginPreviewUpgrade,
  retryOnboardingPreview,
} from "@/app/actions/onboarding-preview";

type PreviewItem = {
  id: string;
  project_id: string | null;
  platform: string;
  format: string;
  objective: string;
  content_pillar: string;
  topic: string;
  headline: string | null;
  caption: string | null;
  cta: string | null;
  rationale: string;
  recommended_day: number | null;
  access_state: string;
  project_status: string | null;
  generation_status?: string | null;
  image_url: string | null;
  is_final_copy?: boolean;
  visual_treatment_label?: string | null;
  final_asset_id?: string | null;
};

function teaserText(item: PreviewItem) {
  const raw = item.headline || item.topic || "Upcoming post";
  if (raw.length <= 42) return raw;
  return `${raw.slice(0, 42).trim()}…`;
}

/** Third grid slot: locked teaser that sells the rest of the plan (+20 more). */
function LockedPlanTeaserCard({
  brandId,
  sample,
  plusCount = LOCKED_PLAN_PLUS_COUNT,
}: {
  brandId: string;
  sample?: PreviewItem | null;
  plusCount?: number;
}) {
  const teaser = sample
    ? teaserText(sample)
    : "Your next brand posts";
  return (
    <article className="relative overflow-hidden rounded-[24px] border border-[#ded9e1] bg-white/97 p-4 shadow-[0_14px_36px_rgba(35,31,49,.08)] sm:p-5">
      <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-[.12em] text-[#8255a5]">
        <span>{sample?.platform?.replaceAll("_", " ") ?? "Instagram"}</span>
        <span className="inline-flex items-center gap-1 text-[#8a8391]">
          <LockKeyhole size={12} /> Locked
        </span>
      </div>
      <div className="relative mt-3 flex aspect-[4/5] flex-col items-center justify-center overflow-hidden rounded-2xl bg-[linear-gradient(145deg,#2f2a38,#5c4670)] px-5 text-center text-white">
        <div className="absolute inset-0 bg-white/10 backdrop-blur-[5px]" />
        <p className="absolute inset-x-5 bottom-16 select-none text-left text-xl font-semibold leading-snug tracking-[-.03em] text-white/35 blur-[1.5px]">
          {teaser}
        </p>
        <div className="relative z-10 flex flex-col items-center gap-2">
          <span className="grid size-12 place-items-center rounded-full bg-black/40">
            <LockKeyhole size={22} />
          </span>
          <p className="text-2xl font-semibold tracking-[-.04em]">
            +{plusCount} more
          </p>
          <p className="max-w-[12rem] text-xs leading-5 text-white/75">
            Unlock your full plan to open the rest of your posts.
          </p>
        </div>
      </div>
      <form action={beginPreviewUpgrade} className="mt-3">
        <input type="hidden" name="brandId" value={brandId} />
        <button
          type="submit"
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[#201f29] px-4 text-xs font-bold text-white"
        >
          Unlock plan <LockKeyhole size={14} />
        </button>
      </form>
    </article>
  );
}

function freeCardState(item: PreviewItem): "ready" | "loading" | "failed" {
  const projectStatus = (item.project_status ?? "").toUpperCase();
  const generationStatus = (item.generation_status ?? "").toUpperCase();
  if (projectStatus === "FAILED" || generationStatus === "FAILED")
    return "failed";
  const hasImage = Boolean(item.image_url?.trim());
  const finalCopy =
    item.is_final_copy === true ||
    generationStatus === "MEDIA_READY" ||
    generationStatus === "COMPLETE";
  if (hasImage && finalCopy && projectStatus === "READY") return "ready";
  if (hasImage && finalCopy) return "ready";
  return "loading";
}

function FreePreviewCard({
  item,
  brandId,
  swipeEnabled = false,
}: {
  item: PreviewItem;
  brandId: string;
  swipeEnabled?: boolean;
}) {
  const state = freeCardState(item);
  const loadingLabel = previewLoadingLabel({
    format: item.format,
    contentPillar: item.content_pillar,
    visualTreatmentLabel: item.visual_treatment_label,
  });

  if (state === "ready" && item.image_url) {
    return (
      <article className="rounded-[24px] border border-[#ded9e1] bg-white/97 p-4 shadow-[0_14px_36px_rgba(35,31,49,.08)] backdrop-blur-sm sm:p-5">
        <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-[.12em] text-[#8255a5]">
          <span>{item.platform.replaceAll("_", " ")}</span>
          <span>{item.format.replaceAll("_", " ")}</span>
        </div>
        <div className="relative mt-3 aspect-[4/5] overflow-hidden rounded-2xl bg-[#2c2633] text-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={item.image_url}
            alt={`Preview for ${item.headline ?? item.topic}`}
            className="size-full object-cover"
          />
        </div>
        {item.headline ? (
          <p className="mt-3 text-sm font-semibold leading-snug text-[#2a2430]">
            {item.headline}
          </p>
        ) : null}
        {item.caption ? (
          <p className="mt-2 line-clamp-3 text-sm leading-6 text-[#4f4955]">
            {item.caption}
          </p>
        ) : null}
        <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-[#39734b]">
          <CheckCircle2 size={15} className="shrink-0" />
          <span className="line-clamp-2">{item.rationale}</span>
        </div>
        <PreviewFeedbackControls
          previewItemId={item.id}
          swipeEnabled={swipeEnabled}
        />
      </article>
    );
  }

  if (state === "failed") {
    return (
      <article className="rounded-[24px] border border-[#f0d9d3] bg-white/97 p-4 shadow-[0_14px_36px_rgba(35,31,49,.06)] sm:p-5">
        <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-[.12em] text-[#a45a48]">
          <span>{item.platform.replaceAll("_", " ")}</span>
          <span>Needs retry</span>
        </div>
        <div className="relative mt-3 flex aspect-[4/5] flex-col items-center justify-center gap-3 overflow-hidden rounded-2xl bg-[linear-gradient(160deg,#3a3036,#6a4550)] px-6 text-center text-white">
          <RefreshCw size={22} className="text-white/80" />
          <p className="text-base font-semibold tracking-[-.03em]">
            This post needs another attempt
          </p>
          <p className="text-xs leading-5 text-white/70">
            Generation did not finish. Retry this free preview.
          </p>
          <form action={retryOnboardingPreview}>
            <input type="hidden" name="brandId" value={brandId} />
            <input type="hidden" name="mode" value="failed_only" />
            <button
              type="submit"
              className="mt-1 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#6b3a32]"
            >
              Retry post
            </button>
          </form>
        </div>
      </article>
    );
  }

  // Loading: never show polished seed copy as if it were the finished post.
  return (
    <article className="rounded-[24px] border border-[#ded9e1] bg-white/97 p-4 shadow-[0_14px_36px_rgba(35,31,49,.06)] sm:p-5">
      <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-[.12em] text-[#8255a5]">
        <span>{item.platform.replaceAll("_", " ")}</span>
        <span>{item.format.replaceAll("_", " ")}</span>
      </div>
      <div className="relative mt-3 flex aspect-[4/5] flex-col items-center justify-center gap-3 overflow-hidden rounded-2xl bg-[linear-gradient(145deg,#2f2a38,#5c4670)] px-6 text-center text-white">
        <span className="absolute inset-0 animate-pulse bg-white/5" />
        <Loader2 size={22} className="relative animate-spin text-white/85" />
        <p className="relative text-base font-semibold tracking-[-.03em]">
          {loadingLabel}
        </p>
        <p className="relative text-xs leading-5 text-white/65">
          Brand-specific visual in progress — this is not the final post.
        </p>
      </div>
      <p className="mt-3 text-sm text-[#8a8391]">
        {item.visual_treatment_label || item.content_pillar}
      </p>
    </article>
  );
}

function statusCopy(input: {
  refining: boolean;
  unlocked: boolean;
  freeLength: number;
  renderedCount: number;
}) {
  if (input.refining) {
    return {
      eyebrow: "First content preview",
      title: "Creating your first posts",
      detail: "Visuals update here as each one finishes.",
      badge: `${input.renderedCount} of ${Math.min(FREE_PREVIEW_RENDER_COUNT, input.freeLength || FREE_PREVIEW_RENDER_COUNT)} rendered`,
      badgeTone: "warm" as const,
    };
  }
  if (input.unlocked) {
    return {
      eyebrow: "Content plan unlocked",
      title: "Your full plan is ready",
      detail: "Edit, schedule and publish when you are ready.",
      badge: `${input.renderedCount} ready`,
      badgeTone: "green" as const,
    };
  }
  return {
    eyebrow: "First content preview",
    title: "Your first posts are ready",
    detail: `Two free posts to review — unlock for +${LOCKED_PLAN_PLUS_COUNT} more ideas.`,
    badge: `${input.renderedCount} ready`,
    badgeTone: "green" as const,
  };
}

export function ContentPreview({
  brandId,
  preview,
  swipeEnabled = false,
  plannedIdeaCount = 0,
}: {
  brandId: string;
  preview: { period_label: string; items: PreviewItem[] } | null;
  swipeEnabled?: boolean;
  plannedIdeaCount?: number;
}) {
  if (!preview) {
    return (
      <div className="mx-auto flex min-h-[min(70dvh,640px)] w-full max-w-2xl flex-1 flex-col items-center justify-center">
        <div className="w-full rounded-[28px] border border-[#e7e3ea] bg-white/95 p-8 text-center shadow-[0_18px_50px_rgba(35,31,49,.07)] backdrop-blur-sm">
          <Sparkles className="mx-auto text-[#8255a5]" size={28} />
          <h1 className="mt-4 text-2xl font-semibold tracking-[-.05em] sm:text-3xl">
            Your content plan is being prepared.
          </h1>
          <p className="mt-3 text-sm leading-6 text-[#6c6962]">
            We&apos;re turning the business details we found into a varied set
            of personalised posts.
          </p>
        </div>
      </div>
    );
  }

  const free = preview.items
    .filter(
      (item) =>
        item.access_state === "FREE_PREVIEW" || item.access_state === "UNLOCKED",
    )
    .slice(0, FREE_PREVIEW_RENDER_COUNT);
  const locked = preview.items.filter((item) => item.access_state === "LOCKED");
  const lockedSample = locked[0] ?? null;
  const unlocked = locked.length === 0 && free.length > 0;
  const upgradeGate = canShowUpgradeMoment(free);
  const renderedCount = upgradeGate.renderedCount;
  const refining = free.length > 0 && !upgradeGate.ready;
  const status = statusCopy({
    refining,
    unlocked,
    freeLength: free.length,
    renderedCount,
  });
  const plusCount = Math.max(
    LOCKED_PLAN_PLUS_COUNT,
    plannedIdeaCount,
    locked.length,
  );

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col">
      <div className="sticky top-0 z-20 -mx-1 mb-3 rounded-2xl border border-[#e8e3ea]/80 bg-[#faf9f5]/88 px-3 py-2.5 shadow-[0_8px_24px_rgba(35,31,49,.05)] backdrop-blur-md sm:mx-0 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#f1e7f8] text-[#794d98]">
              <Sparkles size={15} />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[.14em] text-[#9161b0]">
                {status.eyebrow}
              </p>
              <p className="truncate text-sm font-semibold tracking-[-.02em] text-[#171716]">
                {status.title}
                <span className="hidden font-normal text-[#6c6962] sm:inline">
                  {" "}
                  · {status.detail}
                </span>
              </p>
            </div>
          </div>
          <span
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${
              status.badgeTone === "warm"
                ? "bg-[#fff0eb] text-[#9d402a]"
                : "bg-[#eaf7ee] text-[#2f7046]"
            }`}
          >
            {status.badge}
          </span>
        </div>
      </div>

      <section
        aria-label="Your free preview posts"
        className="flex min-h-[min(72dvh,760px)] flex-1 flex-col justify-center"
      >
        <div className="grid gap-4 md:grid-cols-3">
          {free.map((item) => (
            <FreePreviewCard
              key={item.id}
              item={item}
              brandId={brandId}
              swipeEnabled={swipeEnabled}
            />
          ))}
          {!unlocked ? (
            <LockedPlanTeaserCard
              brandId={brandId}
              sample={lockedSample}
              plusCount={plusCount}
            />
          ) : null}
        </div>
      </section>

      {!unlocked && upgradeGate.ready ? (
        <UpgradeMoment
          brandId={brandId}
          plannedIdeaCount={plusCount}
          renderedFreeCount={renderedCount}
        />
      ) : null}

      {!unlocked && !upgradeGate.ready ? (
        <p className="mt-6 pb-4 text-center text-sm text-[#6c6962]">
          {free.length === 0
            ? "We are still gathering enough brand detail to create your first posts. You can refine your profile and try again."
            : `Unlock appears once ${FREE_PREVIEW_RENDER_COUNT} finished posts with brand-specific visuals are ready.`}
        </p>
      ) : null}
    </div>
  );
}
