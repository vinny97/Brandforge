"use client";
import { useState } from "react";
import {
  ATTRIBUTES,
  emptyDNA,
  VOICES,
  type CreativeDNAState,
} from "@/lib/creative-dna/schemas";
import { renderOptions } from "@/lib/creative-dna/poster";
import { direct, saveDirection } from "./actions";
type Brand = {
  name: string;
  id: string;
  creative_dna: Partial<CreativeDNAState> | null;
  primary_colour: string;
};
const field =
  "mt-1 block w-full rounded-xl border border-zinc-200 bg-white p-3 text-sm font-normal";
const button =
  "rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50";
export default function Director({ brands }: { brands: Brand[] }) {
  const [id, setId] = useState(brands[0].id);
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-orange-700">
            Studio / Instagram
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">
            Creative Director
          </h1>
        </div>
        <select
          aria-label="Active brand"
          value={id}
          className="rounded-xl border bg-white p-3"
          onChange={(e) => setId(e.target.value)}
        >
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>
      <Desk key={id} brand={brands.find((b) => b.id === id)!} />
    </main>
  );
}
function Desk({ brand }: { brand: Brand }) {
  const [dna, setDna] = useState({ ...emptyDNA, ...brand.creative_dna });
  const [brief, setBrief] = useState("");
  const [copy, setCopy] = useState({
    headline: "",
    cta: "",
    caption: "",
    idea: "",
  });
  const [photo, setPhoto] = useState<HTMLImageElement>();
  const [cards, setCards] = useState<ReturnType<typeof renderOptions>>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function work(fn: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await fn();
    } catch {
      setMessage(
        "Could not complete this step. Check your image, permissions and provider settings.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function load(file: File) {
    setPhoto(undefined);
    setCards([]);
    const src = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = src;
      await img.decode();
      setPhoto(img);
    } finally {
      URL.revokeObjectURL(src);
    }
  }
  return (
    <fieldset disabled={busy} className="space-y-5 text-sm">
      <details className="rounded-2xl border bg-white p-5">
        <summary className="cursor-pointer font-semibold">
          Creative preferences for {brand.name}
        </summary>
        <div className="my-4 grid gap-3 sm:grid-cols-3">
          {ATTRIBUTES.map(({ key, label }) => (
            <label key={key}>
              {label}
              <select
                className={field}
                value={dna[key] ?? ""}
                onChange={(e) => {
                  setDna({ ...dna, [key]: e.target.value || null });
                  setCards([]);
                }}
              >
                <option value="">Automatic</option>
                {VOICES[key].map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <button
          className={button}
          onClick={() =>
            work(async () => {
              await saveDirection(brand.id, dna);
              setMessage("Preferences saved.");
            })
          }
        >
          Save preferences
        </button>
      </details>
      <div className="grid gap-5 md:grid-cols-2">
        <section className="space-y-4 rounded-2xl border bg-white p-5">
          <label className="block font-semibold">
            What are you promoting?
            <textarea
              className={field}
              rows={4}
              maxLength={500}
              value={brief}
              placeholder="A new morning blend for people who brew coffee at home…"
              onChange={(e) => setBrief(e.target.value)}
            />
          </label>
          <button
            disabled={brief.trim().length < 3}
            className={button}
            onClick={() =>
              work(async () => {
                await saveDirection(brand.id, dna);
                setCopy(await direct(brand.id, brief));
                setCards([]);
              })
            }
          >
            Save preferences & draft copy
          </button>
          <p>{copy.idea}</p>
          <label className="block font-semibold">
            Original product photo
            <input
              className={field}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void work(() => load(f));
              }}
            />
          </label>
          <p className="text-zinc-500">
            Your photo stays in this browser. Each design uses the entire image
            and preserves its colours and packaging.
          </p>
        </section>
        <section className="space-y-4 rounded-2xl border bg-white p-5">
          {(["headline", "cta", "caption"] as const).map((k) => (
            <label className="block font-semibold" key={k}>
              {
                {
                  headline: "Headline",
                  cta: "Call to action",
                  caption: "Post caption",
                }[k]
              }
              <textarea
                rows={k === "caption" ? 4 : 2}
                maxLength={{ headline: 90, cta: 40, caption: 2200 }[k]}
                className={field}
                value={copy[k]}
                onChange={(e) => {
                  setCopy({ ...copy, [k]: e.target.value });
                  setCards([]);
                }}
              />
            </label>
          ))}
          <button
            className={button}
            disabled={!photo || !copy.headline.trim() || !copy.cta.trim()}
            onClick={() =>
              photo &&
              setCards(
                renderOptions(
                  photo,
                  brand.name,
                  copy.headline,
                  copy.cta,
                  dna,
                  brand.primary_colour,
                ),
              )
            }
          >
            Compare three designs
          </button>
        </section>
      </div>
      <p role="status">{busy ? "Working…" : message}</p>
      {cards.length > 0 && (
        <>
          <p>
            Ranked by readability, image coverage, resolution and layout
            preference. Check all claims before sharing.
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            {cards.map((card) => (
              <section
                className="space-y-3 rounded-xl border bg-white p-3"
                key={card.name}
              >
                <div
                  ref={(el) => {
                    if (el) {
                      card.canvas.style.width = "100%";
                      el.replaceChildren(card.canvas);
                    }
                  }}
                />
                <strong>
                  {card.name} · {card.score}/100
                </strong>
                <p>{card.reason}</p>
                {card.fits && (
                  <a
                    className="inline-block font-medium underline"
                    href={card.canvas.toDataURL("image/png")}
                    download={card.name + ".png"}
                  >
                    Download 1080 × 1350 PNG
                  </a>
                )}
              </section>
            ))}
          </div>
        </>
      )}
    </fieldset>
  );
}
