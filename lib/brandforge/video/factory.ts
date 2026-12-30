import { HyperframesVideoCreativeRenderer } from "./hyperframes-renderer";
import {
  RemotionVideoCreativeRenderer,
  type VideoCreativeRenderer,
} from "./renderer";

export type VideoRenderEngine = "bloodmotion" | "hyperframes" | "remotion";

export function resolveVideoRenderEngine(
  envValue: string | undefined = process.env.VIDEO_RENDER_ENGINE,
): VideoRenderEngine {
  const normalized = envValue?.trim().toLowerCase();
  if (normalized === "remotion") return "remotion";
  if (normalized === "bloodmotion") return "bloodmotion";
  return "hyperframes";
}

/**
 * Returns the configured video renderer. HyperFramesVideoCreativeRenderer
 * automatically accelerates renders with bloodmotion (browserless HTML-to-video)
 * whenever the binary is installed, falling back seamlessly to HyperFrames.
 */
export function createVideoCreativeRenderer(
  engine: VideoRenderEngine = resolveVideoRenderEngine(),
): VideoCreativeRenderer {
  if (engine === "remotion") {
    return new RemotionVideoCreativeRenderer();
  }
  return new HyperframesVideoCreativeRenderer();
}
