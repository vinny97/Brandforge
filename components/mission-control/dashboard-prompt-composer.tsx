"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Sparkles, WandSparkles } from "lucide-react";

import type { DashboardBrandIdea } from "@/lib/dashboard/brand-idea-templates";
import { Button } from "@/components/ui/button";
import { useQuickCreate } from "@/components/quick-create/quick-create-provider";

export function DashboardPromptComposer({
  ideas,
  workspaceId,
}: {
  ideas: DashboardBrandIdea[];
  workspaceId: string;
}) {
  const quickCreate = useQuickCreate();
  const [prompt, setPrompt] = useState("");
  const [ideaIndex, setIdeaIndex] = useState(0);
  const [visible, setVisible] = useState(true);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const idea = ideas[ideaIndex % Math.max(ideas.length, 1)];

  useEffect(() => {
    if (ideas.length < 2) return;
    let transitionTimeout: number | undefined;
    const interval = window.setInterval(() => {
      setVisible(false);
      transitionTimeout = window.setTimeout(() => {
        setIdeaIndex((current) => (current + 1) % ideas.length);
        setVisible(true);
      }, 300);
    }, 5_500);
    return () => {
      window.clearInterval(interval);
      if (transitionTimeout) window.clearTimeout(transitionTimeout);
    };
  }, [ideas.length]);

  return (
    <section aria-labelledby="dashboard-create-heading" className="mt-6">
      <div className="mb-3 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#9161b0]">
            Create with BrandForge
          </p>
          <h2
            id="dashboard-create-heading"
            className="mt-1 text-2xl font-semibold tracking-[-.045em]"
          >
            What would you like to create?
          </h2>
        </div>
        <span className="hidden items-center gap-1.5 text-xs font-semibold text-[#746d78] sm:inline-flex">
          <WandSparkles size={15} /> Uses your Brand Brain
        </span>
      </div>
      <form
        action="/app/create"
        method="get"
        onSubmit={(event) => {
          if (!quickCreate.enabled) return;
          event.preventDefault();
          quickCreate.openQuickCreate({
            workspaceId,
            source: "HOME",
            initialPrompt: prompt,
          });
        }}
        className="overflow-hidden rounded-3xl border border-[#ddd7e0] bg-white shadow-[0_14px_45px_rgba(43,29,54,.07)]"
      >
        <textarea
          ref={promptRef}
          name="prompt"
          required
          minLength={3}
          maxLength={500}
          rows={3}
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          placeholder="Describe a post, promotion, announcement or idea…"
          className="min-h-32 w-full resize-y border-0 bg-transparent px-5 py-5 text-lg leading-7 text-[#27232d] outline-none placeholder:text-[#aaa3ae] focus:ring-0 sm:px-7 sm:py-6"
          aria-label="What would you like to create?"
        />
        {idea && (
          <div className="border-t border-[#eee9ef] bg-[#fcfafc] px-4 py-3 sm:px-5">
            <div
              className={`flex min-h-14 items-center justify-between gap-4 transition-opacity duration-300 ${
                visible ? "opacity-100" : "opacity-0"
              }`}
              aria-live="polite"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-[#f1e7f8] text-[#75479a]">
                  <Sparkles size={15} />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[.14em] text-[#9161b0]">
                    An idea for your business
                  </p>
                  <p className="mt-1 truncate text-sm font-semibold text-[#3b3540]">
                    {idea.title}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPrompt(idea.prompt);
                  promptRef.current?.focus();
                }}
                className="shrink-0 rounded-full border border-[#d8cce0] bg-white px-4 py-2 text-xs font-bold text-[#75479a] transition hover:bg-[#f7f1fa]"
              >
                Use
              </button>
            </div>
          </div>
        )}
        <div className="flex flex-col gap-3 border-t border-[#eee9ef] bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="text-xs text-[#777382]">
            You&apos;ll review the full brief before anything is generated.
          </p>
          <Button type="submit" disabled={prompt.trim().length < 3}>
            Continue to Create <ArrowRight size={16} />
          </Button>
        </div>
      </form>
    </section>
  );
}
