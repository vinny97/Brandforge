import { LockKeyhole, Share2 } from "lucide-react";
import { beginPreviewUpgrade } from "@/app/actions/onboarding-preview";
import { OnboardingSubmitButton } from "@/components/onboarding/onboarding-submit-button";
import { customerCopyForPlannedIdeas } from "@/lib/onboarding/conversion/copy";
import {
  FREE_PREVIEW_RENDER_COUNT,
  LOCKED_PLAN_PLUS_COUNT,
} from "@/lib/onboarding/conversion/free-preview-policy";

/**
 * Honest conversion upgrade block — no false publishing claims.
 */
export function UpgradeMoment({
  brandId,
  plannedIdeaCount,
  renderedFreeCount,
}: {
  brandId: string;
  plannedIdeaCount: number;
  renderedFreeCount: number;
}) {
  const plusCount = Math.max(LOCKED_PLAN_PLUS_COUNT, plannedIdeaCount);
  return (
    <section className="mt-7 rounded-[22px] border border-[#2a2630] bg-[#201f29] p-5 text-white shadow-[0_18px_50px_rgba(35,31,49,.16)] sm:mt-10 sm:rounded-[28px] sm:p-8">
      <div className="flex flex-col justify-between gap-5 sm:gap-6 md:flex-row md:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#ffb49f]">
            Unlock your content plan
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-[-.04em] sm:text-3xl">
            {customerCopyForPlannedIdeas(plusCount, 0)}
          </h2>
          <p className="mt-2.5 max-w-2xl text-sm leading-6 text-white/75 sm:mt-3">
            Your first {FREE_PREVIEW_RENDER_COUNT} posts are ready. Choose a
            plan to unlock the full content plan (+{plusCount} more ideas),
            editing, scheduling and publishing.
            {renderedFreeCount < FREE_PREVIEW_RENDER_COUNT
              ? " Finishing remaining free previews…"
              : ""}
          </p>
          <ul className="mt-4 space-y-2 text-sm text-white/75">
            <li className="flex items-start gap-2">
              <Share2 size={16} className="mt-0.5 shrink-0 text-[#ffb39f]" />
              Connect your channels once, then approve and schedule content
              across them from BrandForge. We adapt caption length, format and
              layout per network—we do not publish the identical post everywhere
              automatically.
            </li>
            <li className="flex items-start gap-2">
              <LockKeyhole size={16} className="mt-0.5 shrink-0 text-[#ffb39f]" />
              Publishing only happens to accounts you connect and after your
              approval settings.
            </li>
          </ul>
        </div>
        <div className="flex shrink-0 flex-col gap-2.5 sm:gap-3">
          <form action={beginPreviewUpgrade} className="w-full md:w-auto">
            <input type="hidden" name="brandId" value={brandId} />
            <OnboardingSubmitButton
              label="Unlock my content plan"
              pendingLabel="Opening secure checkout…"
              className="w-full border-0 bg-white text-[#201f29] hover:bg-[#fff0eb] md:w-auto"
            />
          </form>
          <p className="text-center text-xs leading-5 text-white/60 md:max-w-[16rem]">
            Unlock editing, scheduling and the rest of your plan after checkout.
          </p>
        </div>
      </div>
    </section>
  );
}
