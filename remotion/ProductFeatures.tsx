import type { CSSProperties, ReactNode } from "react";
import {
  AbsoluteFill,
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

const BG = "#08090A";
const PANEL = "#121416";
const PANEL_2 = "#181A1D";
const WHITE = "#F7F7F2";
const MUTED = "#92979D";
const GREEN = "#5CF08D";
const PURPLE = "#B57BFF";
const BORDER = "rgba(255,255,255,.1)";

const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};

const baseFont: CSSProperties = {
  fontFamily: "Inter, Arial, Helvetica, sans-serif",
  color: WHITE,
};

function Scene({
  start,
  end,
  children,
}: {
  start: number;
  end: number;
  children: ReactNode;
}) {
  const frame = useCurrentFrame();
  if (frame < start || frame >= end) return null;

  const opacity = interpolate(
    frame,
    [start, start + 12, end - 12, end],
    [0, 1, 1, 0],
    clamp,
  );

  return <AbsoluteFill style={{ opacity }}>{children}</AbsoluteFill>;
}

function Enter({
  at,
  children,
  style,
  distance = 42,
}: {
  at: number;
  children: ReactNode;
  style?: CSSProperties;
  distance?: number;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const value = spring({
    frame: frame - at,
    fps,
    config: { damping: 18, stiffness: 125, mass: 0.8 },
  });

  return (
    <div
      style={{
        opacity: value,
        transform: `translateY(${(1 - value) * distance}px)`,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: compact ? 12 : 16 }}>
      <div
        style={{
          width: compact ? 46 : 58,
          height: compact ? 46 : 58,
          borderRadius: compact ? 13 : 17,
          display: "grid",
          placeItems: "center",
          color: "#0A0B0B",
          fontWeight: 950,
          fontSize: compact ? 25 : 31,
          background: `linear-gradient(135deg, ${GREEN}, #9BFFBD)`,
          boxShadow: "0 0 30px rgba(92,240,141,.18)",
        }}
      >
        B
      </div>
      <span
        style={{
          fontSize: compact ? 27 : 34,
          fontWeight: 800,
          letterSpacing: -1.3,
        }}
      >
        BrandForge
      </span>
    </div>
  );
}

function Kicker({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        color: GREEN,
        fontSize: 25,
        fontWeight: 850,
        letterSpacing: 4.5,
        textTransform: "uppercase",
      }}
    >
      {children}
    </div>
  );
}

function Header({
  kicker,
  title,
  body,
  start,
}: {
  kicker: string;
  title: ReactNode;
  body: string;
  start: number;
}) {
  return (
    <div style={{ padding: "142px 82px 0" }}>
      <Enter at={start}>
        <Kicker>{kicker}</Kicker>
      </Enter>
      <Enter
        at={start + 8}
        style={{
          marginTop: 30,
          fontSize: 73,
          fontWeight: 810,
          lineHeight: 0.99,
          letterSpacing: -4.5,
          maxWidth: 910,
        }}
      >
        {title}
      </Enter>
      <Enter
        at={start + 16}
        style={{
          marginTop: 30,
          color: MUTED,
          fontSize: 31,
          fontWeight: 540,
          lineHeight: 1.3,
          letterSpacing: -0.8,
          maxWidth: 840,
        }}
      >
        {body}
      </Enter>
    </div>
  );
}

function CheckIcon({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28">
      <path
        d="m5 14.5 5.5 5.5L23 7.5"
        fill="none"
        stroke={GREEN}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function FeatureChip({
  children,
  at,
  accent = GREEN,
}: {
  children: ReactNode;
  at: number;
  accent?: string;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const value = spring({
    frame: frame - at,
    fps,
    config: { damping: 15, stiffness: 150, mass: 0.65 },
  });

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        padding: "17px 22px",
        borderRadius: 999,
        backgroundColor: `${accent}13`,
        border: `1px solid ${accent}4A`,
        fontSize: 26,
        fontWeight: 680,
        opacity: value,
        transform: `scale(${0.88 + value * 0.12})`,
      }}
    >
      <span
        style={{
          width: 10,
          height: 10,
          borderRadius: "50%",
          backgroundColor: accent,
          boxShadow: `0 0 16px ${accent}`,
        }}
      />
      {children}
    </div>
  );
}

