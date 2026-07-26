import type { CSSProperties, ReactNode } from "react";
import {
  AbsoluteFill,
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

const INK = "#1f1e27";
const MUTED = "#746f7d";
const PURPLE = "#9b59d0";
const PURPLE_DARK = "#684086";
const LILAC = "#ead7f8";
const ORANGE = "#ff6542";
const GREEN = "#39c878";
const PAPER = "#fbfafc";
const LINE = "#e8e3eb";

const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};

const font: CSSProperties = {
  fontFamily: "Inter, Arial, Helvetica, sans-serif",
  color: INK,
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

function Rise({
  at,
  children,
  style,
  distance = 34,
}: {
  at: number;
  children: ReactNode;
  style?: CSSProperties;
  distance?: number;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const progress = spring({
    frame: frame - at,
    fps,
    config: { damping: 18, stiffness: 120, mass: 0.75 },
  });
  return (
    <div
      style={{
        opacity: progress,
        transform: `translateY(${(1 - progress) * distance}px)`,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function BrandMark({ light = false }: { light?: boolean }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 13 }}>
      <div
        style={{
          width: 43,
          height: 43,
          borderRadius: 12,
          display: "grid",
          placeItems: "center",
          color: "white",
          fontWeight: 900,
          fontSize: 23,
          background: `linear-gradient(135deg, #bc72ef, ${PURPLE_DARK})`,
          boxShadow: "0 8px 22px rgba(116,64,145,.22)",
        }}
      >
        B
      </div>
      <span
        style={{
          fontWeight: 850,
          fontSize: 25,
          letterSpacing: -1,
          color: light ? "white" : INK,
        }}
      >
        BrandForge
      </span>
    </div>
  );
}

const nav = [
  ["⌂", "Home"],
  ["▦", "Calendar"],
  ["□", "Posts"],
  ["✦", "Create"],
  ["◎", "Ideas"],
  ["◒", "Campaigns"],
];

function Sidebar({ active }: { active: string }) {
  return (
    <div
      style={{
        width: 248,
        padding: "28px 24px",
        borderRight: `1px solid ${LINE}`,
        background: "#fcfbfd",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <BrandMark />
      <div
        style={{
          marginTop: 32,
          padding: 15,
          borderRadius: 16,
          border: `1px solid ${LINE}`,
          background: "white",
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 800 }}>Influocial</div>
        <div
          style={{
            marginTop: 3,
            fontSize: 9,
            color: MUTED,
            fontWeight: 800,
            letterSpacing: 1.4,
          }}
        >
          BRAND WORKSPACE
        </div>
      </div>
      <div
        style={{
          marginTop: 28,
          color: "#a19aa8",
          fontSize: 10,
          letterSpacing: 1.7,
          fontWeight: 850,
        }}
      >
        WORKSPACE
      </div>
      <div style={{ display: "grid", gap: 7, marginTop: 12 }}>
        {nav.map(([icon, label]) => (
          <div
            key={label}
            style={{
              height: 43,
              borderRadius: 12,
              padding: "0 14px",
              display: "flex",
              alignItems: "center",
              gap: 13,
              background: active === label ? "#24232d" : "transparent",
              color: active === label ? "white" : MUTED,
              fontSize: 14,
              fontWeight: 720,
            }}
          >
            <span style={{ width: 17, textAlign: "center" }}>{icon}</span>
            {label}
          </div>
        ))}
      </div>
      <div
        style={{
          marginTop: "auto",
          padding: "14px 16px",
          borderRadius: 16,
          background: "#f6edfc",
          color: PURPLE_DARK,
          fontWeight: 800,
          display: "flex",
          justifyContent: "space-between",
          fontSize: 13,
        }}
      >
        <span>◉ Credits</span>
        <span>10</span>
      </div>
    </div>
  );
}

function AppFrame({
  active,
  children,
  at,
}: {
  active: string;
  children: ReactNode;
  at: number;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const progress = spring({
    frame: frame - at,
    fps,
    config: { damping: 20, stiffness: 92, mass: 0.9 },
  });
  return (
    <div
      style={{
        position: "absolute",
        left: 110,
        right: 110,
        top: 112,
        height: 850,
        display: "flex",
        overflow: "hidden",
        borderRadius: 28,
        background: PAPER,
        border: "1px solid rgba(86,70,100,.12)",
        boxShadow: "0 35px 90px rgba(54,36,67,.2)",
        opacity: progress,
        transform: `translateY(${(1 - progress) * 45}px) scale(${0.975 + progress * 0.025})`,
      }}
    >
      <Sidebar active={active} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            height: 78,
            padding: "0 30px",
            display: "flex",
            alignItems: "center",
            gap: 22,
            borderBottom: `1px solid ${LINE}`,
            background: "rgba(255,255,255,.88)",
          }}
        >
          <div
            style={{
              flex: 1,
              maxWidth: 610,
              height: 43,
              borderRadius: 22,
              background: "#f4f1f6",
              color: "#948c9a",
              padding: "0 20px",
              display: "flex",
              alignItems: "center",
              fontSize: 13,
            }}
          >
            ◯ &nbsp;&nbsp; Search workspace
          </div>
          <div
            style={{ marginLeft: "auto", color: PURPLE_DARK, fontWeight: 800 }}
          >
            ◉ 10 credits
          </div>
          <div
            style={{
              padding: "12px 19px",
              borderRadius: 24,
              background: "#24232d",
              color: "white",
              fontWeight: 800,
              fontSize: 14,
            }}
          >
            ＋ Create
          </div>
        </div>
        <div style={{ height: 772, overflow: "hidden" }}>{children}</div>
      </div>
    </div>
  );
}

function Caption({
  eyebrow,
  title,
  at,
}: {
  eyebrow: string;
  title: string;
  at: number;
}) {
  return (
    <div
      style={{
        position: "absolute",
        left: 110,
        top: 35,
        display: "flex",
        alignItems: "baseline",
        gap: 20,
      }}
    >
      <Rise
        at={at}
        style={{
          color: ORANGE,
          fontWeight: 900,
          fontSize: 13,
          letterSpacing: 2.3,
        }}
      >
        {eyebrow}
      </Rise>
      <Rise
        at={at + 5}
        style={{
          color: INK,
          fontWeight: 820,
          fontSize: 30,
          letterSpacing: -1.4,
        }}
      >
        {title}
      </Rise>
    </div>
  );
}

function GradientPost({
  title,
  colour,
  at,
}: {
  title: string;
  colour: string;
  at: number;
}) {
  return (
    <Rise at={at} style={{ flex: 1 }}>
      <div
        style={{
          height: 234,
          borderRadius: 19,
          padding: 22,
          color: "white",
          background: `linear-gradient(145deg, ${colour}, #25212d)`,
          boxShadow: "0 14px 28px rgba(47,37,56,.13)",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div style={{ fontSize: 10, fontWeight: 900, letterSpacing: 1.3 }}>
          INFLUOCIAL
        </div>
        <div
          style={{
            marginTop: "auto",
            fontSize: 25,
            maxWidth: 230,
            lineHeight: 1.04,
            letterSpacing: -1.2,
            fontWeight: 850,
          }}
        >
          {title}
        </div>
        <div
          style={{
            marginTop: 13,
            width: 34,
            height: 4,
            borderRadius: 4,
            background: "#8df5ad",
          }}
        />
      </div>
    </Rise>
  );
}

function DashboardScene() {
  return (
    <>
      <Caption
        eyebrow="YOUR CONTENT HQ"
        title="Everything in one place."
        at={10}
      />
      <AppFrame active="Home" at={4}>
        <div style={{ padding: 28 }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1.55fr .8fr",
              gap: 20,
            }}
          >
            <div
              style={{
                height: 304,
                borderRadius: 24,
                padding: 29,
                color: "white",
                background:
                  "radial-gradient(circle at 84% 18%,#8953a4 0,transparent 35%),linear-gradient(145deg,#25232e,#343044)",
              }}
            >
              <Rise
                at={20}
                style={{
                  color: "#e6c6f8",
                  fontSize: 10,
                  fontWeight: 900,
                  letterSpacing: 1.5,
                }}
              >
                BRANDFORGE WORKSPACE
              </Rise>
              <Rise
                at={27}
                style={{
                  marginTop: 16,
                  maxWidth: 610,
                  fontSize: 39,
                  fontWeight: 820,
                  lineHeight: 1.04,
                  letterSpacing: -2.1,
                  color: "white",
                }}
              >
                Your content pulse.
                <br />
                Clear and ready.
              </Rise>
              <div style={{ display: "flex", gap: 10, marginTop: 31 }}>
                {[
                  ["3", "To approve"],
                  ["7", "Scheduled"],
                  ["18", "Published"],
                ].map(([value, label], index) => (
                  <Rise
                    key={label}
                    at={36 + index * 5}
                    style={{
                      width: 142,
                      padding: "12px 14px",
                      borderRadius: 14,
                      background: "rgba(255,255,255,.09)",
                    }}
                  >
                    <div
                      style={{ color: "white", fontSize: 22, fontWeight: 850 }}
                    >
                      {value}
                    </div>
                    <div
                      style={{ color: "rgba(255,255,255,.55)", fontSize: 10 }}
                    >
                      {label}
                    </div>
                  </Rise>
                ))}
              </div>
            </div>
            <Rise
              at={28}
              style={{
                height: 304,
                borderRadius: 24,
                padding: 24,
                background: "white",
                border: `1px solid ${LINE}`,
              }}
            >
              <div
                style={{
                  color: PURPLE_DARK,
                  fontSize: 10,
                  fontWeight: 900,
                  letterSpacing: 1.4,
                }}
              >
                PUBLISHING READINESS
              </div>
              {[
                ["Instagram", "Connected", GREEN],
                ["Autopilot", "3× weekly", PURPLE],
                ["Approval", "Required", ORANGE],
              ].map(([label, value, colour]) => (
                <div
                  key={label}
                  style={{
                    marginTop: 14,
                    padding: "15px 16px",
                    borderRadius: 14,
                    background: "#f7f4f8",
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: 12,
                    fontWeight: 750,
                  }}
                >
                  <span>{label}</span>
                  <span style={{ color: colour }}>{value}</span>
                </div>
              ))}
            </Rise>
          </div>
          <div style={{ display: "flex", gap: 17, marginTop: 19 }}>
            <GradientPost
              title="Meet the smarter way to grow."
              colour="#b15bda"
              at={52}
            />
            <GradientPost
              title="Built for product-led campaigns."
              colour="#ff7653"
              at={58}
            />
            <GradientPost
              title="Your brand. Always consistent."
              colour="#497ac7"
              at={64}
            />
          </div>
        </div>
      </AppFrame>
    </>
  );
}

function CreateScene() {
  const frame = useCurrentFrame();
  const typed = "Launch our new analytics feature to SaaS founders.".slice(
    0,
    Math.max(0, Math.floor((frame - 165) * 1.4)),
  );
  const progress = interpolate(frame, [220, 300], [0, 100], {
    ...clamp,
    easing: Easing.inOut(Easing.cubic),
  });
  return (
    <>
      <Caption eyebrow="ONE CLEAR IDEA" title="A complete campaign." at={150} />
      <AppFrame active="Create" at={146}>
        <div style={{ padding: "28px 34px", display: "flex", gap: 28 }}>
          <div style={{ width: "43%" }}>
            <div
              style={{
                fontSize: 31,
                fontWeight: 830,
                letterSpacing: -1.5,
              }}
            >
              What should we create?
            </div>
            <div
              style={{
                marginTop: 19,
                minHeight: 138,
                padding: 20,
                border: `2px solid ${PURPLE}`,
                borderRadius: 18,
                background: "white",
                color: typed ? INK : MUTED,
                fontSize: 18,
                lineHeight: 1.45,
                boxShadow: "0 0 0 5px rgba(155,89,208,.08)",
              }}
            >
              {typed}
              <span
                style={{
                  display: "inline-block",
                  width: 2,
                  height: 20,
                  marginLeft: 3,
                  background: PURPLE,
                  opacity: frame % 18 < 10 ? 1 : 0,
                }}
              />
            </div>
            <div style={{ display: "flex", gap: 9, marginTop: 14 }}>
              {["Awareness", "Product launch", "Instagram"].map((item) => (
                <div
                  key={item}
                  style={{
                    borderRadius: 999,
                    padding: "9px 12px",
                    border: `1px solid ${LINE}`,
                    background: "white",
                    color: MUTED,
                    fontSize: 10,
                    fontWeight: 750,
                  }}
                >
                  {item}
                </div>
              ))}
            </div>
            <div
              style={{
                marginTop: 24,
                height: 48,
                borderRadius: 24,
                display: "grid",
                placeItems: "center",
                background: frame > 215 ? "#34253e" : PURPLE,
                color: "white",
                fontWeight: 850,
                fontSize: 14,
              }}
            >
              {frame > 215 ? "✦ Creating campaign…" : "✦ Create campaign"}
            </div>
            {frame > 216 && (
              <div style={{ marginTop: 20 }}>
                <div
                  style={{
                    height: 7,
                    borderRadius: 7,
                    overflow: "hidden",
                    background: "#e8e1eb",
                  }}
                >
                  <div
                    style={{
                      width: `${progress}%`,
                      height: "100%",
                      background: `linear-gradient(90deg,${PURPLE},${GREEN})`,
                    }}
                  />
                </div>
                <div
                  style={{
                    marginTop: 10,
                    display: "flex",
                    justifyContent: "space-between",
                    color: MUTED,
                    fontSize: 10,
                    fontWeight: 750,
                  }}
                >
                  <span>Brand Brain</span>
                  <span>Visual</span>
                  <span>Copy</span>
                  <span>Ready</span>
                </div>
              </div>
            )}
          </div>
          <div
            style={{
              flex: 1,
              minWidth: 0,
              borderRadius: 24,
              padding: 23,
              background: "#f5f0f8",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div style={{ fontWeight: 820, fontSize: 18 }}>
                Campaign output
              </div>
              <div
                style={{
                  padding: "7px 11px",
                  borderRadius: 999,
                  background: "#e6f8ed",
                  color: "#247f4d",
                  fontSize: 9,
                  fontWeight: 900,
                }}
              >
                {frame > 292 ? "READY TO REVIEW" : "GENERATING"}
              </div>
            </div>
            <div style={{ display: "flex", gap: 14, marginTop: 17 }}>
              <GradientPost
                title="Know what drives growth."
                colour="#7c50be"
                at={250}
              />
              <GradientPost
                title="Turn insight into action."
                colour="#ed6849"
                at={262}
              />
            </div>
            <Rise
              at={278}
              style={{
                marginTop: 14,
                padding: 17,
                borderRadius: 15,
                background: "white",
                border: `1px solid ${LINE}`,
              }}
            >
              <div style={{ fontSize: 11, fontWeight: 850 }}>Caption ready</div>
              <div
                style={{
                  marginTop: 8,
                  color: MUTED,
                  fontSize: 11,
                  lineHeight: 1.5,
                }}
              >
                Stop guessing which campaigns work. BrandForge Analytics turns
                every result into your next best move.
              </div>
            </Rise>
          </div>
        </div>
      </AppFrame>
    </>
  );
}

function AutopilotScene() {
  const frame = useCurrentFrame();
  const toggle = spring({
    frame: frame - 395,
    fps: 30,
    config: { damping: 14, stiffness: 160 },
  });
  const days = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
  return (
    <>
      <Caption
        eyebrow="AUTOPILOT"
        title="A week of content, handled."
        at={355}
      />
      <AppFrame active="Calendar" at={351}>
        <div style={{ padding: 28 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 18,
            }}
          >
            <div>
              <div style={{ fontSize: 24, fontWeight: 840, letterSpacing: -1 }}>
                July 2026
              </div>
              <div style={{ marginTop: 4, color: MUTED, fontSize: 12 }}>
                Review, approve and publish from one calendar.
              </div>
            </div>
            <Rise
              at={385}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 13,
                padding: "12px 16px",
                borderRadius: 18,
                background: "#f5edf9",
              }}
            >
              <div>
                <div style={{ fontSize: 11, fontWeight: 850 }}>Autopilot</div>
                <div style={{ color: MUTED, fontSize: 9 }}>
                  3 posts each week
                </div>
              </div>
              <div
                style={{
                  width: 48,
                  height: 27,
                  borderRadius: 20,
                  padding: 3,
                  background: toggle > 0.5 ? GREEN : "#c9c4cb",
                }}
              >
                <div
                  style={{
                    width: 21,
                    height: 21,
                    borderRadius: "50%",
                    background: "white",
                    boxShadow: "0 2px 7px rgba(0,0,0,.2)",
                    transform: `translateX(${toggle * 21}px)`,
                  }}
                />
              </div>
            </Rise>
          </div>
          <div
            style={{
              overflow: "hidden",
              borderRadius: 20,
              border: `1px solid ${LINE}`,
              background: "white",
            }}
          >
            <div
              style={{
                height: 45,
                display: "grid",
                gridTemplateColumns: "repeat(7,1fr)",
                borderBottom: `1px solid ${LINE}`,
              }}
            >
              {days.map((day) => (
                <div
                  key={day}
                  style={{
                    display: "grid",
                    placeItems: "center",
                    color: MUTED,
                    fontSize: 9,
                    fontWeight: 900,
                    letterSpacing: 1.1,
                  }}
                >
                  {day}
                </div>
              ))}
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(7,1fr)",
                gridTemplateRows: "repeat(3,177px)",
              }}
            >
              {Array.from({ length: 21 }, (_, index) => {
                const hasPost = [2, 4, 7, 9, 11, 14, 16, 18].includes(index);
                const postIndex = [2, 4, 7, 9, 11, 14, 16, 18].indexOf(index);
                return (
                  <div
                    key={index}
                    style={{
                      position: "relative",
                      padding: 12,
                      borderRight: `1px solid ${LINE}`,
                      borderBottom: `1px solid ${LINE}`,
                      fontSize: 10,
                      color: MUTED,
                    }}
                  >
                    {index + 6}
                    {hasPost && (
                      <Rise
                        at={405 + postIndex * 5}
                        style={{
                          marginTop: 9,
                          padding: 9,
                          borderRadius: 11,
                          background: postIndex < 3 ? "#f3e8fa" : "#e9f7ee",
                          border: `1px solid ${postIndex < 3 ? "#dfc5ef" : "#ccead7"}`,
                        }}
                      >
                        <div
                          style={{
                            color: postIndex < 3 ? PURPLE_DARK : "#237647",
                            fontSize: 8,
                            fontWeight: 900,
                          }}
                        >
                          {postIndex < 3 ? "NEEDS APPROVAL" : "SCHEDULED"}
                        </div>
                        <div
                          style={{
                            marginTop: 5,
                            color: INK,
                            fontSize: 9,
                            fontWeight: 750,
                            lineHeight: 1.25,
                          }}
                        >
                          {postIndex % 2 ? "Product story" : "Growth insight"}
                        </div>
                      </Rise>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </AppFrame>
    </>
  );
}

function EverywhereScene() {
  const platforms = [
    ["𝕏", "X Post", "#171717"],
    ["◎", "Instagram", "#c24ec9"],
    ["♪", "TikTok", "#1f2937"],
    ["in", "LinkedIn", "#2878b5"],
  ];
  return (
    <>
      <Caption
        eyebrow="ONE BRAND BRAIN"
        title="Every channel, consistent."
        at={525}
      />
      <AppFrame active="Posts" at={521}>
        <div
          style={{
            padding: 34,
            height: "100%",
            background:
              "radial-gradient(circle at 82% 8%,rgba(199,146,235,.24),transparent 33%),#f9f7fa",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1.5fr",
              gap: 28,
              height: "100%",
            }}
          >
            <div
              style={{
                borderRadius: 24,
                padding: 30,
                color: "white",
                background: "linear-gradient(155deg,#272330,#66407d)",
                display: "flex",
                flexDirection: "column",
              }}
            >
              <Rise
                at={548}
                style={{
                  color: "#e3bdf7",
                  fontSize: 11,
                  fontWeight: 900,
                  letterSpacing: 1.5,
                }}
              >
                BRAND BRAIN
              </Rise>
              <Rise
                at={555}
                style={{
                  marginTop: 18,
                  color: "white",
                  fontSize: 36,
                  lineHeight: 1.03,
                  letterSpacing: -1.8,
                  fontWeight: 840,
                }}
              >
                Your voice.
                <br />
                Your visuals.
                <br />
                Every time.
              </Rise>
              <div style={{ marginTop: "auto", display: "grid", gap: 10 }}>
                {[
                  "Tone learned",
                  "Visual identity applied",
                  "Offers understood",
                ].map((item, index) => (
                  <Rise
                    key={item}
                    at={570 + index * 6}
                    style={{
                      padding: "12px 14px",
                      borderRadius: 12,
                      background: "rgba(255,255,255,.09)",
                      color: "white",
                      fontSize: 11,
                      fontWeight: 750,
                    }}
                  >
                    <span style={{ color: "#8ff0ac", marginRight: 9 }}>✓</span>
                    {item}
                  </Rise>
                ))}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 25, fontWeight: 840, letterSpacing: -1 }}>
                Ready-to-publish formats
              </div>
              <div style={{ marginTop: 6, color: MUTED, fontSize: 12 }}>
                One approved idea becomes a complete content system.
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2,1fr)",
                  gap: 15,
                  marginTop: 22,
                }}
              >
                {platforms.map(([icon, label, colour], index) => (
                  <Rise
                    key={label}
                    at={552 + index * 7}
                    style={{
                      height: 180,
                      borderRadius: 19,
                      padding: 20,
                      background: "white",
                      border: `1px solid ${LINE}`,
                      boxShadow: "0 10px 24px rgba(55,38,65,.06)",
                    }}
                  >
                    <div
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 11,
                        display: "grid",
                        placeItems: "center",
                        color: "white",
                        background: colour,
                        fontWeight: 900,
                      }}
                    >
                      {icon}
                    </div>
                    <div
                      style={{ marginTop: 16, fontSize: 16, fontWeight: 820 }}
                    >
                      {label}
                    </div>
                    <div
                      style={{
                        marginTop: 9,
                        height: 6,
                        width: "84%",
                        borderRadius: 6,
                        background: "#e9e5eb",
                      }}
                    />
                    <div
                      style={{
                        marginTop: 7,
                        height: 6,
                        width: "62%",
                        borderRadius: 6,
                        background: "#eeeaf0",
                      }}
                    />
                  </Rise>
                ))}
              </div>
            </div>
          </div>
        </div>
      </AppFrame>
    </>
  );
}

function FinalScene() {
  const frame = useCurrentFrame();
  const glow = interpolate(Math.sin(frame / 12), [-1, 1], [0.22, 0.42]);
  return (
    <AbsoluteFill
      style={{
        display: "grid",
        placeItems: "center",
        background:
          "radial-gradient(circle at 50% 45%,#7b4e91 0,#302638 36%,#18161d 72%)",
      }}
    >
      <Rise at={680} style={{ textAlign: "center" }}>
        <div style={{ display: "flex", justifyContent: "center" }}>
          <BrandMark light />
        </div>
        <div
          style={{
            marginTop: 42,
            color: "white",
            fontSize: 71,
            fontWeight: 850,
            letterSpacing: -4,
            lineHeight: 0.98,
          }}
        >
          One idea.
          <br />A week of content.
        </div>
        <div
          style={{
            marginTop: 27,
            color: "rgba(255,255,255,.62)",
            fontSize: 23,
          }}
        >
          Create. Approve. Let Autopilot handle the rest.
        </div>
        <div
          style={{
            display: "inline-flex",
            marginTop: 38,
            padding: "17px 28px",
            borderRadius: 999,
            background: "#b967e7",
            boxShadow: `0 0 55px rgba(185,103,231,${glow})`,
            color: "white",
            fontSize: 17,
            fontWeight: 850,
          }}
        >
          Start creating with BrandForge →
        </div>
      </Rise>
    </AbsoluteFill>
  );
}

export function ApplicationTour() {
  return (
    <AbsoluteFill
      style={{
        ...font,
        overflow: "hidden",
        background:
          "radial-gradient(circle at 85% 12%,#ead5f8 0,transparent 34%),linear-gradient(140deg,#f8f4fa,#eee8f2)",
      }}
    >
      <Scene start={0} end={165}>
        <DashboardScene />
      </Scene>
      <Scene start={145} end={365}>
        <CreateScene />
      </Scene>
      <Scene start={345} end={535}>
        <AutopilotScene />
      </Scene>
      <Scene start={515} end={685}>
        <EverywhereScene />
      </Scene>
      <Scene start={665} end={780}>
        <FinalScene />
      </Scene>
    </AbsoluteFill>
  );
}
