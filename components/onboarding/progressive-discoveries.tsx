"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { WaitingExperience, type WaitingTip } from "./waiting-experience";

type Discovery = {
  id: string;
  label: string;
  detail: string;
  done: boolean;
};

const tips: WaitingTip[] = [
  {
    title: "Consistency beats intensity",
    body: "Brands that post regularly see ~67% more engagement than sporadic posters.",
  },
  {
    title: "Real photos win trust",
    body: "Your products, place and people outperform stock every time. Add them when you can.",
  },
  {
    title: "Approval stays with you",
    body: "We prepare drafts and a week of ideas — nothing goes live until you say so.",
  },
  {
    title: "One brand voice, every channel",
    body: "Instagram, TikTok, LinkedIn and more can all sound like you without rewriting from scratch.",
  },
  {
    title: "Learning compounds",
    body: "The more BrandForge understands your business, the sharper the next week of content gets.",
  },
];

/**
 * Progressive strategy-session UI while deep scan / previews generate.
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
      id: "plan",
      label: "Planning your content",
      detail: "Building your first week…",
      done: false,
    },
    {
      id: "posts",
      label: "Creating your posts",
      detail: "Selecting and rendering strong directions…",
      done: false,
    },
  ]);

  useEffect(() => {
    if (!runId) {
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
                        ? "Rendering your first posts…"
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
                detail: "Audience signals are ready.",
              };
            if (
              row.id === "voice" &&
              (data.profile_ready || data.status === "COMPLETED")
            )
              return {
                ...row,
                done: true,
                detail: "Brand voice cues captured.",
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
                detail: "Selecting and rendering strong directions…",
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
  const active = discoveries.find((item) => !item.done) ?? discoveries.at(-1);
  const progress = useMemo(
    () => Math.min(96, Math.round((doneCount / discoveries.length) * 100)),
    [doneCount, discoveries.length],
  );
  const ready = doneCount >= 4;

  return (
    <WaitingExperience
      eyebrow="Creating your posts"
      title={ready ? "Amazing!" : "BrandForge is learning your business"}
      subtitle={
        ready
          ? "Your first directions are coming together. You can continue whenever you’re ready."
          : "A short strategy session while we work — tips rotate so the wait feels useful."
      }
      statusTitle={active?.label ?? "Working…"}
      statusDetail={active?.detail}
      progress={progress}
      tips={tips}
      done={ready}
      action={
        <div className="flex flex-col items-center gap-2">
          <Link
            href={continueHref}
            className="inline-flex h-11 w-full items-center justify-center rounded-full bg-[#171716] px-5 text-sm font-semibold text-white"
          >
            {ready ? "See your first posts →" : "Continue when ready"}
          </Link>
          <p className="text-[11px] text-[#8a8490]">
            {doneCount} of {discoveries.length} steps · brand{" "}
            {brandId.slice(0, 8)}…
          </p>
        </div>
      }
    />
  );
}
