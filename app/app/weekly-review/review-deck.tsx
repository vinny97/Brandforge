"use client";
import { createCreativeEditorLaunchHref } from "@/lib/creative-editor/launch-context";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reviewSlot } from "@/app/actions/weekly-review";
import { creditCost } from "@/lib/billing/credit-costs";
import { toDateTimeLocal, zonedDateTimeToUtc } from "@/lib/content/scheduling";

type Card = {
  post: string;
  channel: string;
  format: string;
  id: string;
  version: string;
  updated: string;
  shown: string;
  status: string;
  caption: string;
  tags: string;
  asset: string | null;
  video: boolean;
  project: string;
  brand: string;
  provider: string;
  campaign: string;
  reason: string;
};
const button =
  "rounded-full border px-4 py-2 text-sm font-semibold disabled:opacity-50";
export function ReviewDeck({
  preparing = false,
  cards,
  zone,
  editable,
}: {
  preparing?: boolean;
  cards: Card[];
  zone: string;
  editable: boolean;
}) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  useEffect(() => {
    if (!preparing) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 30000);
    return () => window.clearInterval(interval);
  }, [preparing, router]);
  const queue = cards.filter((c) => c.status === "NEEDS_APPROVAL");
  const card = queue.find((c) => !skipped.includes(c.id));
  function act(c: Card, action: string, text = "", time = c.shown) {
    start(async () => {
      try {
        const error = await reviewSlot({
          id: c.id,
          updated: c.updated,
          version: c.version,
          shown: c.shown,
          time,
          action,
          text,
        });
        setMessage(
          error ??
            {
              approve: "Post scheduled.",
              swap: "Replacement requested. Original saved.",
              save: "Draft saved.",
              edit: "Caption updated.",
              undo: "Returned to review.",
              restore: "Draft restored.",
            }[action] ??
            "Updated.",
        );
        router.refresh();
      } catch {
        setMessage(
          "Could not confirm the change. Refresh before trying again.",
        );
      }
    });
  }
  return (
    <>
      <p role="status">{message}</p>
      {card ? (
        <ReviewCard
          key={card.id + card.updated}
          card={card}
          zone={zone}
          disabled={pending || !editable}
          act={act}
          skip={() => setSkipped([...skipped, card.id])}
          remaining={queue.length}
          alternatives={cards.filter(
            (c) =>
              c.status === "SKIPPED" &&
              c.channel === card.channel &&
              c.format === card.format,
          )}
        />
      ) : (
        <div className="rounded-xl border p-5">
          {queue.length ? (
            <button onClick={() => setSkipped([])}>
              Resume {queue.length} pending posts →
            </button>
          ) : (
            "No posts waiting for review."
          )}
        </div>
      )}
      {(["SKIPPED", "SCHEDULED", "PUBLISHED"] as const).map((status) => {
        const rows = cards.filter((c) => c.status === status);
        return rows.length ? (
          <section key={status}>
            <h2 className="font-semibold">
              {status === "SKIPPED"
                ? "Saved for later"
                : status === "SCHEDULED"
                  ? "Scheduled"
                  : "Published"}{" "}
              ({rows.length})
            </h2>
            {rows.map((c) => (
              <div
                className="flex items-center justify-between gap-2 border-b py-2"
                key={c.id}
              >
                <Link href={`/app/projects/${c.project}`}>{c.reason}</Link>
                {status !== "PUBLISHED" && (
                  <button
                    className={button}
                    disabled={pending || !editable}
                    onClick={() =>
                      act(c, status === "SKIPPED" ? "restore" : "undo")
                    }
                  >
                    {status === "SKIPPED" ? "Restore" : "Undo approval"}
                  </button>
                )}
              </div>
            ))}
          </section>
        ) : null;
      })}
    </>
  );
}
function ReviewCard({
  card: c,
  zone,
  disabled,
  act,
  skip,
  remaining,
  alternatives,
}: {
  card: Card;
  zone: string;
  disabled: boolean;
  act: (c: Card, action: string, text?: string, time?: string) => void;
  skip: () => void;
  remaining: number;
  alternatives: Card[];
}) {
  const [mode, setMode] = useState("review"),
    [copy, setCopy] = useState(c.caption),
    [reason, setReason] = useState("");
  const [next, setNext] = useState(() =>
    toDateTimeLocal(new Date(Date.now() + 86400000), zone),
  );
  const expired = Date.parse(c.shown) <= Date.now();
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [hint, setHint] = useState("");
  function approve() {
    if (disabled || !c.asset) return;
    if (expired && mode !== "time") {
      setMode("time");
      return;
    }
    act(
      c,
      "approve",
      "",
      expired ? zonedDateTimeToUtc(next, zone).toISOString() : c.shown,
    );
  }
  return (
    <article className="space-y-4 rounded-2xl border bg-white p-5">
      <header>
        <strong>
          {c.brand} · {c.provider}
        </strong>
        <p>
          {new Date(c.shown).toLocaleString("en-GB", {
            timeZone: zone,
            dateStyle: "medium",
            timeStyle: "short",
          })}{" "}
          · {zone}
        </p>
        <small>
          {remaining} awaiting review · {c.campaign}
        </small>
      </header>
      <div
        style={{ touchAction: "pan-y" }}
        onTouchStart={(e) => {
          touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchMove={(e) => {
          if (touch.current) {
            const dx = e.touches[0].clientX - touch.current.x;
            setHint(Math.abs(dx) > 60 ? (dx > 0 ? "Approve" : "Swap") : "");
          }
        }}
        onTouchCancel={() => {
          touch.current = null;
          setHint("");
        }}
        onTouchEnd={(e) => {
          const t = touch.current;
          touch.current = null;
          setHint("");
          if (!t || disabled || mode !== "review") return;
          const dx = e.changedTouches[0].clientX - t.x,
            dy = e.changedTouches[0].clientY - t.y;
          if (Math.abs(dx) > 80 && Math.abs(dx) > 2 * Math.abs(dy)) {
            if (dx > 0) approve();
            else setMode("swap");
          }
        }}
      >
        {c.asset ? (
          c.video ? (
            <video controls src={c.asset} />
          ) : (
            <img
              className="mx-auto max-h-[50vh] rounded-xl object-contain"
              src={c.asset}
              alt={c.reason}
            />
          )
        ) : (
          <p>Preview unavailable. Open the project to inspect the creative.</p>
        )}
        {hint && <strong>{hint}</strong>}
      </div>
      <p className="whitespace-pre-wrap">
        {c.caption} {c.tags}
      </p>
      <p className="text-sm">{c.reason}</p>
      <fieldset disabled={disabled} className="flex flex-wrap gap-2">
        {mode === "review" ? (
          <>
            <button
              className={button + " bg-black text-white"}
              disabled={!c.asset}
              onClick={approve}
            >
              Approve
            </button>
            <button className={button} onClick={() => setMode("swap")}>
              Swap
            </button>
            <button className={button} onClick={() => act(c, "save")}>
              Save for later
            </button>
            <button className={button} onClick={() => setMode("edit")}>
              Edit
            </button>
            <button className={button} onClick={skip}>
              Skip for now
            </button>
          </>
        ) : mode === "edit" ? (
          <>
            <Link
              className="underline"
              href={createCreativeEditorLaunchHref({
                source: "APPROVAL",
                projectId: c.project,
                creativeVersionId: c.version,
                postId: c.post,
                returnPath: `/app/weekly-review?slot=${c.id}`,
              })}
            >
              Edit design
            </Link>
            <textarea
              aria-label="Caption"
              className="w-full rounded border p-3"
              maxLength={2200}
              value={copy}
              onChange={(e) => setCopy(e.target.value)}
            />
            <button
              className={button}
              disabled={!copy.trim()}
              onClick={() => act(c, "edit", copy)}
            >
              Save caption
            </button>
          </>
        ) : mode === "swap" ? (
          <>
            {alternatives.map((alt) => (
              <button
                key={alt.id}
                className={button}
                onClick={() => act(c, "use_saved", alt.id)}
              >
                Use saved draft · {alt.reason}
              </button>
            ))}
            <input
              aria-label="Swap reason"
              placeholder="What should change? (optional)"
              value={reason}
              maxLength={200}
              onChange={(e) => setReason(e.target.value)}
            />
            <button className={button} onClick={() => act(c, "swap", reason)}>
              Generate replacement · {creditCost("SINGLE_IMAGE_POST")} credits
            </button>
          </>
        ) : (
          <>
            <label>
              Choose a future time ({zone}){" "}
              <input
                type="datetime-local"
                value={next}
                onChange={(e) => setNext(e.target.value)}
              />
            </label>
            <button className={button} disabled={!next} onClick={approve}>
              Approve new time
            </button>
          </>
        )}
        {mode !== "review" && (
          <button className={button} onClick={() => setMode("review")}>
            Back
          </button>
        )}
      </fieldset>
      <Link className="underline" href={`/app/projects/${c.project}`}>
        Open project
      </Link>
    </article>
  );
}
