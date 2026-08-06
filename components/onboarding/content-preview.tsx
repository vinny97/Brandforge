import { CheckCircle2, LockKeyhole, Sparkles } from "lucide-react";
import { PreviewFeedbackControls } from "@/components/onboarding/preview-feedback-controls";
import { UpgradeMoment } from "@/components/onboarding/upgrade-moment";
import { canShowUpgradeMoment } from "@/lib/onboarding/conversion/quality-gate";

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
  image_url: string | null;
};

function teaserText(item: PreviewItem) {
  const raw = item.headline || item.topic || "Upcoming post";
  if (raw.length <= 42) return raw;
  return `${raw.slice(0, 42).trim()}…`;
}

function LockedPreviewCard({ item }: { item: PreviewItem }) {
  const teaser = teaserText(item);
  return (
    <article className="relative overflow-hidden rounded-2xl border border-[#e0dce3] bg-white p-5">
      <LockKeyhole
        className="absolute right-4 top-4 z-10 text-[#8a8391]"
        size={17}
      />
      <p className="pr-8 text-[11px] font-bold uppercase tracking-[.12em] text-[#8255a5]">
        {item.platform.replaceAll("_", " ")} · {item.content_pillar}
      </p>
      <div className="relative mt-4 aspect-[4/5] overflow-hidden rounded-xl bg-[linear-gradient(145deg,#3a3344,#6b4d82)]">
        <div className="absolute inset-0 bg-white/10 backdrop-blur-[6px]" />
        <div className="absolute inset-0 flex flex-col justify-end p-4">
          <p className="select-none text-lg font-semibold leading-snug tracking-[-.03em] text-white/40 blur-[1.5px]">
            {teaser}
          </p>
        </div>
        <div className="absolute inset-0 grid place-items-center">
          <span className="rounded-full bg-black/45 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[.12em] text-white">
            Locked
          </span>
        </div>
      </div>
      <p className="mt-3 text-sm font-medium text-[#302b34]">{teaser}</p>
      <p className="mt-1 text-xs text-[#8a8391]">
        Unlock to see full caption and creative
      </p>
    </article>
  );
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
      <div className="mx-auto max-w-2xl rounded-[28px] border border-[#e7e3ea] bg-white p-8 text-center shadow-[0_18px_50px_rgba(35,31,49,.07)]">
        <Sparkles className="mx-auto text-[#8255a5]" size={28} />
        <h1 className="mt-4 text-3xl font-semibold tracking-[-.05em]">
          Your content plan is being prepared.
        </h1>
        <p className="mt-3 text-sm leading-6 text-[#6c6962]">
          We&apos;re turning the business details we found into a varied set of
          personalised posts.
        </p>
      </div>
    );
  }

  const free = preview.items.filter(
    (item) =>
      item.access_state === "FREE_PREVIEW" || item.access_state === "UNLOCKED",
  );
  const locked = preview.items
    .filter((item) => item.access_state === "LOCKED")
    .slice(0, 10);
  const unlocked = locked.length === 0 && free.length > 0;
  const upgradeGate = canShowUpgradeMoment(free);
  const renderedCount = upgradeGate.renderedCount;
  const refining = free.length > 0 && !upgradeGate.ready;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mx-auto max-w-2xl text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#f1e7f8] text-[#794d98]">
          <Sparkles size={25} />
        </span>
        <p className="mt-5 text-xs font-bold uppercase tracking-[.16em] text-[#9161b0]">
          First content preview
        </p>
        <h1 className="mt-2 text-4xl font-semibold tracking-[-.055em]">
          {refining
            ? "We are refining your first posts."
            : unlocked
              ? "Your full content plan is unlocked."
              : "Your first posts are ready."}
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[#6c6962]">
          {refining
            ? "BrandForge is finishing brand-specific visuals for your strongest three directions. This page updates as each post completes."
            : "These posts are grounded in your business, offers and visual cues. Unlock a plan to edit, schedule and publish."}
        </p>
      </div>

      <section className="mt-9">
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold">
              {refining ? "Creating your posts" : "Your free preview"}
            </p>
            <p className="mt-1 text-xs text-[#777382]">
              Three varied posts — promo, education and brand story.
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1.5 text-xs font-bold ${
              refining
                ? "bg-[#fff0eb] text-[#9d402a]"
                : "bg-[#eaf7ee] text-[#2f7046]"
            }`}
          >
            {refining
              ? `${renderedCount} of ${Math.min(3, free.length)} rendered`
              : `${renderedCount} ready`}
          </span>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {free.map((item) => (
            <article
              key={item.id}
              className="rounded-[24px] border border-[#ded9e1] bg-white p-5 shadow-[0_12px_30px_rgba(35,31,49,.06)]"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-[.12em] text-[#8255a5]">
                <span>{item.platform.replaceAll("_", " ")}</span>
                <span>{item.format.replaceAll("_", " ")}</span>
              </div>
              <div className="relative mt-6 aspect-[4/5] overflow-hidden rounded-2xl bg-[linear-gradient(135deg,#2c2633,#8255a5)] text-white">
                {item.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.image_url}
                    alt={`Preview for ${item.headline ?? item.topic}`}
                    className="size-full object-cover"
                  />
                ) : (
                  <div className="flex size-full flex-col justify-end p-5">
                    <p className="text-[11px] font-bold uppercase tracking-[.13em] text-white/60">
                      {item.content_pillar}
                    </p>
                    <h2 className="mt-3 text-2xl font-semibold leading-tight tracking-[-.04em]">
                      {item.headline}
                    </h2>
                    <p className="mt-6 text-xs text-white/70">
                      {item.project_status &&
                      !["READY"].includes(item.project_status)
                        ? "Creating your on-brand visual…"
                        : "BrandForge preview"}
                    </p>
                  </div>
                )}
              </div>
              <p className="mt-5 text-sm leading-6 text-[#4f4955]">
                {item.caption}
              </p>
              <div className="mt-5 flex items-center gap-2 text-xs font-semibold text-[#39734b]">
                <CheckCircle2 size={15} /> {item.rationale}
              </div>
              <PreviewFeedbackControls
                previewItemId={item.id}
                swipeEnabled={swipeEnabled}
              />
            </article>
          ))}
        </div>
      </section>

      {locked.length > 0 ? (
        <section className="mt-10">
          <div className="mb-4">
            <p className="text-sm font-semibold">
              Your next {locked.length} posts are ready
            </p>
            <p className="mt-1 text-xs text-[#777382]">
              Choose a plan to unlock, edit and schedule them.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {locked.map((item) => (
              <LockedPreviewCard key={item.id} item={item} />
            ))}
          </div>
        </section>
      ) : null}

      {!unlocked && upgradeGate.ready ? (
        <UpgradeMoment
          brandId={brandId}
          plannedIdeaCount={Math.max(plannedIdeaCount, locked.length)}
          renderedFreeCount={renderedCount}
        />
      ) : null}

      {!unlocked && !upgradeGate.ready ? (
        <p className="mt-8 text-center text-sm text-[#6c6962]">
          {free.length === 0
            ? "We are still gathering enough brand detail to create your first posts. You can refine your profile and try again."
            : "Unlock appears once three finished posts with brand-specific visuals are ready."}
        </p>
      ) : null}
    </div>
  );
}
