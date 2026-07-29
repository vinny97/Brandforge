"use client";

import { Check, ImageIcon, LoaderCircle, Sparkles, Video } from "lucide-react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

type ActivateAutopilotFormProps = {
  action: (formData: FormData) => void | Promise<void>;
  platforms: string[];
};

function GeneratingAsset({
  label,
  type,
  accent,
}: {
  label: string;
  type: string;
  accent: "orange" | "purple" | "pink";
}) {
  const colours = {
    orange: "from-[#ff936c] via-[#ff6b45] to-[#c9462d]",
    purple: "from-[#b89be6] via-[#805cc5] to-[#4d3586]",
    pink: "from-[#ffbad2] via-[#e96898] to-[#a62d5a]",
  }[accent];

  return (
    <article className="overflow-hidden rounded-xl border border-white/70 bg-white shadow-sm">
      <div className={`relative aspect-[4/3] overflow-hidden bg-gradient-to-br ${colours}`}>
        <div className="absolute inset-x-4 top-4 flex justify-between">
          <span className="rounded-full bg-white/25 px-2 py-1 text-[9px] font-bold uppercase tracking-[.12em] text-white backdrop-blur-sm">
            {type}
          </span>
          <LoaderCircle className="animate-spin text-white" size={15} aria-label="Generating" />
        </div>
        <div className="absolute inset-x-5 bottom-5 space-y-2">
          <div className="h-2 w-4/5 animate-pulse rounded-full bg-white/80" />
          <div className="h-1.5 w-3/5 animate-pulse rounded-full bg-white/55 [animation-delay:160ms]" />
        </div>
        <div className="absolute -right-8 -top-8 size-28 rounded-full bg-white/20 blur-2xl" />
      </div>
      <div className="flex items-center gap-2 px-3 py-2.5">
        <span className="size-2 animate-pulse rounded-full bg-[#ff6b45]" />
        <p className="truncate text-xs font-semibold text-[#302c36]">{label}</p>
      </div>
    </article>
  );
}

function ActivateAutopilotButton() {
  const { pending } = useFormStatus();

  return (
    <Button className="mt-7 w-fit" size="lg" type="submit" disabled={pending} aria-live="polite">
      {pending && <LoaderCircle className="animate-spin" size={18} />}
      {pending ? "Starting your content engine…" : "Start Autopilot"}
    </Button>
  );
}

function GenerationPreview({ platforms }: { platforms: string[] }) {
  const { pending } = useFormStatus();

  if (!pending) return null;

  return (
    <section
      className="mt-6 overflow-hidden rounded-2xl border border-[#eaddec] bg-[#fcf8fd] text-left"
      aria-label="Your first assets are being generated"
      aria-live="polite"
    >
      <div className="flex items-start gap-3 border-b border-[#eaddec] bg-white/70 px-5 py-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#f1e7f8] text-[#75479a]">
          <Sparkles size={18} className="animate-pulse" />
        </span>
        <div>
          <p className="font-semibold text-[#302c36]">Creating your first assets</p>
          <p className="mt-0.5 text-sm text-[#726c78]">We&apos;re shaping an on-brand content set for {platforms.join(", ") || "your selected platforms"}.</p>
        </div>
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-3">
        <GeneratingAsset label="Campaign visual" type="Post" accent="orange" />
        <GeneratingAsset label="Short-form story" type="Story" accent="purple" />
        <GeneratingAsset label="Motion teaser" type="Reel" accent="pink" />
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-[#eaddec] bg-white/70 px-5 py-3 text-xs font-medium text-[#605966]">
        <span className="flex items-center gap-1.5"><Check size={14} className="text-[#36a661]" /> Finding the strongest angle</span>
        <span className="flex items-center gap-1.5"><ImageIcon size={14} className="text-[#75479a]" /> Designing channel-ready visuals</span>
        <span className="flex items-center gap-1.5"><Video size={14} className="text-[#75479a]" /> Preparing motion variants</span>
      </div>
    </section>
  );
}

export function ActivateAutopilotForm({ action, platforms }: ActivateAutopilotFormProps) {
  return (
    <form action={action}>
      <ActivateAutopilotButton />
      <GenerationPreview platforms={platforms} />
    </form>
  );
}
