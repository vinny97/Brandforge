import type { CSSProperties, ReactNode } from "react";
import {
  AbsoluteFill,
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

const WHITE = "#F7F7F4";
const MUTED = "#8B8B86";
const GREEN = "#5CF08D";
const BLACK = "#050505";

const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};

const font: CSSProperties = {
  fontFamily: "Inter, Arial, Helvetica, sans-serif",
  color: WHITE,
};

function FadeScene({
  start,
  end,
  children,
  style,
}: {
  start: number;
  end: number;
  children: ReactNode;
  style?: CSSProperties;
}) {
  const frame = useCurrentFrame();
  if (frame < start || frame >= end) return null;

  const opacity = interpolate(
    frame,
    [start, start + 10, end - 10, end],
    [0, 1, 1, 0],
    clamp,
  );

  return (
    <AbsoluteFill style={{ opacity, ...style }}>
      {children}
    </AbsoluteFill>
  );
}

function RisingText({
  children,
  delay = 0,
  style,
}: {
  children: ReactNode;
  delay?: number;
  style?: CSSProperties;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const progress = spring({
    frame: frame - delay,
    fps,
    config: { damping: 18, stiffness: 130, mass: 0.8 },
  });

  return (
    <div
      style={{
        opacity: progress,
        transform: `translateY(${(1 - progress) * 48}px)`,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function Checkmark({ progress }: { progress: number }) {
  return (
    <svg
      width="54"
      height="54"
      viewBox="0 0 54 54"
      style={{ flex: "0 0 auto", overflow: "visible" }}
    >
      <path
        d="M10 28.5 21.5 40 45 14"
        fill="none"
        stroke={GREEN}
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength="1"
        strokeDasharray="1"
        strokeDashoffset={1 - progress}
      />
    </svg>
  );
}

function ChecklistItem({
  label,
  at,
  muted = false,
}: {
  label: string;
  at: number;
  muted?: boolean;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const progress = spring({
    frame: frame - at,
    fps,
    config: { damping: 17, stiffness: 150, mass: 0.65 },
  });
  const tick = interpolate(progress, [0.2, 1], [0, 1], clamp);

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 28,
        opacity: progress * (muted ? 0.68 : 1),
        transform: `translateX(${(1 - progress) * -46}px)`,
        fontSize: 58,
        lineHeight: 1,
        fontWeight: 650,
        letterSpacing: -2.2,
      }}
    >
      <Checkmark progress={tick} />
      <span>{label}</span>
    </div>
  );
}

function BrandWordmark() {
  const frame = useCurrentFrame();
  const glow = interpolate(
    Math.sin(frame / 18),
    [-1, 1],
    [0.28, 0.48],
  );

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
      <div
        style={{
          width: 62,
          height: 62,
          display: "grid",
          placeItems: "center",
          borderRadius: 18,
          color: BLACK,
          backgroundColor: GREEN,
          fontSize: 34,
          fontWeight: 900,
          boxShadow: `0 0 42px rgba(92, 240, 141, ${glow})`,
        }}
      >
        B
      </div>
      <span
        style={{
          fontSize: 36,
          fontWeight: 800,
          letterSpacing: -1.5,
        }}
      >
        BrandForge
      </span>
    </div>
  );
}

function ProgressLine({ start, end }: { start: number; end: number }) {
  const frame = useCurrentFrame();
  const width = interpolate(
    frame,
    [start, end],
    [0, 100],
    { ...clamp, easing: Easing.inOut(Easing.cubic) },
  );

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        bottom: 0,
        width: `${width}%`,
        height: 8,
        backgroundColor: GREEN,
      }}
    />
  );
}

