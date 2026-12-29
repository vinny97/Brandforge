import { Loader2, LockKeyhole, RefreshCw } from "lucide-react";
import { InstagramPostMockup } from "@/components/onboarding/instagram-post-mockup";
import {
  FacebookPostMockup,
  LinkedInPostMockup,
  TikTokVideoMockup,
  XPostMockup,
} from "@/components/onboarding/platform-post-mockups";
import { UpgradeMoment } from "@/components/onboarding/upgrade-moment";
import { PreviewPostCarousel } from "@/components/onboarding/preview-post-carousel";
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

function normalizedPlatform(
  platform?: string | null,
): "INSTAGRAM" | "TIKTOK" | "LINKEDIN" | "X" | "FACEBOOK" | "OTHER" {
  const upper = (platform ?? "").toUpperCase();
  if (upper.includes("TIKTOK")) return "TIKTOK";
  if (upper.includes("LINKEDIN")) return "LINKEDIN";
  if (upper === "X" || upper.includes("TWITTER")) return "X";
  if (upper.includes("FACEBOOK")) return "FACEBOOK";
  if (upper.includes("INSTAGRAM")) return "INSTAGRAM";
  return "OTHER";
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

function cleanCustomerRationale(raw?: string | null): string {
  const text = (raw ?? "").trim();
  if (!text) return "Built around your business details, audience, and brand direction.";
  const cleaned = text
    .replace(/Backend seasonal intelligence suggested this angle:[^.]*\.\s*/gi, "")
    .replace(/Curated seasonal concept\s*[—–-]\s*final copy must stay grounded in verified offerings\.?\s*/gi, "")
    .replace(/Rendered as a branded Hyperframes video reel with background music\.?\s*/gi, "")
    .replace(/Visual:\s*[^.]+\.?\s*/gi, "")
    .replace(/Selected from a concrete opportunity found in the business website scan\.?\s*/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return (
    cleaned ||
    "Crafted to showcase what makes your business stand out to new customers."
  );
}

function whyThisPostExists(item: PreviewItem) {
  return cleanCustomerRationale(item.rationale);
}

function sourceSummary(item: PreviewItem) {
  const label = item.visual_treatment_label?.toLowerCase() ?? "";
  if (/upload|real|photo|asset|venue|product/.test(label)) {
    return "Uses your selected visual direction and verified business details";
  }
  if (/ai/.test(label)) {
    return "Uses verified business details with an AI-assisted visual treatment";
  }
  return "Uses your business facts, content goal and brand direction";
}

/** Compact locked card — proves plan value without exposing full creative. */
function LockedPlanCard({ item }: { item: PreviewItem }) {
  const teaser = teaserText(item);
  return (
    <article className="relative overflow-hidden rounded-2xl border border-[#18181B]/[0.09] bg-white p-3.5 shadow-[0_1px_2px_rgba(24,24,27,0.03)]">
      <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#71717A]">
        <span className="truncate">
          {item.platform.replaceAll("_", " ")} ·{" "}
          {item.format.replaceAll("_", " ")}
        </span>
        <LockKeyhole size={13} className="shrink-0 text-[#71717A]" />
      </div>
      <div className="relative mt-2.5 aspect-[4/5] overflow-hidden rounded-xl bg-[#18181B]">
        <p className="absolute inset-x-3 bottom-10 select-none text-base font-semibold leading-snug tracking-[-.02em] text-white/25 blur-[1.5px]">
          {teaser}
        </p>
        <div className="absolute inset-0 grid place-items-center">
          <span className="rounded-lg border border-white/15 bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white">
            Locked
          </span>
        </div>
      </div>
      <p className="mt-2 line-clamp-1 text-xs font-medium text-[#18181B]">
        {teaser}
      </p>
      <p className="mt-0.5 line-clamp-1 text-[11px] text-[#71717A]">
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
  if (hasImage && finalCopy) return "ready";
  // Generation finished (or the project is READY) but no image resolved —
  // e.g. the signed URL / storage hydration failed. Showing "loading" forever
  // is a dead end for the client; surface it as retryable instead.
  if (!hasImage && (finalCopy || projectStatus === "READY")) return "failed";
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
    generationStatus: item.generation_status,
    projectStatus: item.project_status,
  });
  const platformKey = normalizedPlatform(item.platform);

  const purpose = freePreviewPurposeLabel(
    item.visual_treatment_label,
    item.content_pillar,
  );

  if (platformKey !== "OTHER") {
    const mockupProps = {
      brandName,
      imageUrl: state === "ready" ? item.image_url : null,
      caption: item.caption,
      headline: item.headline,
      format: item.format,
      state: (state === "ready" && item.image_url ? "ready" : state) as
        | "ready"
        | "loading"
        | "failed",
      loadingLabel,
    };
    return (
      <div className="flex flex-col items-center gap-2">
        {platformKey === "TIKTOK" ? (
          <TikTokVideoMockup {...mockupProps} />
        ) : platformKey === "LINKEDIN" ? (
          <LinkedInPostMockup {...mockupProps} />
        ) : platformKey === "X" ? (
          <XPostMockup {...mockupProps} />
        ) : platformKey === "FACEBOOK" ? (
          <FacebookPostMockup {...mockupProps} />
        ) : (
          <InstagramPostMockup {...mockupProps} />
        )}
        {state === "failed" ? (
          <form
            action={retryOnboardingPreview}
            className="w-full max-w-[340px]"
          >
            <input type="hidden" name="brandId" value={brandId} />
            <input type="hidden" name="mode" value="failed_only" />
            <OnboardingSubmitButton
              label="Retry post"
              pendingLabel="Retrying this post…"
              variant="outline"
              className="h-10 w-full border-[#18181B]/15 text-xs font-semibold text-[#18181B] sm:w-full"
            />
          </form>
        ) : null}
      </div>
    );
  }

  if (state === "ready" && item.image_url) {
    return (
      <article className="rounded-2xl border border-[#18181B]/[0.09] bg-white p-4 shadow-[0_1px_2px_rgba(24,24,27,0.03)] sm:p-5">
        <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#71717A]">
          <span>{item.platform.replaceAll("_", " ")}</span>
          <span>{item.format.replaceAll("_", " ")}</span>
        </div>
        <div
          className={`relative mt-3 ${
            item.format === "SHORT_REEL" ? "aspect-[9/16]" : "aspect-[4/5]"
          } overflow-hidden rounded-2xl bg-[#2c2633] text-white`}
        >
          {item.format === "SHORT_REEL" || /\.mp4(\?|$)/i.test(item.image_url) ? (
            <video
              src={item.image_url}
              controls
              playsInline
              loop
              className="size-full object-cover"
            />
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={item.image_url}
              alt={`Preview for ${item.headline ?? item.topic}`}
              className="size-full object-cover"
            />
          )}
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
        <div className="mt-3 rounded-xl border border-[#ebe6ea] bg-[#fdfcff] p-3">
          <p className="text-xs font-semibold text-[#51485a]">
            Why this exists
          </p>
          <p className="mt-1 text-xs leading-5 text-[#77707d]">
            {whyThisPostExists(item)}
          </p>
          <p className="mt-2 text-[11px] font-medium text-[#8a8391]">
            {sourceSummary(item)}
          </p>
        </div>
        <p className="mt-3 text-xs font-medium text-[#6c596f]">
          You&apos;ll be able to change the headline, CTA, image and tone in the
          BrandForge editor after unlocking.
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
  brandName?: string | null;
}) {
  const total = Math.min(
    FREE_PREVIEW_RENDER_COUNT,
    input.freeLength || FREE_PREVIEW_RENDER_COUNT,
  );
  const brandBit = input.brandName
    ? `Built for ${input.brandName} using your website, brand and content goals.`
    : "Built from your website, brand and content goals.";

  if (input.refining) {
    return {
      title: "Creating your first posts",
      detail: brandBit,
      badge:
        input.renderedCount === 0
          ? `Creating ${total} posts`
          : `${input.renderedCount} of ${total} ready`,
      badgeTone: "warm" as const,
    };
  }
  if (input.unlocked) {
    return {
      title: "Your full plan is ready",
      detail: "Edit, schedule and publish when you are ready.",
      badge: `${input.renderedCount} posts ready ✓`,
      badgeTone: "green" as const,
    };
  }
  return {
    title: "Your first posts are ready",
    detail: brandBit,
    badge:
      input.renderedCount >= total
        ? `${total} posts ready ✓`
        : `${input.renderedCount} of ${total} ready`,
    badgeTone: "green" as const,
  };
}

export type ContentPreviewBrandSummary = {
  industry?: string | null;
  shortDescription?: string | null;
  websiteUrl?: string | null;
  primaryColour?: string | null;
  accentColour?: string | null;
  offerings?: string[];
};

export function ContentPreview({
  brandId,
  brandName,
  brandSummary,
  preview,
  plannedIdeaCount = 0,
  showUpgrade = true,
}: {
  brandId: string;
  brandName?: string | null;
  brandSummary?: ContentPreviewBrandSummary | null;
  preview: { period_label: string; items: PreviewItem[] } | null;
  /** @deprecated Feedback/approve controls were removed from free preview. */
  swipeEnabled?: boolean;
  plannedIdeaCount?: number;
  /** The checkout page owns purchase controls when it embeds this preview. */
  showUpgrade?: boolean;
}) {
  if (!preview) {
    return (
      <div className="mx-auto w-full max-w-3xl rounded-2xl border border-[#18181B]/[0.09] bg-white p-6 shadow-[0_1px_2px_rgba(24,24,27,0.03)] sm:p-8">
        <div className="text-center">
          <p className="text-[12px] font-medium text-[#EA5837]">
            Preparing your first posts
          </p>
          <h2 className="mt-2 font-serif text-[1.75rem] font-normal leading-[1.1] tracking-[-0.02em] text-[#18181B] sm:text-[2.1rem]">
            Building your personalised posts
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#52525B]">
            We&apos;re turning your confirmed business details into finished
            image posts for your first week of content. They will appear here
            automatically.
          </p>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {[
            "Your business, made clear",
            "Useful content for your audience",
            "A reason to get in touch",
          ].map((label, index) => (
            <div
              key={label}
              className="rounded-2xl border border-[#18181B]/[0.08] bg-[#FAF9F7] p-3"
            >
              <p className="text-center text-[11px] font-medium text-[#52525B]">
                {label}
              </p>
              <div className="relative mt-3 aspect-[4/5] overflow-hidden rounded-xl bg-[#EAE6DF]">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/70 to-transparent animate-[scan-sheen_2.1s_ease-in-out_infinite] motion-reduce:hidden"
                  style={{ animationDelay: `${index * 220}ms` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const free = preview.items
    .filter(
      (item) =>
        item.access_state === "FREE_PREVIEW" ||
        item.access_state === "UNLOCKED",
    )
    .slice(0, Math.max(4, FREE_PREVIEW_RENDER_COUNT));
  const locked = preview.items.filter((item) => item.access_state === "LOCKED");
  // Tease the immediate next three posts. Showing a smaller, believable
  // first-week sequence is more persuasive than a wall of generic locks.
  const lockedVisible = locked.slice(0, Math.min(3, LOCKED_PLAN_VISIBLE_COUNT));
  const unlocked = locked.length === 0 && free.length > 0;
  const upgradeGate = canShowUpgradeMoment(free);
  const renderedCount = upgradeGate.renderedCount;
  const refining = free.length > 0 && !upgradeGate.ready;
  const status = statusCopy({
    refining,
    unlocked,
    freeLength: free.length,
    renderedCount,
    brandName,
  });
  const plusCount = Math.max(
    LOCKED_PLAN_PLUS_COUNT,
    plannedIdeaCount,
    locked.length,
  );
  const showLockedPlan =
    !unlocked && lockedVisible.length > 0 && upgradeGate.ready;

  const paletteSwatches = [
    brandSummary?.primaryColour,
    brandSummary?.accentColour,
  ].filter((c): c is string => Boolean(c && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.trim())));
  const summaryOfferings = (brandSummary?.offerings ?? []).filter(Boolean).slice(0, 6);
  const hasBrandSidebar = Boolean(
    brandSummary &&
      (brandSummary.shortDescription ||
        summaryOfferings.length > 0 ||
        paletteSwatches.length > 0),
  );
  const hostLabel = (() => {
    if (!brandSummary?.websiteUrl) return null;
    try {
      return new URL(brandSummary.websiteUrl).hostname.replace(/^www\./, "");
    } catch {
      return brandSummary.websiteUrl;
    }
  })();

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col pb-6">
      <div className="mb-5 text-center sm:mb-6">
        <h1 className="font-serif text-[clamp(1.75rem,3.6vw,2.5rem)] font-normal leading-[1.08] tracking-[-0.02em] text-[#18181B]">
          {status.title}
        </h1>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-[#52525B]">
          {status.detail}
        </p>
        <span
          className={`mt-3 inline-flex rounded-full px-3 py-1 text-xs font-medium ${
            status.badgeTone === "warm"
              ? "bg-[#FFF3EF] text-[#EA5837]"
              : "bg-[#DCFCE7] text-[#15803D]"
          }`}
        >
          {status.badge}
        </span>
      </div>

      {/* Phase 4 Completed Bento Showcase: Hero Posts + Brand Identity Summary */}
      <section
        aria-label="Your free preview posts"
        className={
          hasBrandSidebar
            ? "grid items-start gap-6 lg:grid-cols-12"
            : "w-full"
        }
      >
        <div className={hasBrandSidebar ? "lg:col-span-7" : "w-full"}>
          <PreviewPostCarousel
            slides={free.map((item) => ({
              id: item.id,
              purpose: freePreviewPurposeLabel(
                item.visual_treatment_label,
                item.content_pillar,
              ),
              whyText: whyThisPostExists(item),
              sourceText: sourceSummary(item),
              card: (
                <FreePreviewCard
                  item={item}
                  brandId={brandId}
                  brandName={brandName}
                />
              ),
            }))}
          />
        </div>

        {hasBrandSidebar ? (
          <aside className="flex flex-col gap-3.5 lg:col-span-5 lg:pt-11">
            {/* Brand Identity Bento Card */}
            <div className="rounded-2xl border border-[#18181B]/[0.09] bg-white p-5 shadow-[0_1px_2px_rgba(24,24,27,0.03)]">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#EA5837]">
                    Brand identity
                  </p>
                  <h2 className="mt-1 truncate font-serif text-xl font-normal text-[#18181B]">
                    {brandName || "Your brand"}
                  </h2>
                  {(brandSummary?.industry || hostLabel) && (
                    <p className="mt-0.5 truncate text-xs text-[#71717A]">
                      {[brandSummary?.industry, hostLabel].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </div>
                {paletteSwatches.length > 0 && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    {paletteSwatches.map((hex) => (
                      <span
                        key={hex}
                        title={hex}
                        className="size-6 rounded-lg border border-[#18181B]/12 shadow-xs"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                )}
              </div>

              {brandSummary?.shortDescription && (
                <p className="mt-3 text-xs leading-5 text-[#52525B]">
                  {brandSummary.shortDescription}
                </p>
              )}

              {summaryOfferings.length > 0 && (
                <div className="mt-3.5 border-t border-[#18181B]/[0.06] pt-3">
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#71717A]">
                    Featured offerings
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {summaryOfferings.map((offering) => (
                      <span
                        key={offering}
                        className="rounded-full border border-[#18181B]/[0.08] bg-[#FAF9F7] px-2.5 py-0.5 text-[11px] font-medium text-[#18181B]"
                      >
                        {offering}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Content Format Breakdown Bento Card */}
            <div className="rounded-2xl border border-[#18181B]/[0.08] bg-[#FAF9F7] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#71717A]">
                Included in your preview
              </p>
              <ul className="mt-2.5 space-y-2 text-xs text-[#52525B]">
                {free.map((item, idx) => (
                  <li key={item.id} className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-[#18181B]">
                      {idx + 1}. {item.headline || item.topic}
                    </span>
                    <span className="shrink-0 rounded-md bg-white px-2 py-0.5 text-[10px] font-medium text-[#71717A] border border-[#18181B]/[0.07]">
                      {item.format.replaceAll("_", " ")}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        ) : null}
      </section>

      {showLockedPlan ? (
        <section
          aria-label="Locked content plan"
          className="mt-8 animate-[scan-reveal-in_360ms_ease-out] motion-reduce:animate-none"
        >
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[#18181B]">
                Your content plan is waiting
              </p>
              <p className="mt-1 text-xs text-[#71717A]">
                +{plusCount} more ideas. Unlock to open, edit and schedule them.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#18181B]/[0.09] bg-[#F3F1EC] px-2.5 py-1 text-[11px] font-medium text-[#52525B]">
              <LockKeyhole size={12} /> Locked
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {lockedVisible.map((item) => (
              <LockedPlanCard key={item.id} item={item} />
            ))}
          </div>
        </section>
      ) : null}

      {showUpgrade && !unlocked && upgradeGate.ready ? (
        <div className="animate-[onboarding-fade-in_360ms_ease-out] motion-reduce:animate-none">
          <UpgradeMoment
            brandId={brandId}
            plannedIdeaCount={plusCount}
            renderedFreeCount={renderedCount}
          />
        </div>
      ) : null}

      {!unlocked && !upgradeGate.ready ? (
        <p className="mt-5 pb-2 text-center text-xs text-[#8a8391]">
          {free.length === 0
            ? "Still preparing your first posts…"
            : refining
              ? "Posts appear here as each one finishes. Keep this tab open."
              : `Unlock appears once ${FREE_PREVIEW_RENDER_COUNT} finished posts are ready.`}
        </p>
      ) : null}
    </div>
  );
}
