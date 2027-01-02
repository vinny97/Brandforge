"use client";
import { trackedLink } from "@/lib/marketing-workflows/core";
import { createCreativeEditorLaunchHref } from "@/lib/creative-editor/launch-context";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reviewSlot } from "@/app/actions/weekly-review";
import { creditCost } from "@/lib/billing/credit-costs";
import { toDateTimeLocal, zonedDateTimeToUtc } from "@/lib/content/scheduling";
import { cn } from "@/lib/utils";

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
  const remainingCount = queue.length - skipped.length;
  const handledCount = cards.length - queue.length + skipped.length;
  const progressPercent = cards.length
    ? Math.round((handledCount / cards.length) * 100)
    : 0;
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
              save: "Saved for later.",
              edit: "Caption updated.",
              undo: "Returned to review.",
              restore: "Draft restored.",
              use_saved: "Saved draft moved into this slot.",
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
      {cards.length ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium text-[#6c6962]">
            <span>
              {remainingCount} awaiting review · {handledCount} of{" "}
              {cards.length} handled
            </span>
            <span>{progressPercent}%</span>
          </div>
          <div
            className="h-1.5 overflow-hidden rounded-full bg-[#eae4dc]"
            role="progressbar"
            aria-label="Weekly review progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPercent}
          >
            <div
              className="h-full rounded-full bg-[#246b45] transition-[width] duration-500 motion-reduce:transition-none"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      ) : null}
      <p role="status" aria-live="polite" className="min-h-5 text-sm">
        {message}
      </p>
      {!editable ? (
        <p className="rounded-xl border bg-[#faf8f5] p-3 text-sm text-[#6c6962]">
          You can view this review, but an owner, editor, or admin needs to make
          changes.
        </p>
      ) : null}
      {card ? (
        <ReviewCard
          key={card.id + card.updated}
          card={card}
          zone={zone}
          disabled={pending || !editable}
          act={act}
          skip={() => setSkipped([...skipped, card.id])}
          remaining={queue.length}
          awaiting={remainingCount}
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
            <div className="space-y-1">
              <p className="font-semibold">Review complete</p>
              <p className="text-sm text-[#6c6962]">
                {cards.filter((c) => c.status === "SCHEDULED").length} scheduled
                · {cards.filter((c) => c.status === "SKIPPED").length} saved for
                later · {cards.filter((c) => c.status === "PUBLISHED").length}{" "}
                published
              </p>
            </div>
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
  awaiting,
  alternatives,
}: {
  card: Card;
  zone: string;
  disabled: boolean;
  act: (c: Card, action: string, text?: string, time?: string) => void;
  skip: () => void;
  remaining: number;
  awaiting: number;
  alternatives: Card[];
}) {
  const [linkError, setLinkError] = useState("");
  const [mode, setMode] = useState("review"),
    [copy, setCopy] = useState(c.caption),
    [reason, setReason] = useState("");
  const [now] = useState(() => Date.now());
  const [next, setNext] = useState(() =>
    toDateTimeLocal(new Date(now + 86400000), zone),
  );
  const expired = Date.parse(c.shown) <= now;
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [dragIntent, setDragIntent] = useState<"approve" | "swap" | null>(null);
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
        <div className="flex items-center justify-between gap-2">
          <strong>
            {c.brand} · {c.provider}
          </strong>
          <span className="text-xs text-[#6c6962]">
            {awaiting} left to review
          </span>
        </div>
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
      <div className="overflow-hidden rounded-2xl border border-[#e7e2da] bg-white shadow-[0_10px_28px_rgba(23,23,22,0.05)]">
        <div className="flex items-center gap-2 border-b border-[#f0ebe3] px-3 py-2.5">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#171716] text-[11px] font-semibold uppercase text-white">
            {c.brand.trim().charAt(0) || "B"}
          </span>
          <span className="min-w-0 flex-1 truncate text-left text-xs font-semibold text-[#171716]">
            {c.brand}
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#847e77]">
            {c.provider}
          </span>
        </div>
        <div
          className="relative"
          style={{ touchAction: "pan-y" }}
          onTouchStart={(e) => {
            touch.current = {
              x: e.touches[0].clientX,
              y: e.touches[0].clientY,
            };
          }}
          onTouchMove={(e) => {
            if (!touch.current) return;
            const dx = e.touches[0].clientX - touch.current.x;
            const dy = e.touches[0].clientY - touch.current.y;
            if (Math.abs(dx) > 45 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
              setDragIntent(dx > 0 ? "approve" : "swap");
            } else {
              setDragIntent(null);
            }
          }}
          onTouchCancel={() => {
            touch.current = null;
            setDragIntent(null);
          }}
          onTouchEnd={(e) => {
            const t = touch.current;
            touch.current = null;
            setDragIntent(null);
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
              <video
                controls
                src={c.asset}
                className="mx-auto max-h-[50vh] w-full bg-[#faf8f5] object-contain"
              />
            ) : (
              <img
                className="mx-auto max-h-[50vh] w-full rounded-xl object-contain"
                src={c.asset}
                alt={c.reason}
              />
            )
          ) : (
            <p className="p-5 text-sm text-[#6c6962]">
              Preview unavailable. Open the project to inspect the creative.
            </p>
          )}
          {dragIntent ? (
            <div
              className={cn(
                "pointer-events-none absolute inset-x-4 top-4 flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold shadow-sm",
                dragIntent === "approve"
                  ? "bg-[#eaf7ee] text-[#246b45]"
                  : "bg-[#fff6eb] text-[#a04d19]",
              )}
              aria-hidden="true"
            >
              <span>
                {dragIntent === "approve"
                  ? "Release to approve"
                  : "Release to swap"}
              </span>
              <span aria-hidden="true">
                {dragIntent === "approve" ? "→" : "←"}
              </span>
            </div>
          ) : null}
        </div>
        <p className="whitespace-pre-wrap border-t border-[#f0ebe3] px-3.5 py-3 text-left text-sm">
          {c.caption} {c.tags}
        </p>
      </div>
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
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const raw = String(new FormData(e.currentTarget).get("link"));
                try {
                  const link = trackedLink(
                    raw,
                    c.provider,
                    c.campaign && c.campaign !== "Campaign"
                      ? c.campaign
                      : c.channel,
                    c.post,
                  );
                  const text = copy.trimEnd() + "\n" + link;
                  if (text.length > 2200) {
                    setLinkError("Shorten your caption to fit the link.");
                    return;
                  }
                  setCopy(text);
                  setLinkError("");
                  e.currentTarget.reset();
                } catch {
                  setLinkError("Enter an http or https link.");
                }
              }}
            >
              <input
                className="min-w-0 flex-1 rounded border px-2"
                type="url"
                required
                name="link"
                aria-label="Campaign destination"
                placeholder="https://your-site.com/offer"
              />
              <button className={button}>Add tracked link</button>
              {linkError && <span role="alert">{linkError}</span>}
            </form>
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
