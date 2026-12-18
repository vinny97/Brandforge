import { HyperframesVideoCreativeRenderer } from "./hyperframes-renderer";
import {
  RemotionVideoCreativeRenderer,
  type VideoCreativeRenderer,
} from "./renderer";

export type VideoRenderEngine = "hyperframes" | "remotion";

export function resolveVideoRenderEngine(
  envValue: string | undefined = process.env.VIDEO_RENDER_ENGINE,
): VideoRenderEngine {
  return envValue?.trim().toLowerCase() === "remotion"
    ? "remotion"
    : "hyperframes";
}

/**
 * Returns the configured video renderer. Defaults to HyperFrames for
 * low-cost, scraped-asset 9:16 reels and hybrid AI B-roll compositing.
 */
export function createVideoCreativeRenderer(
  engine: VideoRenderEngine = resolveVideoRenderEngine(),
): VideoCreativeRenderer {
  if (engine === "remotion") {
    return new RemotionVideoCreativeRenderer();
  }
  return new HyperframesVideoCreativeRenderer();
}
