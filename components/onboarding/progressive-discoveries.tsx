"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, LoaderCircle, Sparkles } from "lucide-react";
import Link from "next/link";

type Discovery = {
  id: string;
  label: string;
  detail: string;
  done: boolean;
};

/**
 * Progressive strategy-session UI while deep scan / previews generate.
 * Polls the business research status endpoint when a runId is present.
 */
export function ProgressiveDiscoveries({
  brandId,
  runId,
  continueHref,
}: {
  brandId: string;
  runId?: string | null;
  continueHref: string;
}) {
  const [discoveries, setDiscoveries] = useState<Discovery[]>([
    {
      id: "pages",
      label: "Exploring your website",
      detail: "Finding useful pages…",
      done: false,
    },
    {
      id: "offers",
      label: "Understanding what you offer",
      detail: "Looking for products, services and benefits…",
      done: false,
    },
    {
      id: "audience",
      label: "Learning your customers",
      detail: "Reading who you serve…",
      done: false,
    },
    {
      id: "assets",
      label: "Finding visual assets",
      detail: "Collecting images that look brand-safe…",
      done: false,
    },
    {
      id: "voice",
      label: "Learning your voice",
      detail: "Noticing tone from public pages…",
      done: false,
    },
    {
      id: "market",
      label: "Finding your market",
      detail: "Preparing competitor suggestions…",
      done: false,
    },
    {
      id: "plan",
      label: "Planning your content",
      detail: "Building your first week…",
      done: false,
    },
    {
      id: "posts",
      label: "Creating your posts",
      detail: "Selecting and rendering three strong directions…",
      done: false,
    },
  ]);

  useEffect(() => {
    if (!runId) {
      // Still animate progressive labels without a run id.
      const timers = discoveries.map((item, index) =>
        window.setTimeout(() => {
          setDiscoveries((current) =>
            current.map((row, rowIndex) =>
              rowIndex <= index
                ? {
                    ...row,
                    done: true,
                    detail:
                      row.id === "posts"
                        ? "Rendering your first three posts…"
                        : row.detail.replace("…", " — done"),
                  }
                : row,
            ),
          );
        }, 900 * (index + 1)),
      );
      return () => timers.forEach((timer) => window.clearTimeout(timer));
    }

    let stopped = false;
    const poll = async () => {
      try {
        const response = await fetch(`/api/business-research/status/${runId}`);
        if (!response.ok || stopped) return;
        const data = (await response.json()) as {
          profile_ready?: boolean;
          selected_page_count?: number;
          offerings_count?: number;
          image_count?: number;
          status?: string;
        };
        if (stopped) return;
        setDiscoveries((current) =>
          current.map((row) => {
            if (row.id === "pages" && (data.selected_page_count ?? 0) > 0)
              return {
                ...row,
                done: true,
                detail: `We found ${data.selected_page_count} useful pages.`,
              };
            if (row.id === "offers" && (data.offerings_count ?? 0) > 0)
              return {
                ...row,
                done: true,
                detail: `We found ${data.offerings_count} offerings and key benefits.`,
              };
            if (row.id === "assets" && (data.image_count ?? 0) > 0)
              return {
                ...row,
                done: true,
                detail: `We found ${data.image_count} usable images.`,
              };
            if (row.id === "audience" && data.profile_ready)
              return {
                ...row,
                done: true,
                detail: "Audience signals are ready to review.",
              };
            if (
              row.id === "voice" &&
              (data.profile_ready || data.status === "COMPLETED")
            )
              return {
                ...row,
                done: true,
                detail: "Brand voice cues captured from public pages.",
              };
            if (row.id === "market" && data.profile_ready)
              return {
                ...row,
                done: true,
                detail: "Competitor suggestions are ready when you continue.",
              };
            if (
              row.id === "plan" &&
              (data.status === "COMPLETED" || data.profile_ready)
            )
              return {
                ...row,
                done: true,
                detail: "First-week plan is taking shape.",
              };
            if (row.id === "posts")
              return {
                ...row,
                done: data.status === "COMPLETED",
                detail: "Selecting and rendering three strong directions…",
              };
            return row;
          }),
        );
      } catch {
        // ignore poll errors
      }
    };
    void poll();
    const interval = window.setInterval(() => void poll(), 2500);
    return () => {
      stopped = true;
      window.clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runId]);

  const doneCount = discoveries.filter((item) => item.done).length;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#f1e7f8] text-[#794d98]">
          <Sparkles size={25} />
        </span>
        <p className="mt-5 text-xs font-bold uppercase tracking-[.16em] text-[#9161b0]">
          Creating your posts
        </p>
        <h1 className="mt-2 text-4xl font-semibold tracking-[-.05em]">
          BrandForge is learning your business
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[#6c6962]">
          This is a short strategy session — real discoveries appear as they are
          found, not a blank spinner.
        </p>
      </div>

      <ul className="mt-8 grid gap-3">
        {discoveries.map((item) => (
          <li
            key={item.id}
            className="flex items-start gap-3 rounded-2xl border border-[#ebe6ea] bg-white p-4"
          >
            {item.done ? (
              <CheckCircle2
                size={18}
                className="mt-0.5 shrink-0 text-[#2f7046]"
              />
            ) : (
              <LoaderCircle
                size={18}
                className="mt-0.5 shrink-0 animate-spin text-[#9161b0]"
              />
            )}
            <div>
              <p className="text-sm font-semibold">{item.label}</p>
              <p className="mt-1 text-xs leading-5 text-[#6c6962]">
                {item.detail}
              </p>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-8 flex flex-col items-center gap-3">
        <p className="text-xs text-[#8a8490]">
          {doneCount} of {discoveries.length} steps progressing
        </p>
        <Link
          href={continueHref}
          className="inline-flex h-12 items-center rounded-full bg-[#201f29] px-6 text-sm font-semibold text-white"
        >
          {doneCount >= 4 ? "See your first posts" : "Continue when ready"}
        </Link>
        <p className="text-center text-[11px] text-[#8a8490]">
          Brand {brandId.slice(0, 8)}… · you can leave and return anytime
        </p>
      </div>
    </div>
  );
}
