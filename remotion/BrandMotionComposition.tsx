import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { BrandMotionProps } from "./schema";

export function BrandMotionComposition(props: BrandMotionProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const entrance = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 90 },
  });
  const imageScale = interpolate(frame, [0, 240], [1.04, 1.13], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const ctaEntrance = spring({
    frame: frame - 70,
    fps,
    config: { damping: 16 },
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: props.backgroundColour,
        color: props.foregroundColour,
        fontFamily: "Arial, Helvetica, sans-serif",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: "0 0 auto",
          height: 18,
          backgroundColor: props.accentColour,
        }}
      />
      <div
        style={{
          height: "48%",
          overflow: "hidden",
          background: `linear-gradient(135deg, ${props.primaryColour}, ${props.accentColour})`,
        }}
      >
        {props.imageUrl ? (
          <Img
            src={props.imageUrl}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              transform: `scale(${imageScale})`,
            }}
          />
        ) : (
          <div
            style={{
              width: "100%",
              height: "100%",
              background: `radial-gradient(circle at 72% 44%, rgba(255,255,255,.5), transparent 24%), linear-gradient(135deg, ${props.accentColour}, ${props.primaryColour})`,
              transform: `scale(${imageScale})`,
            }}
          />
        )}
      </div>
      <div
        style={{
          flex: 1,
          padding: "96px 84px 110px",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 30,
            fontSize: 24,
            fontWeight: 800,
            letterSpacing: 4,
            textTransform: "uppercase",
            color: props.accentColour,
          }}
        >
          <span>{props.brandName}</span>
          {props.logoUrl ? (
            <Img
              src={props.logoUrl}
              style={{ width: 130, height: 80, objectFit: "contain" }}
            />
          ) : null}
        </div>
        <h1
          style={{
            margin: "70px 0 0",
            maxWidth: 900,
            fontSize: 104,
            lineHeight: 0.94,
            letterSpacing: -7,
            transform: `translateY(${(1 - entrance) * 70}px)`,
            opacity: entrance,
          }}
        >
          {props.headline}
        </h1>
        {props.supportingCopy ? (
          <p
            style={{
              margin: "46px 0 0",
              maxWidth: 760,
              fontSize: 38,
              lineHeight: 1.25,
              opacity: interpolate(frame, [30, 58], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              }),
            }}
          >
            {props.supportingCopy}
          </p>
        ) : null}
        <div
          style={{
            marginTop: "auto",
            width: "fit-content",
            borderRadius: 999,
            backgroundColor: props.primaryColour,
            color: "white",
            padding: "24px 42px",
            fontSize: 30,
            fontWeight: 800,
            transform: `scale(${ctaEntrance})`,
            opacity: ctaEntrance,
          }}
        >
          {props.callToAction}
        </div>
      </div>
    </AbsoluteFill>
  );
}
