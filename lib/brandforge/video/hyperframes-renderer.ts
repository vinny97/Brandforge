import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, extname, join } from "node:path";
import { promisify } from "node:util";
import { BrandForgeError } from "../errors";
import {
  aiVideoReelDuration,
  aiVideoReelInputSchema,
  type AiVideoReelInput,
} from "./ai-video-reel";
import {
  buildHyperframesAiBrollReelHtml,
  buildHyperframesReelHtml,
} from "./hyperframes-templates";
import type { VideoCreativeRenderer } from "./renderer";
import { reelDuration, reelInputSchema, type ReelInput } from "./types";

const execFileAsync = promisify(execFile);

const CONTENT_TYPE_EXTENSIONS: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "audio/mpeg": ".mp3",
  "audio/wav": ".wav",
  "audio/ogg": ".ogg",
};

function inferExtension(urlOrPath: string, contentType?: string | null): string {
  const mime = contentType?.split(";")[0]?.trim().toLowerCase();
  if (mime && CONTENT_TYPE_EXTENSIONS[mime]) {
    return CONTENT_TYPE_EXTENSIONS[mime];
  }
  try {
    const pathname = urlOrPath.startsWith("http")
      ? new URL(urlOrPath).pathname
      : urlOrPath;
    const ext = extname(pathname).toLowerCase();
    if (ext && ext.length <= 5) return ext;
  } catch {
    // ignore malformed URL
  }
  return ".bin";
}

