import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Image,
  Lightbulb,
  Sparkles,
} from "lucide-react";

type Finding = {
  label: string;
  detail: string;
  Icon: typeof Sparkles;
};

/**
 * A deliberate pause between confirming facts and asking for assets. It makes
 * the research visible, without presenting an unverified inference as fact.
 */
export function BrandIntelligenceReveal({
  brandId,
  runId,
  returnTo,
  businessName,
  offerings,
  websiteAssetCount,
  hasInstagram,
  visualStyle,
}: {
  brandId: string;
  runId?: string;
  returnTo?: string;
  businessName: string;
  offerings: string[];
  websiteAssetCount: number;
  hasInstagram: boolean;
  visualStyle?: string | null;
}) {
  const topOfferings = offerings.slice(0, 3);
  const findings: Finding[] = [
    {
      label: topOfferings.length ? "What you offer" : "Your business profile",
      detail: topOfferings.length
        ? `${topOfferings.join(", ")} — ready to turn into useful, specific content.`
        : "Your confirmed business details are now the foundation for every post.",
      Icon: CheckCircle2,
    },
    {
      label: "Visual starting point",
      detail:
        websiteAssetCount > 0
          ? `We found ${websiteAssetCount} website visual${websiteAssetCount === 1 ? "" : "s"} to review alongside anything you upload.`
          : "We will prioritise the real photos you add next, then safely fall back to approved sources when needed.",
      Icon: Image,
    },
    {
      label: "First content opportunity",
      detail: topOfferings.length
        ? `Lead with ${topOfferings[0]} to give new customers a clear reason to choose ${businessName}.`
        : "Make the value of your business obvious before asking anyone to buy.",
      Icon: Lightbulb,
    },
  ];
  const query = new URLSearchParams({ brandId, step: "photos" });
  if (runId) query.set("runId", runId);
  if (returnTo) query.set("returnTo", returnTo);

  return (
    <div className="mx-auto w-full max-w-2xl animate-[onboarding-fade-in_360ms_ease-out] motion-reduce:animate-none">
      <div className="text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#f4eafa] text-[#8255a5] shadow-[0_10px_28px_rgba(92,59,112,.12)] sm:size-14">
          <Sparkles size={23} />
        </span>
        <p className="mt-4 text-[11px] font-bold uppercase tracking-[.15em] text-[#8255a5] sm:mt-5">
          Your BrandForge intelligence
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-[-.045em] text-[#171716] sm:text-4xl">
          We&apos;re already building your marketing brain
        </h1>
        <p className="mx-auto mt-2.5 max-w-xl text-sm leading-6 text-[#6c6962] sm:mt-3">
          Here&apos;s what we found about {businessName}. You&apos;ll add the
          final context that makes it commercially useful.
        </p>
      </div>

      <div className="mt-5 grid gap-3 sm:mt-7">
        {findings.map(({ label, detail, Icon }) => (
          <div
            key={label}
            className="flex gap-3 rounded-2xl border border-[#e6e0e8] bg-white/95 p-4 shadow-[0_8px_24px_rgba(35,31,49,.05)]"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#fff2e8] text-[#c26b2b]">
              <Icon size={17} />
            </span>
            <div>
              <p className="text-sm font-semibold text-[#2a2430]">{label}</p>
              <p className="mt-1 text-sm leading-5 text-[#6c6962]">{detail}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-5 rounded-2xl border border-[#e6d9ef] bg-[#fbf7fd] p-4 text-sm leading-6 text-[#5f5168]">
        <p className="font-semibold text-[#372c40]">What happens next</p>
        <p className="mt-1">
          We&apos;ll combine{" "}
          {visualStyle ? `${visualStyle.toLowerCase()} direction, ` : ""}your
          real visuals, commercial goal and audience into a short strategy brief
          before creating your first posts.
          {hasInstagram
            ? " We also found your public Instagram profile and will use only high-level visual cues, never copy or repost its content."
            : ""}
        </p>
      </div>

      <Link
        href={`/app/onboarding?${query.toString()}`}
        className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#171716] px-6 text-sm font-semibold text-white transition hover:bg-[#302b34]"
      >
        Choose my best visuals <ArrowRight size={17} />
      </Link>
    </div>
  );
}