function BrowserCard({ start }: { start: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const card = spring({
    frame: frame - start,
    fps,
    config: { damping: 18, stiffness: 105, mass: 0.9 },
  });
  const scan = interpolate(
    frame,
    [start + 18, start + 74],
    [0, 100],
    { ...clamp, easing: Easing.inOut(Easing.cubic) },
  );

  return (
    <div
      style={{
        position: "absolute",
        left: 82,
        right: 82,
        top: 650,
        height: 720,
        borderRadius: 38,
        overflow: "hidden",
        backgroundColor: PANEL,
        border: `1px solid ${BORDER}`,
        boxShadow: "0 30px 90px rgba(0,0,0,.45)",
        opacity: card,
        transform: `translateY(${(1 - card) * 80}px) scale(${0.96 + card * 0.04})`,
      }}
    >
      <div
        style={{
          height: 78,
          padding: "0 27px",
          display: "flex",
          alignItems: "center",
          gap: 12,
          borderBottom: `1px solid ${BORDER}`,
          backgroundColor: "#0E1011",
        }}
      >
        {["#FF685E", "#FFBF47", GREEN].map((color) => (
          <div
            key={color}
            style={{ width: 13, height: 13, borderRadius: "50%", backgroundColor: color }}
          />
        ))}
        <div
          style={{
            marginLeft: 18,
            flex: 1,
            borderRadius: 12,
            backgroundColor: "#1D2023",
            color: MUTED,
            padding: "12px 18px",
            fontSize: 20,
          }}
        >
          yourbusiness.com
        </div>
      </div>

      <div style={{ padding: "42px 38px" }}>
        <div
          style={{
            height: 170,
            borderRadius: 24,
            background:
              "linear-gradient(125deg, rgba(181,123,255,.35), rgba(92,240,141,.12)), #23262A",
            position: "relative",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: 30,
              top: 34,
              width: 220,
              height: 18,
              borderRadius: 20,
              backgroundColor: "rgba(255,255,255,.85)",
            }}
          />
          <div
            style={{
              position: "absolute",
              left: 30,
              top: 70,
              width: 350,
              height: 13,
              borderRadius: 20,
              backgroundColor: "rgba(255,255,255,.24)",
            }}
          />
          <div
            style={{
              position: "absolute",
              left: 30,
              top: 98,
              width: 290,
              height: 13,
              borderRadius: 20,
              backgroundColor: "rgba(255,255,255,.16)",
            }}
          />
        </div>

        <div style={{ marginTop: 38, display: "flex", flexWrap: "wrap", gap: 15 }}>
          <FeatureChip at={start + 28}>Tone of voice</FeatureChip>
          <FeatureChip at={start + 38} accent={PURPLE}>Brand colours</FeatureChip>
          <FeatureChip at={start + 48}>Products</FeatureChip>
          <FeatureChip at={start + 58} accent={PURPLE}>Audience</FeatureChip>
          <FeatureChip at={start + 68}>Offers</FeatureChip>
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: `${scan}%`,
          height: 3,
          backgroundColor: GREEN,
          boxShadow: "0 0 30px rgba(92,240,141,.85)",
          opacity: frame < start + 75 ? 1 : 0,
        }}
      />

      <div
        style={{
          position: "absolute",
          left: 38,
          right: 38,
          bottom: 35,
          height: 76,
          borderRadius: 18,
          backgroundColor: "rgba(92,240,141,.1)",
          border: "1px solid rgba(92,240,141,.25)",
          display: "flex",
          alignItems: "center",
          gap: 16,
          padding: "0 23px",
          fontSize: 25,
          fontWeight: 700,
          opacity: interpolate(frame, [start + 70, start + 82], [0, 1], clamp),
        }}
      >
        <CheckIcon />
        Brand Brain ready
      </div>
    </div>
  );
}

