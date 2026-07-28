import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import {
  reelInputSchema,
  remotionCompositionId,
  type ReelInput,
} from "./types";
import {
  aiVideoReelInputSchema,
  type AiVideoReelInput,
} from "./ai-video-reel";
import { BrandForgeError } from "../errors";

let bundled: Promise<string> | null = null;

export interface VideoCreativeRenderer {
  renderReel(
    input: ReelInput,
  ): Promise<{ path: string; durationFrames: number; fps: number }>;
  renderAnimatedStory(
    input: ReelInput,
  ): Promise<{ path: string; durationFrames: number; fps: number }>;
  renderCarouselVideo(
    input: ReelInput,
  ): Promise<{ path: string; durationFrames: number; fps: number }>;
  renderAiVideoReel(
    input: AiVideoReelInput,
  ): Promise<{ path: string; durationFrames: number; fps: number }>;
}

export class RemotionVideoCreativeRenderer implements VideoCreativeRenderer {
  private serveUrl() {
    return (bundled ??= bundle({
      entryPoint: join(process.cwd(), "remotion/index.ts"),
      onProgress: () => undefined,
    }));
  }
  async renderReel(raw: ReelInput) {
    const input = reelInputSchema.parse(raw);
    const renderDirectory = join(tmpdir(), "brandforge-remotion", randomUUID());
    await mkdir(renderDirectory, { recursive: true });
    const output = join(renderDirectory, `${input.composition}.mp4`);
    try {
      const serveUrl = await this.serveUrl();
      const composition = await selectComposition({
        serveUrl,
        id: remotionCompositionId(input.composition),
        inputProps: input,
      });
      await renderMedia({
        serveUrl,
        composition,
        codec: process.env.REMOTION_OUTPUT_CODEC === "h265" ? "h265" : "h264",
        outputLocation: output,
        inputProps: input,
        concurrency: Math.max(
          1,
          Math.min(4, Number(process.env.REMOTION_RENDER_CONCURRENCY || 1)),
        ),
        chromiumOptions: { disableWebSecurity: true },
        timeoutInMilliseconds: 120000,
      });
      return {
        path: output,
        durationFrames: composition.durationInFrames,
        fps: composition.fps,
      };
    } catch (error) {
      throw new BrandForgeError(
        "video_rendering",
        "Remotion rendering failed.",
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
    const renderDirectory = join(tmpdir(), "brandforge-remotion", randomUUID());
    await mkdir(renderDirectory, { recursive: true });
    const output = join(renderDirectory, "ai-video-reel.mp4");
    try {
      const serveUrl = await this.serveUrl();
      const composition = await selectComposition({
        serveUrl,
        id: "Ai-Video-Reel",
        inputProps: input,
      });
      await renderMedia({
        serveUrl,
        composition,
        codec: process.env.REMOTION_OUTPUT_CODEC === "h265" ? "h265" : "h264",
        outputLocation: output,
        inputProps: input,
        concurrency: Math.max(
          1,
          Math.min(4, Number(process.env.REMOTION_RENDER_CONCURRENCY || 1)),
        ),
        chromiumOptions: { disableWebSecurity: true },
        timeoutInMilliseconds: 120000,
      });
      return {
        path: output,
        durationFrames: composition.durationInFrames,
        fps: composition.fps,
      };
    } catch (error) {
      throw new BrandForgeError(
        "video_rendering",
        "Remotion rendering failed.",
        true,
        "The Reel could not be assembled. Your video credit has been returned.",
        { cause: error },
      );
    }
  }
}
