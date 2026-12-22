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
  const overlayStyle = input.overlayStyle ?? "editorial";
  const isTikTokNative = overlayStyle !== "editorial";
  const fadeIn = interpolate(frame, [0, 10], [0, 1], {
    extrapolateRight: "clamp",
  });
  const endCard = isTikTokNative
    ? 0
    : interpolate(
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
          background: isTikTokNative
            ? "linear-gradient(180deg, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.12) 45%, rgba(0,0,0,0.42) 100%)"
            : "linear-gradient(180deg, transparent 45%, rgba(0,0,0,.72) 100%)",
        }}
      />
      {isTikTokNative ? (
        <AbsoluteFill
          style={{
            padding: "260px 84px 320px 84px",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: "TikTok Sans, Arial, sans-serif",
          }}
        >
          {overlayStyle === "classic_outline" && (
            <p
              style={{
                margin: 0,
                maxWidth: 860,
                textAlign: "center",
                fontSize: 56,
                fontWeight: 800,
                lineHeight: 1.22,
                color: "#FFFFFF",
                WebkitTextStroke: "3.5px #111111",
                textShadow: "0 4px 18px rgba(0,0,0,0.68)",
              }}
            >
              {input.headline}
            </p>
          )}
          {overlayStyle === "white_box" && (
            <div
              style={{
                maxWidth: 860,
                backgroundColor: "#FFFFFF",
                color: "#111111",
                padding: "18px 30px",
                borderRadius: 18,
                fontSize: 48,
                fontWeight: 800,
                lineHeight: 1.2,
                textAlign: "center",
                boxShadow: "0 8px 24px rgba(0,0,0,0.32)",
              }}
            >
              {input.headline}
            </div>
          )}
          {overlayStyle === "subtitle_pill" && (
            <div
              style={{
                maxWidth: 860,
                backgroundColor: "rgba(15,15,18,0.78)",
                border: "2px solid rgba(255,255,255,0.18)",
                color: "#FFFFFF",
                padding: "28px 38px",
                borderRadius: 24,
                fontSize: 46,
                fontWeight: 700,
                lineHeight: 1.28,
                textAlign: "center",
              }}
            >
              {input.headline}
            </div>
          )}
        </AbsoluteFill>
      ) : (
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
      )}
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
