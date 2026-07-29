"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, Globe2, Image as ImageIcon, LoaderCircle, Palette, ScanSearch } from "lucide-react";
import { Card } from "@/components/ui/card";

type Scan = {
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED";
  canonical_url: string | null;
  pages_processed: number;
  result_summary: Record<string, unknown>;
  failure_code: string | null;
  assets: Array<{ candidate_url: string; candidate_type: string; confidence: string }>;
};

const stages = [
  ["Opening your website", Globe2],
  ["Confirming the business", ScanSearch],
  ["Finding your logo and colours", Palette],
  ["Collecting useful images", ImageIcon],
] as const;

export function FastScanProgress({ runId, brandId }: { runId: string; brandId: string }) {
  const [scan, setScan] = useState<Scan | null>(null);
  useEffect(() => {
    let active = true;
    const poll = async () => {
      const response = await fetch(`/api/business-research/status/${runId}`, { cache: "no-store" });
      if (!response.ok || !active) return;
      const next = await response.json() as Scan;
      if (active) setScan(next);
      if (next.status === "QUEUED" || next.status === "RUNNING") window.setTimeout(poll, 1_500);
    };
    void poll();
    return () => { active = false; };
  }, [runId]);
  const complete = scan?.status === "COMPLETED";
  const failed = scan?.status === "FAILED";
  const logo = scan?.assets.find((asset) => asset.candidate_type === "LOGO");
  const screenshot = scan?.assets.find((asset) => asset.candidate_type === "SCREENSHOT");
  return <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1fr_.9fr]">
    <Card className="p-6 sm:p-8">
      <p className="eyebrow mb-2">Business scan</p>
      <h1 className="text-3xl font-semibold tracking-[-.05em]" aria-live="polite">
        {failed ? "We couldn’t finish that scan." : complete ? "Your business profile is ready to review." : "We’re preparing your business profile."}
      </h1>
      <p className="mt-3 text-sm leading-6 text-[#6c6962]">{failed ? "You can continue manually, then add sources or try again later." : "We only show discoveries after the scan has actually found them."}</p>
      <ol className="mt-7 grid gap-3" aria-live="polite">
        {stages.map(([label, Icon], index) => {
          const found = complete || (scan?.status === "RUNNING" && index === 0);
          return <li key={label} className="flex items-center gap-3 rounded-xl border border-[#e5e1d9] bg-white p-4"><span className={`grid size-9 place-items-center rounded-full ${found ? "bg-[#eaf7ee] text-[#2f7046]" : "bg-[#f3f0e9] text-[#78736b]"}`}>{found ? <Check size={17} /> : scan?.status === "RUNNING" && index === 0 ? <LoaderCircle className="animate-spin" size={17} /> : <Icon size={17} />}</span><span className="text-sm font-semibold">{label}</span></li>;
        })}
      </ol>
      {complete && <Link href={`/app/onboarding?brandId=${encodeURIComponent(brandId)}&step=review&runId=${encodeURIComponent(runId)}`} className="mt-7 inline-flex rounded-full bg-[#171716] px-5 py-3 font-semibold text-white">Review your profile</Link>}
      {failed && <Link href={`/app/onboarding?brandId=${encodeURIComponent(brandId)}&step=review&scan=failed`} className="mt-7 inline-flex rounded-full bg-[#171716] px-5 py-3 font-semibold text-white">Continue manually</Link>}
    </Card>
    <Card className="overflow-hidden p-5">
      <p className="text-xs font-bold uppercase tracking-[.14em] text-[#77736b]">Website identity</p>
      <p className="mt-2 truncate font-semibold">{scan?.canonical_url ?? "Checking your domain…"}</p>
      <div className="mt-5 aspect-[4/3] overflow-hidden rounded-xl bg-[#f2efe7]">{screenshot ? <img src={screenshot.candidate_url} alt="Homepage screenshot" className="size-full object-cover" /> : <div className="grid size-full place-items-center text-sm text-[#77736b]">Homepage capture will appear here</div>}</div>
      {logo && <div className="mt-4 flex items-center gap-3"><img src={logo.candidate_url} alt="Proposed logo" className="size-12 rounded-lg object-contain" /><span className="text-sm font-medium">Logo candidate found</span></div>}
      {complete && <p className="mt-4 text-sm text-[#6c6962]">{scan?.pages_processed ?? 0} focused pages scanned.</p>}
    </Card>
  </div>;
}
