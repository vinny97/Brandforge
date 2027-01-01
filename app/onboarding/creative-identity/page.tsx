"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { BrandMark } from "@/components/brandforge/brand-mark";
import type { AttributeKey } from "@/lib/creative-dna/schemas";
import { ATTRIBUTES, VOICES, emptyDNA, dnaToPrompt } from "@/lib/creative-dna/schemas";

type DNAState = Record<AttributeKey, string | null>;

export default function CreativeIdentityPage() {
  const router = useRouter();
  const [dna, setDna] = useState<DNAState>(emptyDNA);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSelect = useCallback((attribute: AttributeKey, optionId: string) => {
    setDna((prev) => ({ ...prev, [attribute]: prev[attribute] === optionId ? null : optionId }));
  }, []);

  const isComplete = Object.values(dna).every((v) => v !== null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isComplete) return;

    // Read the workspace from the query string at submit time (an event
    // handler), so this never runs during build-time prerendering.
    const workspaceId = new URLSearchParams(window.location.search).get(
      "workspaceId",
    );
    if (!workspaceId) {
      setError(
        "This setup link is missing its workspace. Please restart onboarding.",
      );
      return;
    }

    setSaving(true);
    setError(null);

    try {
      // Same-origin fetch sends the Supabase session cookie automatically; the
      // API route authenticates from the cookie, so no manual token is needed.
      const res = await fetch("/api/brand/create-dna", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, selections: dna }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save");
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-white">
      <header className="border-b border-white/10 px-6 py-4 flex items-center gap-3">
        <BrandMark />
        <h1 className="text-lg font-semibold tracking-tight">Creative Identity</h1>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-12">
        <div className="mb-12">
          <h2 className="text-3xl font-bold mb-3">Define your creative identity</h2>
          <p className="text-neutral-400 text-base leading-relaxed max-w-xl">
            Choose the visual style that best fits your brand. Every asset we generate will follow these preferences — you can change them later.
          </p>
          <div className="mt-4 p-4 rounded-lg bg-white/5 border border-white/10 font-mono text-sm text-emerald-400 min-h-[3rem]">
            {Object.values(dna).some((v) => v !== null) ? dnaToPrompt(dna) || "Start selecting options..." : "Your generation prompt appears here as you make choices"}
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          {ATTRIBUTES.map((attr) => (
            <Section key={attr.key} attr={attr} value={dna[attr.key]} onSelect={handleSelect} />
          ))}

          <div className="flex items-center justify-between mt-12 pt-8 border-t border-white/10">
            <button
              type="button"
              onClick={() => router.back()}
              className="text-sm text-neutral-400 hover:text-white transition-colors"
            >
              Skip for now
            </button>
            <div className="flex items-center gap-4">
              {error && <span className="text-red-400 text-sm">{error}</span>}
              <button
                type="submit"
                disabled={!isComplete || saving}
                className={`px-6 py-2.5 rounded-full text-sm font-medium transition-all ${
                  isComplete
                    ? "bg-white text-black hover:bg-neutral-200"
                    : "bg-white/10 text-neutral-500 cursor-not-allowed"
                }`}
              >
                {saving ? "Saving..." : isComplete ? "Continue" : "Select all attributes"}
              </button>
            </div>
          </div>
        </form>

        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-black/80 backdrop-blur-md rounded-full px-4 py-2 border border-white/10 text-xs text-neutral-300">
          {Object.values(dna).filter((v) => v !== null).length} / {ATTRIBUTES.length} complete
        </div>
      </main>
    </div>
  );
}

function Section({ attr, value, onSelect }: {
  attr: { key: AttributeKey; label: string; description: string };
  value: string | null;
  onSelect: (attr: AttributeKey, id: string) => void;
}) {
  const options = VOICES[attr.key];
  const isComplete = value !== null;

  return (
    <section className="mb-10">
      <div className="flex items-center gap-3 mb-3">
        <h3 className="text-lg font-medium">{attr.label}</h3>
        <span className="text-xs text-neutral-500">{attr.description}</span>
        {isComplete && (
          <span className="ml-auto text-emerald-400 text-xs font-medium">&#10003; Selected</span>
        )}
      </div>
      <p className="text-sm text-neutral-500 mb-4">{attr.description}</p>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {options.map((opt) => {
          const selected = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelect(attr.key, opt.id)}
              className={`relative group rounded-xl border p-4 text-left transition-all duration-200 ${
                selected
                  ? "border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/30"
                  : "border-white/10 bg-white/[0.03] hover:border-white/20 hover:bg-white/[0.06]"
              }`}
            >
              {selected && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-emerald-400" />
              )}
              <span className={`text-sm ${selected ? "text-white font-medium" : "text-neutral-200"}`}>
                {opt.label}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
