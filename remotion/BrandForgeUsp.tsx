import type { CSSProperties, ReactNode } from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { brand } from "./launch/brand";

/** Total length: 20s @ 30fps — fast USP pass for landing / ads. */
export const USP_DURATION = 600;
export const USP_FPS = 30;
export const USP_WIDTH = 1920;
export const USP_HEIGHT = 1080;

const { ink, cream, orange, orangeDark, orangeSoft, muted, line, surface, font } =
  brand;

const GREEN = "#35A76A";
const GREEN_SOFT = "#EAF7EE";
const PURPLE = "#8255A5";
const PURPLE_SOFT = "#F1E7F8";

const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};

const base: CSSProperties = {
  fontFamily: font,
  color: ink,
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
    [start, start + 10, end - 10, end],
    [0, 1, 1, 0],
    clamp,
  );
  return <AbsoluteFill style={{ opacity }}>{children}</AbsoluteFill>;
}

function Rise({
  at,
  children,
  style,
  distance = 28,
}: {
  at: number;
  children: ReactNode;
  style?: CSSProperties;
  distance?: number;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({
    frame: frame - at,
    fps,
    config: { damping: 18, stiffness: 130, mass: 0.75 },
  });
  return (
    <div
      style={{
        opacity: p,
        transform: `translateY(${(1 - p) * distance}px)`,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function Background({ warm = false }: { warm?: boolean }) {
  const frame = useCurrentFrame();
  const drift = interpolate(frame, [0, USP_DURATION], [0, 40], clamp);
  return (
    <AbsoluteFill style={{ backgroundColor: cream, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          width: 900,
          height: 900,
          borderRadius: "50%",
          background: warm ? "#FFD5C9" : "#F0E7D8",
          opacity: 0.7,
          top: -480 + drift * 0.25,
          right: -320 - drift * 0.15,
          filter: "blur(10px)",
        }}
      />
      <div
        style={{
          position: "absolute",
          width: 620,
          height: 620,
          borderRadius: "50%",
          background: "#FFE7DE",
          opacity: 0.75,
          bottom: -340,
          left: -280 + drift * 0.12,
          filter: "blur(12px)",
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          opacity: 0.22,
          backgroundImage:
            "linear-gradient(#dedbd140 1px, transparent 1px), linear-gradient(90deg, #dedbd140 1px, transparent 1px)",
          backgroundSize: "54px 54px",
        }}
      />
    </AbsoluteFill>
  );
}

function LogoMark({ size = 48 }: { size?: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <Img
        src={staticFile("brand/brandforge-app-icon-128.webp")}
        style={{
          width: size,
          height: size,
          borderRadius: size * 0.28,
          boxShadow: "0 8px 22px rgba(255,92,53,.28)",
        }}
      />
      <span
        style={{
          fontWeight: 800,
          fontSize: size * 0.58,
          letterSpacing: -1.4,
          color: ink,
        }}
      >
        BrandForge
      </span>
    </div>
  );
}

function Pill({
  children,
  color = orange,
  bg = orangeSoft,
}: {
  children: ReactNode;
  color?: string;
  bg?: string;
}) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        padding: "8px 14px",
        borderRadius: 999,
        background: bg,
        color,
        fontSize: 15,
        fontWeight: 800,
        letterSpacing: 0.3,
      }}
    >
      {children}
    </span>
  );
}

function ProgressBar() {
  const frame = useCurrentFrame();
  const width = interpolate(frame, [0, USP_DURATION], [0, 100], clamp);
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        bottom: 0,
        height: 5,
        width: `${width}%`,
        background: `linear-gradient(90deg, ${orange}, ${GREEN})`,
        zIndex: 20,
      }}
    />
  );
}

/* ─── Scene 1: Hero ─────────────────────────────────────────────── */

