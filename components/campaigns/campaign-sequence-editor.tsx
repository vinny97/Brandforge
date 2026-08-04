"use client";

import { ArrowDown, Sparkles } from "lucide-react";

import { Card } from "@/components/ui/card";

export type CampaignSequenceItem = {
  id: string;
  stage: string;
  objective: string;
  keyMessage: string;
  format: string;
  status?: string;
  platform?: string;
};

/**
 * Simple V1 vertical sequence view — not a canvas editor.
 * Stage actions (regenerate / compare 3) reuse Quick Create from the parent page.
 */
export function CampaignSequenceEditor({
  items,
  campaignName,
}: {
  items: CampaignSequenceItem[];
  campaignName?: string;
}) {
  if (!items.length) return null;
  return (
    <section className="mt-8">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#8b5a9f]">
            Campaign sequence
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-[-.04em]">
            {campaignName ? `${campaignName} story` : "Connected stages"}
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-[#6c6962]">
            Each stage advances the story. Regenerating one item keeps the rest of
            the campaign intact. Use Generate on each piece below for a fresh post.
          </p>
        </div>
        <span className="rounded-full bg-[#f0ecf5] px-3 py-1 text-[10px] font-bold uppercase tracking-[.1em] text-[#75479a]">
          {items.length} stages
        </span>
      </div>
      <div className="mt-5 grid gap-3">
        {items.map((item, index) => (
          <div key={item.id} className="grid gap-2">
            <Card className="p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#201f29] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[.1em] text-white">
                  {index + 1}. {item.stage.replaceAll("_", " ")}
                </span>
                <span className="rounded-full bg-[#f0ecf5] px-2 py-0.5 text-[10px] font-bold text-[#75479a]">
                  {item.format}
                </span>
                {item.platform && (
                  <span className="rounded-full bg-[#f7f4ef] px-2 py-0.5 text-[10px] font-bold text-[#6c6962]">
                    {item.platform}
                  </span>
                )}
                {item.status && (
                  <span className="rounded-full bg-[#edf7f0] px-2 py-0.5 text-[10px] font-bold text-[#2f7046]">
                    {item.status}
                  </span>
                )}
              </div>
              <h3 className="mt-3 text-base font-semibold">{item.objective}</h3>
              <p className="mt-1 text-sm leading-6 text-[#6c6962]">
                {item.keyMessage}
              </p>
              <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#75479a]">
                <Sparkles size={13} />
                Continuity preserved when regenerating a single stage
              </p>
            </Card>
            {index < items.length - 1 && (
              <div className="flex justify-center text-[#c5bec6]">
                <ArrowDown size={16} />
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
