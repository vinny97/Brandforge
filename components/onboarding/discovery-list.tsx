"use client";

import { Check, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export type DiscoveryItem = {
  id: string;
  label: string;
  detail?: string | null;
  status: "pending" | "active" | "done";
};

/**
 * Live discovery checklist — only show real pipeline data.
 * Pending items stay muted; new done items fade in.
 */
export function DiscoveryList({
  items,
  className,
}: {
  items: DiscoveryItem[];
  className?: string;
}) {
  const visible = items.filter((item) => item.status !== "pending" || item.detail);
  // Always show at least the active/pending chain for continuity
  const rows =
    visible.length > 0
      ? items.filter(
          (item) =>
            item.status === "done" ||
            item.status === "active" ||
            // show next pending as upcoming after last done
            false,
        )
      : items.slice(0, 1);

  // Show all done + current active + next pending (one)
  const done = items.filter((i) => i.status === "done");
  const active = items.find((i) => i.status === "active");
  const nextPending = items.find((i) => i.status === "pending");
  const display = [
    ...done,
    ...(active ? [active] : []),
    ...(!active && nextPending ? [nextPending] : active ? [] : []),
  ];
  // If active exists, also show one pending "up next" lightly
  const withNext =
    active && nextPending ? [...display, nextPending] : display;

  const list = withNext.length ? withNext : rows;

  return (
    <ul
      className={cn(
        "mx-auto w-full max-w-md space-y-1.5 rounded-2xl border border-[#ebe6df] bg-white/85 px-3.5 py-3 text-left shadow-[0_8px_24px_rgba(90,60,40,0.05)] backdrop-blur-sm",
        className,
      )}
      aria-live="polite"
    >
      {list.map((item) => (
        <li
          key={item.id}
          className={cn(
            "flex items-start gap-2.5 animate-[onboarding-discovery-in_320ms_ease-out] motion-reduce:animate-none",
            item.status === "pending" && "opacity-45",
          )}
        >
          <span
            className={cn(
              "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full",
              item.status === "done" && "bg-[#eaf7ee] text-[#2f7046]",
              item.status === "active" && "bg-[#fff6eb] text-[#c27820]",
              item.status === "pending" && "bg-[#f3efe8] text-[#b0a8b8]",
            )}
          >
            {item.status === "done" ? (
              <Check size={12} strokeWidth={2.75} />
            ) : item.status === "active" ? (
              <LoaderCircle size={12} className="animate-spin" />
            ) : (
              <span className="size-1.5 rounded-full bg-current opacity-50" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p
              className={cn(
                "text-sm font-semibold leading-5",
                item.status === "done" ? "text-[#2a2430]" : "text-[#4a4450]",
              )}
            >
              {item.label}
            </p>
            {item.detail ? (
              <p className="mt-0.5 truncate text-xs leading-5 text-[#6c6962]">
                {item.detail}
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
