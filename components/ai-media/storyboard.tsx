"use client";
import { useState } from "react";
export type StudioContext = {
  workspace: string;
  brands: { id: string; name: string }[];
  refs: { id: string; brand: string; url: string }[];
};
type Clip = { id: string; status: string; signedUrl: string | null };
const presenters = [
  "Friendly founder speaking to camera",
  "Enthusiastic product demonstrator",
  "Hands only with a calm voiceover",
];
const beats = ["Hook", "Demonstration", "Call to action"];
const field =
  "block w-full rounded-xl border border-zinc-200 bg-white p-3 text-sm";
const button =
  "rounded-full bg-zinc-900 px-4 py-2 text-sm text-white disabled:opacity-40";
export function Storyboard({
  studio,
  video,
  history,
  refresh,
}: {
  studio: StudioContext;
  video?: { creditCost: number; available: boolean };
  history: Clip[];
  refresh: () => Promise<void>;
}) {
  const [brand, setBrand] = useState(studio.brands[0]?.id ?? "");
  const [presenter, setPresenter] = useState(presenters[0]);
  const [image, setImage] = useState("");
  const [product, setProduct] = useState("");
  const [lines, setLines] = useState(["", "", ""]);
  const [approved, approve] = useState(false);
  const [clips, setClips] = useState<Record<number, Clip>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [keys, setKeys] = useState<Record<number, string>>({});
  function reset() {
    approve(false);
    setKeys({});
    setClips({});
    setError("");
  }
  async function generate(i: number) {
    setBusy(true);
    setError("");
    const key = keys[i] || crypto.randomUUID();
    setKeys((prev) => ({ ...prev, [i]: key }));
    try {
      const response = await fetch("/api/ai-media/videos/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: studio.workspace,
          brandId: brand,
          workflow: "ugc",
          modelKey: "ltx-video-modal",
          idempotencyKey: key,
          mode: "image_to_video",
          sourceAssetId: image || undefined,
          durationSeconds: 5,
          aspectRatio: "9:16",
          prompt:
            "Vertical creator video. " +
            presenter +
            ". Natural light and handheld framing. Product: " +
            product +
            ". " +
            beats[i] +
            ": " +
            lines[i],
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.generation?.id) {
        setError(result.error || "Check video history before retrying.");
        return;
      }
      setClips((prev) => ({ ...prev, [i]: result.generation }));
      setKeys((prev) => ({ ...prev, [i]: "" }));
      await refresh();
    } catch {
      setError(
        "Could not confirm status. Check video history before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-5">
      <h2 className="text-xl font-semibold">UGC storyboard</h2>
      <p className="mb-4 text-sm text-zinc-600">
        Plan three independent 5-second clips. Approval is free. Each render
        uses credits. Presenter styles guide the model, so faces may vary.
      </p>
      <fieldset disabled={busy} className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            Brand
            <select
              className={field}
              value={brand}
              onChange={(e) => {
                reset();
                setBrand(e.target.value);
                setImage("");
                setProduct("");
                setLines(["", "", ""]);
              }}
            >
              {studio.brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Presenter style
            <select
              className={field}
              value={presenter}
              onChange={(e) => {
                reset();
                setPresenter(e.target.value);
              }}
            >
              {presenters.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="block">
          Product and verified benefit
          <input
            className={field}
            maxLength={300}
            placeholder="e.g. Brew & Bean coffee, roasted daily"
            value={product}
            onChange={(e) => {
              reset();
              setProduct(e.target.value);
            }}
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm">
            Choose a starting image for all three clips. Use a photo of the
            presenter with the product.
          </span>
          {!studio.refs.some((r) => r.brand === brand) && (
            <a className="underline" href="/app/brand/assets">
              Add a brand photo
            </a>
          )}
          {studio.refs
            .filter((r) => r.brand === brand)
            .map((r, i) => (
              <button
                key={r.id}
                aria-label={"Use image " + (i + 1)}
                aria-pressed={image === r.id}
                onClick={() => {
                  reset();
                  setImage(r.id);
                }}
                className="h-14 w-14 rounded-lg border-2 bg-cover bg-center aria-pressed:border-orange-600"
                style={{
                  backgroundImage: "url(" + JSON.stringify(r.url) + ")",
                }}
              />
            ))}
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {beats.map((beat, i) => {
            const clip = history.find((c) => c.id === clips[i]?.id) ?? clips[i];
            const working =
              clip &&
              [
                "QUEUED",
                "PROCESSING",
                "PENDING",
                "RUNNING",
                "UNKNOWN",
                "STORED",
              ].includes(clip.status);
            return (
              <div className="space-y-3 rounded-xl bg-zinc-50 p-3" key={beat}>
                <label>
                  0{i + 1} · {beat}
                  <textarea
                    className={field}
                    rows={4}
                    maxLength={520}
                    placeholder={
                      [
                        "What catches their attention?",
                        "Show the product in use.",
                        "What should viewers do next?",
                      ][i]
                    }
                    value={lines[i]}
                    onChange={(e) => {
                      approve(false);
                      setKeys({ ...keys, [i]: "" });
                      const next = { ...clips };
                      delete next[i];
                      setClips(next);
                      setLines(
                        lines.map((l, j) => (j === i ? e.target.value : l)),
                      );
                    }}
                  />
                </label>
                {clip && <p className="text-xs">{clip.status}</p>}
                {clip?.signedUrl && (
                  <video
                    className="max-h-80 w-full"
                    controls
                    src={clip.signedUrl}
                  />
                )}
                <button
                  className={button}
                  disabled={!approved || !video?.available || !!working}
                  onClick={() => generate(i)}
                >
                  {clip ? "Regenerate" : "Generate"} scene{" "}
                  {video && "· " + video.creditCost + " credits"}
                </button>
              </div>
            );
          })}
        </div>
        <button
          className={button}
          disabled={
            !brand ||
            !image ||
            !product.trim() ||
            lines.some((l) => !l.trim()) ||
            approved
          }
          onClick={() => approve(true)}
        >
          {approved ? "Storyboard approved" : "Approve storyboard"}
        </button>
        <p role="status" className="text-sm">
          {error ||
            (!video?.available
              ? "Video generation is unavailable. You can still plan your scenes."
              : "This storyboard lasts for this page session. Rendered clips stay in video history.")}
        </p>
      </fieldset>
    </section>
  );
}
