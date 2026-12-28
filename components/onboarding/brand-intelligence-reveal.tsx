import Link from "next/link";
import { ArrowRight, CheckCircle2, Image, Lightbulb } from "lucide-react";

type Finding = {
  label: string;
  detail: string;
  Icon: typeof CheckCircle2;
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
    <div className="mx-auto w-full max-w-5xl animate-[scan-reveal-in_380ms_ease-out] motion-reduce:animate-none">
      <div className="text-center">
        <p className="text-[12px] font-medium text-[#EA5837]">
          Your BrandForge brief
        </p>
        <h1 className="mt-1.5 font-serif text-[clamp(1.85rem,3.4vw,2.6rem)] font-normal leading-[1.08] tracking-[-0.02em] text-[#18181B]">
          We&apos;re already building your marketing brain
        </h1>
        <p className="mx-auto mt-2 max-w-xl text-[14.5px] leading-6 text-[#52525B]">
          Here&apos;s what we confirmed for {businessName}. Next, add your own
          photos and preferences so every post feels unmistakably yours.
        </p>
      </div>

      <div className="mt-6 grid gap-3.5 md:grid-cols-3">
        {findings.map(({ label, detail, Icon }, index) => (
          <div
            key={label}
            className="flex flex-col gap-3 rounded-2xl border border-[#18181B]/[0.09] bg-white p-5 shadow-[0_1px_2px_rgba(24,24,27,0.03)] animate-[scan-reveal-in_360ms_ease-out_both]"
            style={{ animationDelay: `${index * 75}ms` }}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#FFF3EF] text-[#EA5837]">
              <Icon size={17} />
            </span>
            <div>
              <p className="text-[14px] font-semibold text-[#18181B]">
                {label}
              </p>
              <p className="mt-1.5 text-sm leading-5 text-[#52525B]">{detail}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-4 rounded-2xl border border-[#18181B]/[0.08] bg-[#F3F1EC] p-5 md:flex-row md:items-center md:justify-between">
        <div className="max-w-xl text-sm leading-6 text-[#52525B]">
          <p className="font-semibold text-[#18181B]">What happens next</p>
          <p className="mt-0.5">
            We&apos;ll combine{" "}
            {visualStyle ? `${visualStyle.toLowerCase()} direction, ` : ""}your
            real visuals, commercial goal and audience into a focused strategy
            brief before creating your first posts.
            {hasInstagram
              ? " We also found your public Instagram profile and will use only high-level style and topic cues, never copy or repost its content."
              : ""}
          </p>
        </div>
        <Link
          href={`/app/onboarding?${query.toString()}`}
          className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#18181B] px-6 text-sm font-semibold text-white transition hover:bg-black"
        >
          Choose my best visuals <ArrowRight size={17} />
        </Link>
      </div>
    </div>
  );
}
