/**
 * Local end-to-end probe for the onboarding free-reel slot.
 * Mirrors lib/brandforge/video/autopilot-reel-service.ts but without the DB:
 * builds the same ReelInput shape and renders through HyperframesVideoCreativeRenderer.
 */
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HyperframesVideoCreativeRenderer } from "../lib/brandforge/video/hyperframes-renderer";
import { buildReelInputFromScrapedBrand } from "../lib/brandforge/video/scraped-reel-builder";

async function main() {
  const input = buildReelInputFromScrapedBrand({
    brandName: "Probe Dental",
    logoUrl: null,
    colours: {
      background: "#FAF9F7",
      foreground: "#18181B",
      accent: "#0E7490",
      secondary: "#52525B",
    },
    fonts: { heading: null, body: null },
    scrapedImageUrls: [],
    composition: "product_spotlight",
    motionStyle: "premium",
    beats: [
      { headline: "Probe Dental", body: "Clear, calm dentistry for the whole family." },
      { headline: "Same-day appointments", body: "When teeth hurt, waiting is not an option." },
      { headline: "Book your visit", body: "Call today and take the first step." },
    ],
    callToAction: "Book your visit",
    audioUrl: null,
    fps: 30,
  });

  const renderer = new HyperframesVideoCreativeRenderer();
  const started = Date.now();
  const rendered = await renderer.renderReel(input);
  const bytes = await readFile(rendered.path);
  console.log(
    JSON.stringify({
      ok: true,
      elapsedMs: Date.now() - started,
      path: rendered.path,
      durationFrames: rendered.durationFrames,
      fps: rendered.fps,
      sizeBytes: bytes.byteLength,
      head: [...bytes.subarray(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join(""),
    }),
  );
  await rm(join(rendered.path, ".."), { recursive: true, force: true }).catch(() => undefined);
}

main().catch((error) => {
  console.error(
    JSON.stringify({
      ok: false,
      message: error instanceof Error ? error.message : String(error),
      cause: error instanceof Error && error.cause ? String((error.cause as Error).message) : undefined,
    }),
  );
  process.exit(1);
});