function HeroScene() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const hero = spring({
    frame: frame - 4,
    fps,
    config: { damping: 16, stiffness: 100, mass: 0.85 },
  });

  return (
    <AbsoluteFill style={{ ...base, justifyContent: "center", padding: "0 120px" }}>
      <div
        style={{
          opacity: hero,
          transform: `translateY(${(1 - hero) * 40}px)`,
        }}
      >
        <LogoMark size={56} />
        <h1
          style={{
            margin: "42px 0 0",
            fontSize: 72,
            fontWeight: 800,
            lineHeight: 1.02,
            letterSpacing: -3.2,
            maxWidth: 1100,
          }}
        >
          Social media that{" "}
          <span style={{ color: orange }}>keeps up</span>
          <br />
          with your business.
        </h1>
        <p
          style={{
            margin: "28px 0 0",
            fontSize: 28,
            color: muted,
            lineHeight: 1.35,
            maxWidth: 900,
            fontWeight: 500,
          }}
        >
          Learns what you sell · Platform-specific posts · Calendar you control
        </p>
        <div style={{ display: "flex", gap: 12, marginTop: 32 }}>
          <Rise at={28}>
            <Pill>Preview free from your website</Pill>
          </Rise>
          <Rise at={36}>
            <Pill color={GREEN} bg={GREEN_SOFT}>
              Then schedule &amp; publish
            </Pill>
          </Rise>
        </div>
      </div>
    </AbsoluteFill>
  );
}

/* ─── Scene 2: Learns what you sell ─────────────────────────────── */

