"use client";
import { useState } from "react";
import { research, brandReferences } from "@/app/actions/brand-signals";

export function Insights({
  brand,
  memory,
}: {
  brand: string;
  memory: boolean;
}) {
  const [reports, setReports] =
    useState<Awaited<ReturnType<typeof research>>>();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [matches, setMatches] = useState<string[]>([]);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await fn();
    } catch {
      setMessage("Unavailable. Check workspace access and provider settings.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="mt-4 rounded-2xl border border-zinc-200 bg-white p-4 text-sm">
      <summary className="cursor-pointer font-semibold">
        Campaign results & trending topics
      </summary>
      <p className="my-3 text-zinc-600">
        Check connected analytics for the last four weeks. Add a topic to search
        Google Trends and connected Reddit discussions.
      </p>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const topic = String(
            new FormData(e.currentTarget).get("topic") ?? "",
          );
          setReports(undefined);
          void run(async () => setReports(await research(brand, topic)));
        }}
      >
        <input
          name="topic"
          aria-label="Research topic"
          maxLength={80}
          placeholder="e.g. coffee"
          className="min-w-0 flex-1 rounded-lg border p-2"
        />
        <button
          disabled={busy}
          className="rounded-full bg-zinc-900 px-4 py-2 text-white"
        >
          Check sources
        </button>
      </form>
      {reports?.length === 0 && (
        <p className="my-2">
          No analytics sources configured for this brand. Enter a topic to check
          Trends.
        </p>
      )}
      {reports?.map((r) => (
        <section className="my-3 border-t pt-3" key={r.name}>
          <h4 className="font-medium">{r.name}</h4>
          {r.failed
            ? "Connection unavailable"
            : !r.items.length
              ? "No matching opportunities"
              : r.items.map((item, i) => (
                  <div key={i} className="my-2 rounded-xl bg-zinc-50 p-3">
                    <strong>{item.title}</strong>
                    <p>{item.detail}</p>
                    <button
                      className="underline"
                      onClick={() => setNote(item.brief.slice(0, 500))}
                    >
                      Use as brief
                    </button>
                  </div>
                ))}
        </section>
      ))}
      <p className="my-3">
        <a
          className="underline"
          href="https://ads.tiktok.com/business/creativecenter/inspiration/topads/pc/en"
          target="_blank"
          rel="noreferrer"
        >
          Browse TikTok Top Ads ↗
        </a>{" "}
        · Describe a technique you’d like to try below.
      </p>
      <textarea
        className="w-full rounded-lg border p-3"
        aria-label="Creative brief"
        maxLength={500}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Open on a product close-up, then reveal how it works."
      />
      <div className="flex flex-wrap gap-3">
        <button
          disabled={!note.trim()}
          className="underline"
          onClick={() =>
            void run(async () => {
              await navigator.clipboard.writeText(note);
              setMessage("Copied. Paste into Create for the intended brand.");
            })
          }
        >
          Copy brief
        </button>
        {memory &&
          (["save", "search"] as const).map((mode) => (
            <button
              key={mode}
              disabled={busy || note.trim().length < 3}
              className="underline"
              onClick={() =>
                void run(async () => {
                  setMatches(await brandReferences(brand, note, mode));
                  setMessage(
                    mode === "save"
                      ? "Saved for this brand."
                      : "Closest saved references",
                  );
                })
              }
            >
              {mode === "save" ? "Save reference" : "Find similar"}
            </button>
          ))}
      </div>
      {memory && (
        <p className="text-xs">
          Saving or searching sends this text to OpenAI for embedding.
        </p>
      )}
      <div role="status">{busy ? "Checking…" : message}</div>
      {matches.map((m) => (
        <button
          key={m}
          onClick={() => setNote(m)}
          className="mt-2 block text-left underline"
        >
          {m}
        </button>
      ))}
    </details>
  );
}