export function FounderReality() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const ellipsis = ".".repeat(
    Math.min(3, Math.max(1, Math.floor((frame - 305) / 14) + 1)),
  );
  const uploadPulse = interpolate(
    Math.sin((frame - 405) / 7),
    [-1, 1],
    [0.98, 1.02],
  );
  const doneScale = spring({
    frame: frame - 520,
    fps,
    config: { damping: 13, stiffness: 120, mass: 0.8 },
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: BLACK,
        overflow: "hidden",
        ...font,
      }}
    >
      <div
        style={{
          position: "absolute",
          width: 640,
          height: 640,
          borderRadius: "50%",
          right: -410,
          top: 1040,
          background:
            "radial-gradient(circle, rgba(92,240,141,.075) 0%, rgba(92,240,141,0) 68%)",
        }}
      />

      <FadeScene
        start={0}
        end={108}
        style={{
          padding: "0 92px",
          justifyContent: "center",
        }}
      >
        <RisingText delay={2}>
          <div
            style={{
              color: GREEN,
              fontSize: 30,
              fontWeight: 800,
              letterSpacing: 4.5,
              textTransform: "uppercase",
              marginBottom: 42,
            }}
          >
            Founder reality
          </div>
        </RisingText>
        <RisingText
          delay={13}
          style={{
            fontSize: 88,
            lineHeight: 1.04,
            fontWeight: 780,
            letterSpacing: -5.5,
          }}
        >
          You finally finish
          <br />
          building your SaaS
          <span style={{ color: GREEN }}>...</span>
        </RisingText>
      </FadeScene>

      <FadeScene
        start={96}
        end={304}
        style={{
          padding: "190px 92px 160px",
        }}
      >
        <RisingText
          delay={106}
          style={{
            fontSize: 66,
            lineHeight: 1.06,
            fontWeight: 760,
            letterSpacing: -3.8,
            marginBottom: 72,
          }}
        >
          Now you need to:
        </RisingText>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 38,
          }}
        >
          <ChecklistItem label="Twitter" at={126} />
          <ChecklistItem label="LinkedIn" at={146} />
          <ChecklistItem label="Instagram" at={166} />
          <ChecklistItem label="TikTok" at={186} />
          <ChecklistItem label="Reddit" at={206} />
          <ChecklistItem label="Pinterest" at={226} />
          <ChecklistItem label="YouTube Shorts" at={246} />
        </div>
      </FadeScene>

      <FadeScene
        start={292}
        end={397}
        style={{
          padding: "0 92px",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            color: MUTED,
            fontSize: 58,
            fontWeight: 650,
            letterSpacing: -2.5,
            marginBottom: 50,
          }}
        >
          {ellipsis}
        </div>
        <RisingText
          delay={322}
          style={{
            fontSize: 76,
            lineHeight: 1.08,
            fontWeight: 760,
            letterSpacing: -4.5,
          }}
        >
          Guess I’ll never ship
          <br />
          another feature.
        </RisingText>
      </FadeScene>

      <FadeScene
        start={386}
        end={468}
        style={{
          padding: "0 92px",
          justifyContent: "center",
        }}
      >
        <RisingText
          delay={390}
          style={{
            color: GREEN,
            fontSize: 34,
            fontWeight: 820,
            letterSpacing: 5,
            textTransform: "uppercase",
            marginBottom: 48,
          }}
        >
          Then
        </RisingText>
        <RisingText
          delay={402}
          style={{
            fontSize: 86,
            lineHeight: 1,
            fontWeight: 800,
            letterSpacing: -5.5,
            transform: `scale(${uploadPulse})`,
            transformOrigin: "left center",
          }}
        >
          Upload
          <br />
          <span style={{ color: GREEN }}>one idea.</span>
        </RisingText>
      </FadeScene>

      <FadeScene
        start={456}
        end={548}
        style={{
          padding: "142px 92px 120px",
        }}
      >
        <BrandWordmark />
        <RisingText
          delay={463}
          style={{
            fontSize: 66,
            lineHeight: 1.04,
            fontWeight: 760,
            letterSpacing: -3.8,
            marginTop: 92,
            marginBottom: 70,
          }}
        >
          creates:
        </RisingText>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 44,
          }}
        >
          <ChecklistItem label="X Post" at={474} />
          <ChecklistItem label="Instagram" at={488} />
          <ChecklistItem label="TikTok" at={502} />
          <ChecklistItem label="LinkedIn" at={516} />
        </div>
      </FadeScene>

      <FadeScene
        start={536}
        end={600}
        style={{
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
        }}
      >
        <div
          style={{
            transform: `scale(${doneScale})`,
            opacity: doneScale,
          }}
        >
          <div
            style={{
              fontSize: 122,
              fontWeight: 850,
              letterSpacing: -7,
              lineHeight: 1,
            }}
          >
            Done<span style={{ color: GREEN }}>.</span>
          </div>
          <div
            style={{
              marginTop: 44,
              fontSize: 32,
              color: MUTED,
              fontWeight: 600,
              letterSpacing: -0.5,
            }}
          >
            One idea. Every platform.
          </div>
        </div>
      </FadeScene>

      <ProgressLine start={0} end={600} />
    </AbsoluteFill>
  );
}