async function stageAsset(
  urlOrPath: string,
  assetsDir: string,
  stem: string,
): Promise<string | null> {
  try {
    if (urlOrPath.startsWith("file://")) {
      const localPath = new URL(urlOrPath).pathname;
      const ext = inferExtension(localPath);
      const filename = `${stem}${ext}`;
      await copyFile(localPath, join(/*turbopackIgnore: true*/ assetsDir, filename));
      return `assets/${filename}`;
    }

    if (urlOrPath.startsWith("http://") || urlOrPath.startsWith("https://")) {
      const response = await fetch(urlOrPath, {
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) return null;
      const buffer = Buffer.from(await response.arrayBuffer());
      const ext = inferExtension(urlOrPath, response.headers.get("content-type"));
      const filename = `${stem}${ext}`;
      await writeFile(join(/*turbopackIgnore: true*/ assetsDir, filename), buffer);
      return `assets/${filename}`;
    }

    return null;
  } catch {
    return null;
  }
}

export interface HyperframesRendererOptions {
  /** Override CLI command (defaults to the pinned local install, else npx). */
  command?: string;
  /** Render timeout in milliseconds (defaults to 180s, env-overridable). */
  timeoutMs?: number;
}

/**
 * Prefer the pinned hyperframes dependency so rendering never depends on the
 * npm registry at request time. The worker image bakes this in (plus the
 * chrome-headless-shell browser); local dev gets it from node_modules too.
 */
function resolveLocalHyperframesScript(): string | null {
  try {
    const require = createRequire(import.meta.url);
    const packageJsonPath = require.resolve("hyperframes/package.json");
    const binPath = join(dirname(packageJsonPath), "bin", "hyperframes.mjs");
    return binPath;
  } catch {
    return null;
  }
}

function resolveRenderTimeoutMs(explicit?: number): number {
  if (explicit !== undefined && Number.isFinite(explicit) && explicit > 0)
    return explicit;
  const fromEnv = Number(process.env.HYPERFRAMES_RENDER_TIMEOUT_MS);
  if (Number.isFinite(fromEnv) && fromEnv > 0) return fromEnv;
  return 180_000;
}

/**
 * Zero-AI-video-cost renderer built on HyperFrames (HTML/CSS/GSAP + real scraped
 * business photography + optional AI B-roll background video).
 */
export class HyperframesVideoCreativeRenderer implements VideoCreativeRenderer {
  private readonly command: string;
  private readonly localScript: string | null;
  private readonly timeoutMs: number;

  constructor(options: HyperframesRendererOptions = {}) {
    const localScript = resolveLocalHyperframesScript();
    this.localScript =
      !options.command && !process.env.HYPERFRAMES_BIN ? localScript : null;
    this.command =
      options.command ??
      process.env.HYPERFRAMES_BIN ??
      (localScript ? process.execPath : "npx");
    this.timeoutMs = resolveRenderTimeoutMs(options.timeoutMs);
  }

  private async runHyperframesRender(
    projectDir: string,
    outputPath: string,
    fps: number,
  ): Promise<void> {
    const renderArgs = ["render", "--fps", String(fps), "-o", outputPath];
    const args =
      this.command === "npx"
        ? ["-y", "hyperframes", ...renderArgs]
        : this.localScript
          ? [this.localScript, ...renderArgs]
          : renderArgs;

    await execFileAsync(this.command, args, {
      cwd: projectDir,
      timeout: this.timeoutMs,
      maxBuffer: 10 * 1024 * 1024,
      env: {
        ...process.env,
        HYPERFRAMES_SKIP_SKILLS: "1",
        HYPERFRAMES_NO_TELEMETRY: "1",
        HYPERFRAMES_NO_UPDATE_CHECK: "1",
      },
    });
  }

  private async writeProjectMetadata(projectDir: string, name: string) {
    await writeFile(
      join(projectDir, "hyperframes.json"),
      JSON.stringify(
        {
          paths: {
            blocks: "compositions",
            components: "compositions/components",
            assets: "assets",
          },
          media: { autoProxy: true },
        },
        null,
        2,
      ),
    );
    await writeFile(
      join(projectDir, "meta.json"),
      JSON.stringify({ id: randomUUID(), name }, null, 2),
    );
  }

  async renderReel(raw: ReelInput) {
    const input = reelInputSchema.parse(raw);
    const renderDirectory = join(tmpdir(), "brandforge-hyperframes", randomUUID());
    const assetsDir = join(renderDirectory, "assets");
    await mkdir(assetsDir, { recursive: true });

    const output = join(renderDirectory, `${input.composition}.mp4`);

    try {
      const logoSrc = input.brand.logoUrl
        ? await stageAsset(input.brand.logoUrl, assetsDir, "brand-logo")
        : null;

      const sceneImageSrcs = await Promise.all(
        input.scenes.map((scene, index) =>
          scene.imageUrl
            ? stageAsset(scene.imageUrl, assetsDir, `scene-${index}`)
            : Promise.resolve(null),
        ),
      );

      const audioSrc = input.audioUrl
        ? await stageAsset(input.audioUrl, assetsDir, "bgm")
        : null;

      const html = buildHyperframesReelHtml(input, {
        logoSrc,
        sceneImageSrcs,
        audioSrc,
      });

      await this.writeProjectMetadata(renderDirectory, input.composition);
      await writeFile(join(renderDirectory, "index.html"), html, "utf8");
      await this.runHyperframesRender(renderDirectory, output, input.fps);

      return {
        path: output,
        durationFrames: reelDuration(input),
        fps: input.fps,
      };
    } catch (error) {
      throw new BrandForgeError(
        "video_rendering",
        "HyperFrames rendering failed.",
        true,
        "The Reel could not be rendered. BrandForge will keep the draft ready for retry.",
        { cause: error },
      );
    }
  }

  renderAnimatedStory(input: ReelInput) {
    return this.renderReel(input);
  }

  renderCarouselVideo(input: ReelInput) {
    return this.renderReel(input);
  }

  async renderAiVideoReel(raw: AiVideoReelInput) {
    const input = aiVideoReelInputSchema.parse(raw);
    const renderDirectory = join(tmpdir(), "brandforge-hyperframes", randomUUID());
    const assetsDir = join(renderDirectory, "assets");
    await mkdir(assetsDir, { recursive: true });

    const output = join(renderDirectory, "ai-video-reel.mp4");

    try {
      const clipSrc =
        (await stageAsset(input.clipUrl, assetsDir, "broll")) ?? input.clipUrl;

      const html = buildHyperframesAiBrollReelHtml(input, { clipSrc });
      await this.writeProjectMetadata(renderDirectory, "ai-video-reel");
      await writeFile(join(renderDirectory, "index.html"), html, "utf8");
      await this.runHyperframesRender(renderDirectory, output, input.fps);

      return {
        path: output,
        durationFrames: aiVideoReelDuration(input),
        fps: input.fps,
      };
    } catch (error) {
      throw new BrandForgeError(
        "video_rendering",
        "HyperFrames AI B-roll rendering failed.",
        true,
        "The Reel could not be assembled. Your video credit has been returned.",
        { cause: error },
      );
    }
  }
}
