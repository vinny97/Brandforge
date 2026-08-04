"use client";

import { useState } from "react";
import { ChevronDown, Lightbulb } from "lucide-react";

export type WhyThisPostModel = {
  selectionReason?: string | null;
  whyThisPost?: string | null;
  consideredCount?: number;
  fitReasons?: string[];
  mediaStrategy?: string | null;
  contentPillar?: string | null;
};

export function WhyThisPost({ detail }: { detail: WhyThisPostModel }) {
  const [open, setOpen] = useState(false);
  const reasons =
    detail.fitReasons?.filter(Boolean) ??
    (detail.selectionReason ? [detail.selectionReason] : []);
  const summary =
    detail.whyThisPost ||
    reasons[0] ||
    "BrandForge selected this direction for brand fit and available assets.";

  return (
    <div className="rounded-2xl border border-[#ebe6ea] bg-[#fbf8f4] p-3">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#3b3640]">
          <Lightbulb size={15} className="text-[#9161b0]" />
          Why this post?
        </span>
        <ChevronDown
          size={16}
          className={`text-[#8a8490] transition ${open ? "rotate-180" : ""}`}
        />
      </button>
      <p className="mt-2 text-xs leading-5 text-[#6c6962]">{summary}</p>
      {open && (
        <ul className="mt-3 space-y-1.5 border-t border-[#eee8ea] pt-3">
          {(reasons.length ? reasons : [summary]).map((reason) => (
            <li key={reason} className="text-xs leading-5 text-[#625f58]">
              ✓ {reason}
            </li>
          ))}
          {detail.consideredCount && detail.consideredCount > 1 && (
            <li className="text-xs leading-5 text-[#777382]">
              BrandForge considered {detail.consideredCount} creative directions
              and rendered only this one.
            </li>
          )}
          {detail.mediaStrategy && (
            <li className="text-xs leading-5 text-[#777382]">
              Media approach: {detail.mediaStrategy.replaceAll("_", " ").toLowerCase()}
            </li>
          )}
          {detail.contentPillar && (
            <li className="text-xs leading-5 text-[#777382]">
              Weekly balance: {detail.contentPillar}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