function LearnScene() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const start = 78;
  const card = spring({
    frame: frame - start - 8,
    fps,
    config: { damping: 18, stiffness: 100, mass: 0.9 },
  });
  const scan = interpolate(frame, [start + 22, start + 85], [0, 100], {
    ...clamp,
    easing: Easing.inOut(Easing.cubic),
  });

  const chips = [
    { label: "Products & services", color: orange, bg: orangeSoft },
    { label: "Tone of voice", color: PURPLE, bg: PURPLE_SOFT },
    { label: "Brand colours", color: GREEN, bg: GREEN_SOFT },
    { label: "Audience", color: orangeDark, bg: orangeSoft },
    { label: "Offers", color: PURPLE, bg: PURPLE_SOFT },
  ];

  return (
    <AbsoluteFill style={{ ...base, padding: "70px 100px" }}>
      <Rise at={start}>
        <Pill>01 · Brand Brain</Pill>
      </Rise>
      <Rise
        at={start + 6}
        style={{
          marginTop: 18,
          fontSize: 52,
          fontWeight: 800,
          letterSpacing: -2.4,
          lineHeight: 1.05,
        }}
      >
        BrandForge <span style={{ color: orange }}>learns what you sell.</span>
      </Rise>
      <Rise
        at={start + 12}
        style={{ marginTop: 14, fontSize: 22, color: muted, maxWidth: 720 }}
      >
        Enter your website. We scan products, services, tone and visual style.
      </Rise>

      <div
        style={{
          position: "absolute",
          left: 100,
          right: 100,
          top: 300,
          height: 620,
          borderRadius: 28,
          overflow: "hidden",
          background: surface,
          border: `1.5px solid ${line}`,
          boxShadow: "0 28px 70px rgba(24,24,22,.12)",
          opacity: card,
          transform: `translateY(${(1 - card) * 50}px) scale(${0.97 + card * 0.03})`,
          display: "flex",
        }}
      >
        {/* Browser chrome */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
          <div
            style={{
              height: 56,
              padding: "0 22px",
              display: "flex",
              alignItems: "center",
              gap: 10,
              borderBottom: `1px solid ${line}`,
              background: "#FAF9F6",
            }}
          >
            {["#FF685E", "#FFBF47", GREEN].map((c) => (
              <div
                key={c}
                style={{ width: 12, height: 12, borderRadius: "50%", background: c }}
              />
            ))}
            <div
              style={{
                marginLeft: 14,
                flex: 1,
                height: 34,
                borderRadius: 10,
                background: cream,
                border: `1px solid ${line}`,
                display: "flex",
                alignItems: "center",
                padding: "0 14px",
                fontSize: 15,
                color: muted,
                fontWeight: 600,
              }}
            >
              yourbusiness.com
            </div>
          </div>

          <div style={{ flex: 1, padding: 36, position: "relative" }}>
            <div
              style={{
                height: 160,
                borderRadius: 18,
                background: `linear-gradient(125deg, ${orangeSoft}, #F0E7D8 55%, ${PURPLE_SOFT})`,
                position: "relative",
                overflow: "hidden",
                border: `1px solid ${line}`,
              }}
            >
              <div style={{ position: "absolute", left: 28, top: 32, display: "flex", alignItems: "center", gap: 14 }}>
                <Img
                  src={staticFile("demo/canal-street-coffee-logo-demo.png")}
                  style={{ width: 52, height: 52, borderRadius: 12, objectFit: "cover" }}
                />
                <div>
                  <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: -0.8 }}>
                    Canal Street Coffee
                  </div>
                  <div style={{ fontSize: 13, color: muted, marginTop: 3 }}>
                    Specialty coffee · Local roastery
                  </div>
                </div>
              </div>
            </div>

            <div style={{ marginTop: 28, display: "flex", flexWrap: "wrap", gap: 12 }}>
              {chips.map((chip, i) => {
                const appear = spring({
                  frame: frame - start - 40 - i * 7,
                  fps,
                  config: { damping: 16, stiffness: 150, mass: 0.65 },
                });
                return (
                  <div
                    key={chip.label}
                    style={{
                      padding: "12px 18px",
                      borderRadius: 999,
                      background: chip.bg,
                      border: `1px solid ${chip.color}33`,
                      color: chip.color,
                      fontSize: 16,
                      fontWeight: 750,
                      opacity: appear,
                      transform: `scale(${0.88 + appear * 0.12})`,
                    }}
                  >
                    {chip.label}
                  </div>
                );
              })}
            </div>

            {/* Scan line */}
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: `${scan}%`,
                height: 3,
                background: orange,
                boxShadow: `0 0 24px ${orange}`,
                opacity: frame < start + 90 ? 0.9 : 0,
              }}
            />
          </div>
        </div>

        {/* Side panel — brand profile */}
        <div
          style={{
            width: 340,
            borderLeft: `1px solid ${line}`,
            background: "#FAF9F6",
            padding: 28,
            display: "flex",
            flexDirection: "column",
            gap: 16,
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 850, letterSpacing: 1.5, color: orange }}>
            BRAND PROFILE
          </div>
          {[
            ["Business", "Canal Street Coffee"],
            ["Category", "Food & drink"],
            ["Voice", "Warm · Local · Expert"],
            ["Hero product", "Single-origin beans"],
          ].map(([k, v], i) => {
            const show = interpolate(
              frame,
              [start + 55 + i * 8, start + 63 + i * 8],
              [0, 1],
              clamp,
            );
            return (
              <div
                key={k}
                style={{
                  padding: "14px 16px",
                  borderRadius: 14,
                  background: surface,
                  border: `1px solid ${line}`,
                  opacity: show,
                }}
              >
                <div style={{ fontSize: 11, color: muted, fontWeight: 700 }}>{k}</div>
                <div style={{ marginTop: 4, fontSize: 16, fontWeight: 750 }}>{v}</div>
              </div>
            );
          })}
          <div
            style={{
              marginTop: "auto",
              padding: "14px 16px",
              borderRadius: 14,
              background: GREEN_SOFT,
              color: GREEN,
              fontWeight: 800,
              fontSize: 15,
              display: "flex",
              alignItems: "center",
              gap: 10,
              opacity: interpolate(frame, [start + 95, start + 105], [0, 1], clamp),
            }}
          >
            ✓ Brand ready
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
}

/* ─── Scene 3: Platform-specific posts ──────────────────────────── */

