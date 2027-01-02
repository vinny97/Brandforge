"use client";
import { useState } from "react";
import {
  planPatternBatch,
  confirmPatternDraft,
} from "@/app/actions/creative-intelligence";
type Plan = Awaited<ReturnType<typeof planPatternBatch>>[number];
export function PatternBatch({
  brand,
  patterns,
}: {
  brand: string;
  patterns: { id: string; name: string }[];
}) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [done, setDone] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (patterns.length < 3) return null;
  const pending = plans.filter((p) => !done[p.id]);
  async function run() {
    setBusy(true);
    setError("");
    try {
      if (!plans.length) {
        setPlans(
          await planPatternBatch(
            brand,
            patterns.map((p) => p.id),
          ),
        );
        return;
      }
      for (const p of pending) {
        const project = await confirmPatternDraft(brand, p.id);
        setDone((prev) => ({ ...prev, [p.id]: project }));
      }
    } catch {
      setError(
        "Stopped. Check your credits and draft history before retrying. Completed drafts are kept.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="mt-4 rounded-2xl bg-orange-50 p-5 text-sm">
      <h3 className="font-semibold">Three ideas for Instagram</h3>
      <ol className="my-3 list-inside list-decimal space-y-2">
        {patterns.map((p, i) => {
          const plan = plans[i];
          return (
            <li key={p.id}>
              {plan?.title || p.name}{" "}
              {plan &&
                (done[plan.id] ? (
                  <a
                    className="underline"
                    href={"/app/projects/" + done[plan.id]}
                  >
                    Open draft
                  </a>
                ) : (
                  " · " + plan.credits + " credits"
                ))}
            </li>
          );
        })}
      </ol>
      {(!plans.length || pending.length > 0) && (
        <button
          disabled={busy}
          onClick={run}
          className="rounded-full bg-zinc-900 px-4 py-2 text-white disabled:opacity-60"
        >
          {busy
            ? "Working…"
            : !plans.length
              ? "Preview three drafts"
              : (pending.length === 3
                  ? "Generate all three"
                  : "Generate remaining") +
                " · " +
                pending.reduce((sum, p) => sum + p.credits, 0) +
                " estimated credits"}
        </button>
      )}
      <p role="status" className="mt-2">
        {error || "Drafts only. Review each post before publishing."}
      </p>
    </section>
  );
}
