import {
  AbsoluteFill,
  OffthreadVideo,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { AiVideoReelInput } from "../lib/brandforge/video/ai-video-reel";

export function AiVideoReel(input: AiVideoReelInput) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const fadeIn = interpolate(frame, [0, 10], [0, 1], {
    extrapolateRight: "clamp",
  });
  const endCard = interpolate(
    frame,
    [Math.max(0, durationInFrames - 24), durationInFrames],
    [0, 1],
    { extrapolateLeft: "clamp" },
  );
  return (
    <AbsoluteFill style={{ backgroundColor: input.primaryColour }}>
      <OffthreadVideo
        src={input.clipUrl}
        style={{ width: "100%", height: "100%", objectFit: "cover", opacity: fadeIn }}
      />
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(180deg, transparent 45%, rgba(0,0,0,.72) 100%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 58,
          right: 58,
          bottom: 78,
          color: "white",
          fontFamily: "Arial, sans-serif",
        }}
      >
        <p style={{ color: input.accentColour, fontSize: 22, fontWeight: 700, letterSpacing: 2, margin: 0 }}>
          {input.brandName.toUpperCase()}
        </p>
        <h1 style={{ fontSize: 52, lineHeight: 1, letterSpacing: -2, margin: "18px 0 0" }}>
          {input.headline}
        </h1>
        <p style={{ fontSize: 25, fontWeight: 700, margin: "20px 0 0" }}>
          {input.callToAction}
        </p>
      </div>
      {endCard > 0 && (
        <AbsoluteFill
          style={{
            alignItems: "center",
            backgroundColor: input.primaryColour,
            justifyContent: "center",
            opacity: endCard,
            padding: 64,
          }}
        >
          <p style={{ color: "white", fontFamily: "Arial, sans-serif", fontSize: 48, fontWeight: 800, textAlign: "center" }}>
            {input.brandName}
          </p>
          <p style={{ color: input.accentColour, fontFamily: "Arial, sans-serif", fontSize: 28, fontWeight: 700, textAlign: "center" }}>
            {input.callToAction}
          </p>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
}