function PostsScene() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const start = 195;

  const posts = [
    {
      platform: "Instagram",
      format: "Feed post",
      title: "Morning roast, ready.",
      caption: "Single-origin beans roasted this week. Grab a bag in-store.",
      image: "staging/calendar/pulseboard/day-1-teaser.webp",
      accent: orange,
    },
    {
      platform: "TikTok",
      format: "Short video",
      title: "How we roast",
      caption: "15 seconds behind the bar — the pull that sells the product.",
      image: "staging/calendar/pulseboard/day-2-problem.webp",
      accent: PURPLE,
    },
    {
      platform: "X",
      format: "Thread",
      title: "Why locals stay",
      caption: "Three reasons our regulars come back every week.",
      image: "staging/calendar/pulseboard/day-3-feature.webp",
      accent: GREEN,
    },
  ];

  return (
    <AbsoluteFill style={{ ...base, padding: "70px 100px" }}>
      <Rise at={start}>
        <Pill color={PURPLE} bg={PURPLE_SOFT}>
          02 · Platform posts
        </Pill>
      </Rise>
      <Rise
        at={start + 6}
        style={{
          marginTop: 18,
          fontSize: 52,
          fontWeight: 800,
          letterSpacing: -2.4,
          lineHeight: 1.05,
        }}
      >
        Prepares <span style={{ color: PURPLE }}>platform-specific</span> posts.
      </Rise>
      <Rise
        at={start + 12}
        style={{ marginTop: 14, fontSize: 22, color: muted, maxWidth: 780 }}
      >
        Instagram, TikTok, X and more — creative and captions built for each channel.
      </Rise>

      <div
        style={{
          position: "absolute",
          left: 100,
          right: 100,
          top: 310,
          display: "flex",
          gap: 28,
        }}
      >
        {posts.map((post, i) => {
          const enter = spring({
            frame: frame - start - 22 - i * 12,
            fps,
            config: { damping: 16, stiffness: 120, mass: 0.75 },
          });
          return (
            <div
              key={post.platform}
              style={{
                flex: 1,
                borderRadius: 24,
                background: surface,
                border: `1.5px solid ${line}`,
                overflow: "hidden",
                boxShadow: "0 22px 50px rgba(24,24,22,.1)",
                opacity: enter,
                transform: `translateY(${(1 - enter) * 55}px) scale(${0.94 + enter * 0.06})`,
              }}
            >
              <div style={{ height: 220, position: "relative", overflow: "hidden" }}>
                <Img
                  src={staticFile(post.image)}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
                <div
                  style={{
                    position: "absolute",
                    top: 14,
                    left: 14,
                    padding: "6px 12px",
                    borderRadius: 999,
                    background: "rgba(24,24,22,.78)",
                    color: cream,
                    fontSize: 13,
                    fontWeight: 800,
                  }}
                >
                  {post.platform}
                </div>
              </div>
              <div style={{ padding: "20px 22px 24px" }}>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 800,
                    color: post.accent,
                    letterSpacing: 0.8,
                    textTransform: "uppercase",
                  }}
                >
                  {post.format}
                </div>
                <div
                  style={{
                    marginTop: 8,
                    fontSize: 24,
                    fontWeight: 800,
                    letterSpacing: -1,
                    lineHeight: 1.1,
                  }}
                >
                  {post.title}
                </div>
                <div
                  style={{
                    marginTop: 10,
                    fontSize: 15,
                    color: muted,
                    lineHeight: 1.4,
                  }}
                >
                  {post.caption}
                </div>
                <div
                  style={{
                    marginTop: 16,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    fontSize: 13,
                    fontWeight: 750,
                    color: GREEN,
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      background: GREEN,
                    }}
                  />
                  Ready to review
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
}

/* ─── Scene 4: Calendar you control ─────────────────────────────── */

function CalendarScene() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const start = 320;

  const days = [
    { day: "Mon", date: "12", status: "Published", color: GREEN, image: "staging/calendar/pulseboard/day-1-teaser.webp" },
    { day: "Tue", date: "13", status: "Published", color: GREEN, image: "staging/calendar/pulseboard/day-2-problem.webp" },
    { day: "Wed", date: "14", status: "Scheduled", color: orange, image: "staging/calendar/pulseboard/day-3-feature.webp" },
    { day: "Thu", date: "15", status: "Approve", color: PURPLE, image: "staging/calendar/pulseboard/day-4-team.webp" },
    { day: "Fri", date: "16", status: "Scheduled", color: orange, image: "staging/calendar/pulseboard/day-5-launch.webp" },
  ];

  const panel = spring({
    frame: frame - start - 14,
    fps,
    config: { damping: 18, stiffness: 105, mass: 0.85 },
  });

  return (
    <AbsoluteFill style={{ ...base, padding: "70px 100px" }}>
      <Rise at={start}>
        <Pill color={GREEN} bg={GREEN_SOFT}>
          03 · Your calendar
        </Pill>
      </Rise>
      <Rise
        at={start + 6}
        style={{
          marginTop: 18,
          fontSize: 52,
          fontWeight: 800,
          letterSpacing: -2.4,
          lineHeight: 1.05,
        }}
      >
        Puts them in a calendar <span style={{ color: GREEN }}>you control.</span>
      </Rise>
      <Rise
        at={start + 12}
        style={{ marginTop: 14, fontSize: 22, color: muted, maxWidth: 800 }}
      >
        Approve, edit, reschedule or pause. Nothing goes live until you say so.
      </Rise>

      <div
        style={{
          position: "absolute",
          left: 100,
          right: 100,
          top: 300,
          height: 620,
          borderRadius: 28,
          background: surface,
          border: `1.5px solid ${line}`,
          boxShadow: "0 28px 70px rgba(24,24,22,.12)",
          padding: 32,
          opacity: panel,
          transform: `translateY(${(1 - panel) * 45}px)`,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 24,
          }}
        >
          <div>
            <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: -1 }}>
              This week
            </div>
            <div style={{ marginTop: 4, fontSize: 15, color: muted }}>
              Review, approve and publish from one place
            </div>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <Pill color={GREEN} bg={GREEN_SOFT}>
              5 posts ready
            </Pill>
            <div
              style={{
                padding: "10px 18px",
                borderRadius: 999,
                background: ink,
                color: cream,
                fontSize: 14,
                fontWeight: 800,
              }}
            >
              Autopilot · Off
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 14, height: 420 }}>
          {days.map((d, i) => {
            const enter = spring({
              frame: frame - start - 28 - i * 8,
              fps,
              config: { damping: 16, stiffness: 140, mass: 0.7 },
            });
            return (
              <div
                key={d.day}
                style={{
                  flex: 1,
                  borderRadius: 18,
                  background: cream,
                  border: `1px solid ${line}`,
                  overflow: "hidden",
                  display: "flex",
                  flexDirection: "column",
                  opacity: enter,
                  transform: `translateY(${(1 - enter) * 40}px)`,
                }}
              >
                <div
                  style={{
                    padding: "12px 14px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "baseline",
                  }}
                >
                  <span style={{ fontSize: 13, fontWeight: 800, color: muted }}>
                    {d.day}
                  </span>
                  <span style={{ fontSize: 20, fontWeight: 800 }}>{d.date}</span>
                </div>
                <div style={{ flex: 1, margin: "0 10px", borderRadius: 12, overflow: "hidden" }}>
                  <Img
                    src={staticFile(d.image)}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                </div>
                <div
                  style={{
                    padding: "12px 14px",
                    textAlign: "center",
                    fontSize: 13,
                    fontWeight: 800,
                    color: d.color,
                  }}
                >
                  {d.status}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
}

/* ─── Scene 5: Preview free + plan CTA ──────────────────────────── */

function CtaScene() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const start = 450;

  const scale = spring({
    frame: frame - start - 4,
    fps,
    config: { damping: 14, stiffness: 110, mass: 0.8 },
  });

  const steps = [
    { n: "1", title: "Enter website", body: "Preview free" },
    { n: "2", title: "Review posts", body: "Brand-aware creative" },
    { n: "3", title: "Choose a plan", body: "Schedule & publish" },
    { n: "4", title: "Keep generating", body: "Calendar stays full" },
  ];

  return (
    <AbsoluteFill
      style={{
        ...base,
        alignItems: "center",
        justifyContent: "center",
        padding: "0 100px",
        textAlign: "center",
      }}
    >
      <div
        style={{
          opacity: scale,
          transform: `scale(${0.92 + scale * 0.08})`,
        }}
      >
        <LogoMark size={52} />
        <h2
          style={{
            margin: "36px 0 0",
            fontSize: 56,
            fontWeight: 800,
            letterSpacing: -2.6,
            lineHeight: 1.05,
          }}
        >
          Preview free from your website.
          <br />
          <span style={{ color: orange }}>Then choose a plan.</span>
        </h2>
        <p
          style={{
            margin: "22px auto 0",
            fontSize: 24,
            color: muted,
            maxWidth: 820,
            lineHeight: 1.4,
          }}
        >
          Schedule, publish and keep generating — with approval controls that keep you in charge.
        </p>

        <div
          style={{
            marginTop: 48,
            display: "flex",
            gap: 18,
            justifyContent: "center",
          }}
        >
          {steps.map((s, i) => {
            const enter = spring({
              frame: frame - start - 30 - i * 8,
              fps,
              config: { damping: 16, stiffness: 140, mass: 0.7 },
            });
            return (
              <div
                key={s.n}
                style={{
                  width: 200,
                  padding: "22px 18px",
                  borderRadius: 20,
                  background: surface,
                  border: `1.5px solid ${line}`,
                  boxShadow: "0 14px 36px rgba(24,24,22,.08)",
                  opacity: enter,
                  transform: `translateY(${(1 - enter) * 30}px)`,
                }}
              >
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 12,
                    background: orangeSoft,
                    color: orange,
                    display: "grid",
                    placeItems: "center",
                    fontWeight: 900,
                    fontSize: 16,
                    margin: "0 auto",
                  }}
                >
                  {s.n}
                </div>
                <div
                  style={{
                    marginTop: 14,
                    fontSize: 17,
                    fontWeight: 800,
                    letterSpacing: -0.4,
                  }}
                >
                  {s.title}
                </div>
                <div style={{ marginTop: 6, fontSize: 14, color: muted }}>
                  {s.body}
                </div>
              </div>
            );
          })}
        </div>

        <Rise
          at={start + 70}
          style={{
            marginTop: 44,
            display: "inline-flex",
            alignItems: "center",
            gap: 12,
            padding: "18px 36px",
            borderRadius: 999,
            background: orange,
            color: cream,
            fontSize: 20,
            fontWeight: 800,
            boxShadow: "0 14px 36px rgba(255,92,53,.35)",
          }}
        >
          Generate my first posts →
        </Rise>
        <Rise
          at={start + 80}
          style={{
            marginTop: 16,
            fontSize: 16,
            color: muted,
            fontWeight: 600,
          }}
        >
          brand-forge.co.uk
        </Rise>
      </div>
    </AbsoluteFill>
  );
}

/* ─── Root composition ──────────────────────────────────────────── */

export function BrandForgeUsp() {
  return (
    <AbsoluteFill style={{ ...base, backgroundColor: cream, overflow: "hidden" }}>
      <Background warm />

      <Scene start={0} end={90}>
        <HeroScene />
      </Scene>

      <Scene start={78} end={210}>
        <LearnScene />
      </Scene>

      <Scene start={195} end={335}>
        <PostsScene />
      </Scene>

      <Scene start={320} end={465}>
        <CalendarScene />
      </Scene>

      <Scene start={450} end={USP_DURATION}>
        <CtaScene />
      </Scene>

      <ProgressBar />
    </AbsoluteFill>
  );
}