function PostCard({
  day,
  title,
  color,
  at,
  x,
  y,
  rotate,
}: {
  day: string;
  title: string;
  color: string;
  at: number;
  x: number;
  y: number;
  rotate: number;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const value = spring({
    frame: frame - at,
    fps,
    config: { damping: 15, stiffness: 120, mass: 0.75 },
  });

  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: 340,
        height: 430,
        borderRadius: 30,
        backgroundColor: PANEL,
        border: `1px solid ${BORDER}`,
        padding: 22,
        boxShadow: "0 24px 70px rgba(0,0,0,.4)",
        opacity: value,
        transform: `translateY(${(1 - value) * 95}px) rotate(${rotate * value}deg) scale(${0.88 + value * 0.12})`,
      }}
    >
      <div
        style={{
          height: 245,
          borderRadius: 21,
          padding: 25,
          background: `linear-gradient(145deg, ${color}, #17191B 80%)`,
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
        }}
      >
        <span style={{ fontSize: 19, color: "rgba(255,255,255,.7)", fontWeight: 750 }}>
          {day}
        </span>
        <strong
          style={{
            marginTop: 10,
            fontSize: 36,
            lineHeight: 0.98,
            letterSpacing: -1.8,
          }}
        >
          {title}
        </strong>
      </div>
      <div style={{ marginTop: 23, display: "flex", alignItems: "center", gap: 12 }}>
        <div
          style={{
            width: 34,
            height: 34,
            borderRadius: "50%",
            background: `linear-gradient(135deg, ${GREEN}, ${PURPLE})`,
          }}
        />
        <div>
          <div style={{ fontSize: 19, fontWeight: 720 }}>Caption included</div>
          <div style={{ fontSize: 16, color: MUTED, marginTop: 4 }}>Ready for review</div>
        </div>
      </div>
    </div>
  );
}

function ApprovalPanel({ start }: { start: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const panel = spring({
    frame: frame - start,
    fps,
    config: { damping: 17, stiffness: 105, mass: 0.9 },
  });
  const toggle = spring({
    frame: frame - start - 55,
    fps,
    config: { damping: 14, stiffness: 170, mass: 0.65 },
  });

  return (
    <div
      style={{
        position: "absolute",
        left: 82,
        right: 82,
        top: 670,
        borderRadius: 38,
        backgroundColor: PANEL,
        border: `1px solid ${BORDER}`,
        padding: 36,
        boxShadow: "0 30px 90px rgba(0,0,0,.45)",
        opacity: panel,
        transform: `translateY(${(1 - panel) * 70}px)`,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingBottom: 28,
          borderBottom: `1px solid ${BORDER}`,
        }}
      >
        <Logo compact />
        <div
          style={{
            color: GREEN,
            backgroundColor: "rgba(92,240,141,.1)",
            borderRadius: 999,
            padding: "11px 17px",
            fontSize: 18,
            fontWeight: 800,
          }}
        >
          READY FOR REVIEW
        </div>
      </div>

      <div
        style={{
          marginTop: 30,
          borderRadius: 24,
          backgroundColor: PANEL_2,
          padding: 29,
        }}
      >
        <div style={{ display: "flex", gap: 24 }}>
          <div
            style={{
              width: 180,
              height: 180,
              flex: "0 0 auto",
              borderRadius: 20,
              background: `linear-gradient(145deg, ${PURPLE}, #2C2538 75%)`,
              padding: 22,
              display: "flex",
              alignItems: "flex-end",
              fontSize: 25,
              fontWeight: 800,
              lineHeight: 1,
            }}
          >
            New this week
          </div>
          <div style={{ paddingTop: 7 }}>
            <div style={{ color: MUTED, fontSize: 18 }}>TUESDAY · INSTAGRAM</div>
            <div style={{ marginTop: 13, fontSize: 27, fontWeight: 750 }}>
              Product spotlight
            </div>
            <div style={{ marginTop: 15, fontSize: 21, color: MUTED, lineHeight: 1.35 }}>
              A caption that sounds like your business, not a template.
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 15, marginTop: 27 }}>
          {[
            ["Edit", "#282B2F", WHITE],
            ["Reschedule", "#282B2F", WHITE],
            ["Approve", GREEN, "#071009"],
          ].map(([label, background, color], index) => (
            <div
              key={label}
              style={{
                flex: index === 2 ? 1.15 : 1,
                borderRadius: 15,
                backgroundColor: background,
                color,
                padding: "17px 12px",
                textAlign: "center",
                fontSize: 21,
                fontWeight: 780,
                opacity: interpolate(
                  frame,
                  [start + 22 + index * 7, start + 31 + index * 7],
                  [0, 1],
                  clamp,
                ),
              }}
            >
              {index === 2 ? "✓ " : ""}
              {label}
            </div>
          ))}
        </div>
      </div>

      <div
        style={{
          marginTop: 25,
          borderRadius: 23,
          padding: "25px 27px",
          backgroundColor: PANEL_2,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div>
          <div style={{ fontSize: 25, fontWeight: 760 }}>Autopilot</div>
          <div style={{ color: MUTED, fontSize: 19, marginTop: 7 }}>
            Turn it on when you’re ready
          </div>
        </div>
        <div
          style={{
            width: 82,
            height: 44,
            borderRadius: 999,
            padding: 5,
            backgroundColor: toggle > 0.5 ? GREEN : "#34383C",
          }}
        >
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: "50%",
              backgroundColor: toggle > 0.5 ? "#071009" : WHITE,
              transform: `translateX(${toggle * 38}px)`,
            }}
          />
        </div>
      </div>
    </div>
  );
}

