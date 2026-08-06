import { LockKeyhole, Share2 } from "lucide-react";
import { beginPreviewUpgrade } from "@/app/actions/onboarding-preview";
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
    <section className="mt-10 rounded-[28px] border border-[#2a2630] bg-[#201f29] p-6 text-white shadow-[0_18px_50px_rgba(35,31,49,.16)] sm:p-8">
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#ffb49f]">
            Unlock your content plan
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-[-.045em]">
            {customerCopyForPlannedIdeas(plusCount, 0)}
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-white/70">
            You have {renderedFreeCount} free posts ready to review
            {renderedFreeCount >= FREE_PREVIEW_RENDER_COUNT
              ? ""
              : " (more finishing)"}.
            Choose a plan to unlock +{plusCount} more ideas, connect your
            channels and start publishing. Locked posts are planned content
            ideas—not fully rendered yet.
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
        <div className="flex shrink-0 flex-col gap-3">
          <form action={beginPreviewUpgrade}>
            <input type="hidden" name="brandId" value={brandId} />
            <button
              type="submit"
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-[#201f29] sm:w-auto"
            >
              Unlock your content plan <LockKeyhole size={16} />
            </button>
          </form>
          <p className="max-w-[16rem] text-center text-xs leading-5 text-white/55">
            Choose a plan to unlock all posts, connect your channels and start
            publishing.
          </p>
        </div>
      </div>
    </section>
  );
}
