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
    <section aria-labelledby="dashboard-create-heading">
      <div className="mb-2 flex items-center justify-between gap-4">
        <h2
          id="dashboard-create-heading"
          className="text-sm font-semibold tracking-[-.01em] text-[#1c1b18]"
        >
          Create a post
        </h2>
        <span className="hidden items-center gap-1.5 text-[11px] font-medium text-[#76716a] sm:inline-flex">
          <WandSparkles size={13} /> Uses your Brand Brain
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
        className="overflow-hidden rounded-xl border border-[#e2dfd7] bg-white shadow-[0_1px_2px_rgba(24,24,22,.04)] transition focus-within:border-[#c8c2b6]"
      >
        <textarea
          ref={promptRef}
          name="prompt"
          required
          minLength={3}
          maxLength={500}
          rows={2}
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          placeholder="Describe a post, promotion, announcement or idea…"
          className="min-h-[72px] w-full resize-none border-0 bg-transparent px-4 py-3 text-sm leading-6 text-[#23211e] outline-none placeholder:text-[#9c978e] focus:ring-0"
          aria-label="What would you like to create?"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#f0ede6] bg-[#faf9f6] px-3 py-2">
          {idea ? (
            <div
              className={`flex min-w-0 flex-1 items-center gap-2 transition-opacity duration-300 ${
                visible ? "opacity-100" : "opacity-0"
              }`}
              aria-live="polite"
            >
              <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#f2ecf7] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[.08em] text-[#75479a]">
                <Sparkles size={11} /> Idea
              </span>
              <span className="truncate text-xs font-medium text-[#4a4640]">
                {idea.title}
              </span>
              <button
                type="button"
                onClick={() => {
                  setPrompt(idea.prompt);
                  promptRef.current?.focus();
                }}
                className="shrink-0 rounded-md border border-[#ded9cf] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#3f3b35] transition hover:border-[#c7c1b5] hover:bg-[#f5f3ee]"
              >
                Use
              </button>
            </div>
          ) : (
            <p className="text-[11px] text-[#7c776e]">
              You&apos;ll review the brief before anything is generated.
            </p>
          )}
          <Button
            type="submit"
            size="sm"
            disabled={prompt.trim().length < 3}
            className="h-8 rounded-lg px-3 text-xs"
          >
            Continue to Create <ArrowRight size={13} />
          </Button>
        </div>
      </form>
    </section>
  );
}