function Calendar({ start }: { start: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const panel = spring({
    frame: frame - start,
    fps,
    config: { damping: 18, stiffness: 110, mass: 0.85 },
  });
  const days = ["MON", "TUE", "WED", "THU", "FRI"];
  const colours = [PURPLE, GREEN, "#FFB65C", "#75A9FF", "#F777A6"];

  return (
    <div
      style={{
        position: "absolute",
        left: 82,
        right: 82,
        top: 680,
        borderRadius: 38,
        backgroundColor: PANEL,
        border: `1px solid ${BORDER}`,
        padding: 35,
        opacity: panel,
        transform: `translateY(${(1 - panel) * 70}px)`,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <div style={{ color: MUTED, fontSize: 19, fontWeight: 700 }}>CONTENT CALENDAR</div>
          <div style={{ fontSize: 32, fontWeight: 800, marginTop: 8 }}>Your week</div>
        </div>
        <div
          style={{
            borderRadius: 999,
            backgroundColor: "rgba(92,240,141,.1)",
            color: GREEN,
            padding: "12px 18px",
            fontSize: 19,
            fontWeight: 800,
          }}
        >
          7 POSTS READY
        </div>
      </div>

      <div style={{ marginTop: 34, display: "flex", gap: 12 }}>
        {days.map((day, index) => {
          const item = spring({
            frame: frame - start - 14 - index * 8,
            fps,
            config: { damping: 16, stiffness: 145, mass: 0.7 },
          });
          return (
            <div
              key={day}
              style={{
                flex: 1,
                height: 340,
                borderRadius: 19,
                backgroundColor: PANEL_2,
                border: `1px solid ${BORDER}`,
                padding: 12,
                opacity: item,
                transform: `translateY(${(1 - item) * 45}px)`,
              }}
            >
              <div
                style={{
                  color: MUTED,
                  fontSize: 16,
                  fontWeight: 760,
                  textAlign: "center",
                  padding: "10px 0 14px",
                }}
              >
                {day}
              </div>
              <div
                style={{
                  height: 195,
                  borderRadius: 13,
                  background: `linear-gradient(155deg, ${colours[index]}99, #25282B)`,
                }}
              />
              <div
                style={{
                  marginTop: 18,
                  color: index < 2 ? GREEN : WHITE,
                  fontSize: 15,
                  fontWeight: 760,
                  textAlign: "center",
                }}
              >
                {index === 0 ? "✓ LIVE" : index === 1 ? "✓ APPROVED" : "SCHEDULED"}
              </div>
            </div>
          );
        })}
      </div>

      <div
        style={{
          marginTop: 26,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 13,
          color: GREEN,
          fontSize: 23,
          fontWeight: 760,
          opacity: interpolate(frame, [start + 62, start + 74], [0, 1], clamp),
        }}
      >
        <CheckIcon size={25} />
        Scheduled and ready to publish
      </div>
    </div>
  );
}

function ProgressBar() {
  const frame = useCurrentFrame();
  const width = interpolate(frame, [0, 750], [0, 100], clamp);
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        bottom: 0,
        height: 7,
        width: `${width}%`,
        background: `linear-gradient(90deg, ${PURPLE}, ${GREEN})`,
      }}
    />
  );
}

