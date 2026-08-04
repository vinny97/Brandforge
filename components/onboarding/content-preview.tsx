import Link from "next/link";
import { ArrowRight, CheckCircle2, LockKeyhole, Sparkles } from "lucide-react";
import { PreviewFeedbackControls } from "@/components/onboarding/preview-feedback-controls";
import { beginPreviewUpgrade } from "@/app/actions/onboarding-preview";
import { customerCopyForPlannedIdeas } from "@/lib/onboarding/conversion/copy";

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

export function ContentPreview({
  brandId,
  preview,
  swipeEnabled = false,
}: {
  brandId: string;
  preview: { period_label: string; items: PreviewItem[] } | null;
  swipeEnabled?: boolean;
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
  const locked = preview.items.filter((item) => item.access_state === "LOCKED");
  const unlocked = locked.length === 0;
  const renderedCount = free.filter((item) => item.image_url).length;
  const refining = free.length > 0 && renderedCount < Math.min(3, free.length);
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
            ? "We’re refining your first posts."
            : unlocked
              ? "Your full content plan is unlocked."
              : "Your next two weeks of content are ready."}
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[#6c6962]">
          {refining
            ? "BrandForge is finishing brand-specific visuals for your strongest three directions. This page updates as each post completes."
            : "These first posts are grounded in the business, offers and visual cues found on your website. You can refine your profile at any time."}
        </p>
      </div>

      <section className="mt-9">
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold">
              {refining ? "Creating your posts" : "Ready to use"}
            </p>
            <p className="mt-1 text-xs text-[#777382]">
              Three varied posts, selected for relevance and value.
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
              : `${free.length} unlocked`}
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

      {!unlocked && (
        <section className="mt-10 rounded-[28px] border border-[#2a2630] bg-[#201f29] p-6 text-white shadow-[0_18px_50px_rgba(35,31,49,.16)] sm:p-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-[.16em] text-[#ffb49f]">
                The rest is already planned
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-[-.045em]">
                {customerCopyForPlannedIdeas(locked.length, 0)}
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-white/70">
                These are planned content ideas with topics, formats and
                timing—not all fully rendered yet. Unlock to open the full plan,
                edit, schedule and publish from BrandForge after you connect
                channels.
              </p>
            </div>
            <form action={beginPreviewUpgrade}>
              <input type="hidden" name="brandId" value={brandId} />
              <button
                type="submit"
                className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-[#201f29]"
              >
                Unlock all content <LockKeyhole size={16} />
              </button>
            </form>
          </div>
        </section>
      )}

      {locked.length > 0 && (
        <section className="mt-8">
          <div className="mb-4">
            <p className="text-sm font-semibold">Prepared for your plan</p>
            <p className="mt-1 text-xs text-[#777382]">
              Each card has a real topic, format and recommended place in your
              calendar.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {locked.map((item) => (
              <article
                key={item.id}
                className="relative overflow-hidden rounded-2xl border border-[#e0dce3] bg-white p-5"
              >
                <LockKeyhole
                  className="absolute right-4 top-4 text-[#8a8391]"
                  size={17}
                />
                <p className="pr-8 text-[11px] font-bold uppercase tracking-[.12em] text-[#8255a5]">
                  {item.platform.replaceAll("_", " ")} ·{" "}
                  {item.format.replaceAll("_", " ")}
                </p>
                <h3 className="mt-3 text-lg font-semibold leading-6 text-[#302b34]">
                  {item.topic}
                </h3>
                <p className="mt-2 text-sm text-[#6c6962]">{item.objective}</p>
                <div className="mt-4 flex items-center justify-between border-t border-[#eeeaf0] pt-3 text-xs text-[#777382]">
                  <span>{item.content_pillar}</span>
                  <span>Day {item.recommended_day ?? "—"}</span>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
        <Link
          href={`/app/onboarding?brandId=${encodeURIComponent(brandId)}&step=channels`}
          className="inline-flex h-12 items-center gap-2 rounded-full bg-[#201f29] px-6 font-semibold text-white"
        >
          Continue to channels <ArrowRight size={17} />
        </Link>
        <span className="text-xs text-[#777382]">
          Connect accounts next, or skip and choose automation.
        </span>
      </div>
    </div>
  );
}
