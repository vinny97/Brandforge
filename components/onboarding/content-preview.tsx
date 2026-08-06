import { Loader2, LockKeyhole, RefreshCw, Sparkles } from "lucide-react";
import { InstagramPostMockup } from "@/components/onboarding/instagram-post-mockup";
import { UpgradeMoment } from "@/components/onboarding/upgrade-moment";
import { canShowUpgradeMoment } from "@/lib/onboarding/conversion/quality-gate";
import {
  FREE_PREVIEW_RENDER_COUNT,
  LOCKED_PLAN_PLUS_COUNT,
  LOCKED_PLAN_VISIBLE_COUNT,
  freePreviewPurposeLabel,
} from "@/lib/onboarding/conversion/free-preview-policy";
import { previewLoadingLabel } from "@/lib/onboarding/preview-writeback";
import { retryOnboardingPreview } from "@/app/actions/onboarding-preview";
import { OnboardingSubmitButton } from "@/components/onboarding/onboarding-submit-button";

function isInstagramPlatform(platform?: string | null) {
  return (platform ?? "").toUpperCase().includes("INSTAGRAM");
}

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

/** Compact locked card — proves plan value without exposing full creative. */
function LockedPlanCard({ item }: { item: PreviewItem }) {
  const teaser = teaserText(item);
  return (
    <article className="relative overflow-hidden rounded-2xl border border-[#e0dce3] bg-white/95 p-3.5 shadow-[0_8px_22px_rgba(35,31,49,.05)]">
      <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-[.12em] text-[#8255a5]">
        <span className="truncate">
          {item.platform.replaceAll("_", " ")} · {item.format.replaceAll("_", " ")}
        </span>
        <LockKeyhole size={13} className="shrink-0 text-[#8a8391]" />
      </div>
      <div className="relative mt-2.5 aspect-[4/5] overflow-hidden rounded-xl bg-[linear-gradient(145deg,#3a3344,#6b4d82)]">
        <div className="absolute inset-0 bg-white/10 backdrop-blur-[5px]" />
        <p className="absolute inset-x-3 bottom-10 select-none text-base font-semibold leading-snug tracking-[-.03em] text-white/40 blur-[1.5px]">
          {teaser}
        </p>
        <div className="absolute inset-0 grid place-items-center">
          <span className="rounded-full bg-black/45 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[.12em] text-white">
            Locked
          </span>
        </div>
      </div>
      <p className="mt-2 line-clamp-1 text-xs font-medium text-[#302b34]">
        {teaser}
      </p>
      <p className="mt-0.5 line-clamp-1 text-[11px] text-[#8a8391]">
        {item.content_pillar}
      </p>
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
  brandName,
}: {
  item: PreviewItem;
  brandId: string;
  brandName?: string | null;
}) {
  const state = freeCardState(item);
  const loadingLabel = previewLoadingLabel({
    format: item.format,
    contentPillar: item.content_pillar,
    visualTreatmentLabel: item.visual_treatment_label,
  });
  const useInstagramMock = isInstagramPlatform(item.platform);

  const purpose = freePreviewPurposeLabel(
    item.visual_treatment_label,
    item.content_pillar,
  );

  if (useInstagramMock) {
    return (
      <div className="flex flex-col items-center gap-2">
        <p className="w-full max-w-[340px] text-center text-[11px] font-bold uppercase tracking-[.12em] text-[#8255a5]">
          {purpose}
        </p>
        <InstagramPostMockup
          brandName={brandName}
          imageUrl={state === "ready" ? item.image_url : null}
          caption={item.caption}
          headline={item.headline}
          format={item.format}
          state={state === "ready" && item.image_url ? "ready" : state}
          loadingLabel={loadingLabel}
        />
        {state === "failed" ? (
          <form action={retryOnboardingPreview} className="w-full max-w-[340px]">
            <input type="hidden" name="brandId" value={brandId} />
            <input type="hidden" name="mode" value="failed_only" />
            <OnboardingSubmitButton
              label="Retry post"
              pendingLabel="Retrying this post…"
              variant="outline"
              className="h-10 w-full border-[#f0d9d3] text-xs font-bold text-[#6b3a32] sm:w-full"
            />
          </form>
        ) : (
          <p className="text-center text-[11px] text-[#8a8391]">
            Created from what we learned about your brand
          </p>
        )}
      </div>
    );
  }

  if (state === "ready" && item.image_url) {
    return (
      <article className="rounded-[24px] border border-[#ded9e1] bg-white/97 p-4 shadow-[0_14px_36px_rgba(35,31,49,.08)] backdrop-blur-sm sm:p-5">
        <p className="text-[11px] font-bold uppercase tracking-[.12em] text-[#8255a5]">
          {purpose}
        </p>
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-[.12em] text-[#a89bb0]">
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
        <p className="mt-3 text-xs leading-5 text-[#8a8391]">
          Created from what we learned about your brand
        </p>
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
          <form action={retryOnboardingPreview} className="mt-1">
            <input type="hidden" name="brandId" value={brandId} />
            <input type="hidden" name="mode" value="failed_only" />
            <OnboardingSubmitButton
              label="Retry post"
              pendingLabel="Retrying this post…"
              className="h-10 bg-white px-4 text-xs font-bold text-[#6b3a32] hover:bg-[#fff8f5]"
            />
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
    detail: `Two posts that prove we understand your business — unlock +${LOCKED_PLAN_PLUS_COUNT} more ideas.`,
    badge: `${input.renderedCount} ready`,
    badgeTone: "green" as const,
  };
}

export function ContentPreview({
  brandId,
  brandName,
  preview,
  plannedIdeaCount = 0,
}: {
  brandId: string;
  brandName?: string | null;
  preview: { period_label: string; items: PreviewItem[] } | null;
  /** @deprecated Feedback/approve controls were removed from free preview. */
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
  const lockedVisible = locked.slice(0, LOCKED_PLAN_VISIBLE_COUNT);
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
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col pb-8">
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

      <section aria-label="Your free preview posts" className="mt-2">
        <p className="mb-3 text-center text-sm text-[#6c6962]">
          Two examples based on your business — not generic templates.
        </p>
        <div className="mx-auto grid max-w-3xl gap-5 sm:grid-cols-2">
          {free.map((item) => (
            <FreePreviewCard
              key={item.id}
              item={item}
              brandId={brandId}
              brandName={brandName}
            />
          ))}
        </div>
      </section>

      {!unlocked && lockedVisible.length > 0 ? (
        <section aria-label="Locked content plan" className="mt-10">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[#2a2430]">
                Your full content plan
              </p>
              <p className="mt-1 text-xs text-[#777382]">
                +{plusCount} more ideas planned. Unlock to open, edit and
                schedule them.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f1e7f8] px-3 py-1 text-[11px] font-bold text-[#794d98]">
              <LockKeyhole size={12} /> Locked
            </span>
          </div>
          <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
            {lockedVisible.map((item) => (
              <LockedPlanCard key={item.id} item={item} />
            ))}
          </div>
        </section>
      ) : null}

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