export function ProductFeatures() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const hero = spring({
    frame: frame - 8,
    fps,
    config: { damping: 18, stiffness: 110, mass: 0.9 },
  });
  const finalScale = spring({
    frame: frame - 658,
    fps,
    config: { damping: 14, stiffness: 115, mass: 0.85 },
  });

  return (
    <AbsoluteFill style={{ ...baseFont, backgroundColor: BG, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          width: 850,
          height: 850,
          borderRadius: "50%",
          left: -520,
          top: 900,
          background:
            "radial-gradient(circle, rgba(181,123,255,.1), rgba(181,123,255,0) 68%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          width: 700,
          height: 700,
          borderRadius: "50%",
          right: -460,
          top: 100,
          background:
            "radial-gradient(circle, rgba(92,240,141,.08), rgba(92,240,141,0) 68%)",
        }}
      />

      <Scene start={0} end={125}>
        <AbsoluteFill
          style={{
            padding: "0 82px",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              opacity: hero,
              transform: `translateY(${(1 - hero) * 55}px)`,
            }}
          >
            <Logo />
            <h1
              style={{
                margin: "70px 0 0",
                fontSize: 88,
                lineHeight: 0.98,
                fontWeight: 820,
                letterSpacing: -5.8,
              }}
            >
              Your content team.
              <br />
              <span style={{ color: GREEN }}>In one tab.</span>
            </h1>
            <p
              style={{
                margin: "42px 0 0",
                color: MUTED,
                fontSize: 34,
                lineHeight: 1.28,
                maxWidth: 830,
              }}
            >
              Brand-aware ideas, creatives, captions and publishing, handled.
            </p>
          </div>
        </AbsoluteFill>
      </Scene>

      <Scene start={112} end={275}>
        <Header
          kicker="01 · Brand Brain"
          title={
            <>
              It learns what makes
              <br />
              your business <span style={{ color: PURPLE }}>yours.</span>
            </>
          }
          body="Your website, voice, colours, audience, products and offers are understood once, then used everywhere."
          start={118}
        />
        <BrowserCard start={142} />
      </Scene>

      <Scene start={262} end={420}>
        <Header
          kicker="02 · Complete content week"
          title={
            <>
              Seven posts.
              <br />
              <span style={{ color: GREEN }}>Ready at once.</span>
            </>
          }
          body="Ideas, branded creatives and captions built around your real business."
          start={268}
        />
        <PostCard
          day="MONDAY"
          title="Behind the scenes"
          color="#694E91"
          at={297}
          x={32}
          y={710}
          rotate={-7}
        />
        <PostCard
          day="TUESDAY"
          title="Product spotlight"
          color="#236143"
          at={307}
          x={370}
          y={660}
          rotate={0}
        />
        <PostCard
          day="THURSDAY"
          title="Quick tip"
          color="#745226"
          at={317}
          x={708}
          y={710}
          rotate={7}
        />
        <Enter
          at={342}
          style={{
            position: "absolute",
            top: 1200,
            left: 0,
            right: 0,
            textAlign: "center",
            color: MUTED,
            fontSize: 26,
            fontWeight: 650,
          }}
        >
          + 4 more posts ready for review
        </Enter>
      </Scene>

      <Scene start={407} end={565}>
        <Header
          kicker="03 · You stay in control"
          title={
            <>
              Approve every post.
              <br />
              Or use <span style={{ color: GREEN }}>autopilot.</span>
            </>
          }
          body="Edit, reschedule, approve or pause. Nothing goes live until you want it to."
          start={413}
        />
        <ApprovalPanel start={443} />
      </Scene>

      <Scene start={552} end={682}>
        <Header
          kicker="04 · Schedule and publish"
          title={
            <>
              Your feed keeps moving.
              <br />
              <span style={{ color: PURPLE }}>You don’t have to.</span>
            </>
          }
          body="A clear content calendar with posts ready for Instagram and TikTok."
          start={558}
        />
        <Calendar start={588} />
      </Scene>

      <Scene start={668} end={750}>
        <AbsoluteFill
          style={{
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            padding: "0 80px",
          }}
        >
          <div
            style={{
              opacity: finalScale,
              transform: `scale(${0.9 + finalScale * 0.1})`,
            }}
          >
            <Logo />
            <h2
              style={{
                margin: "62px 0 0",
                fontSize: 86,
                lineHeight: 0.98,
                fontWeight: 830,
                letterSpacing: -5.3,
              }}
            >
              One setup.
              <br />
              <span style={{ color: GREEN }}>A complete week.</span>
            </h2>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                marginTop: 55,
                borderRadius: 999,
                padding: "23px 39px",
                backgroundColor: GREEN,
                color: "#071009",
                fontSize: 28,
                fontWeight: 830,
              }}
            >
              Start creating free
            </div>
            <div
              style={{
                marginTop: 25,
                color: MUTED,
                fontSize: 21,
                fontWeight: 600,
              }}
            >
              10 free credits monthly · No card required
            </div>
          </div>
        </AbsoluteFill>
      </Scene>

      <ProgressBar />
    </AbsoluteFill>
  );
}
