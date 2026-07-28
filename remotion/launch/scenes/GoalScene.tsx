import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { BrandForgeLaunchProps } from "../types";
import { brand } from "../brand";
import { BrandBackground } from "../components/BrandBackground";
import { BrowserCard } from "../components/BrowserCard";
import { SafeArea } from "../components/SafeArea";
import { Typewriter } from "../components/Typewriter";

export function GoalScene({ businessGoal }: Pick<BrandForgeLaunchProps, "businessGoal">) {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig(); const enter = spring({ frame, fps, config: { damping: 18 } });
  const progress = interpolate(frame, [58, 88], [0, 100], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return <><BrandBackground warm /><SafeArea style={{ display: "flex", flexDirection: "column", justifyContent: "center" }}><div style={{ color: brand.orange, fontFamily: brand.font, fontSize: 24, fontWeight: 850, letterSpacing: 3, textTransform: "uppercase", marginBottom: 29 }}>Your next goal</div><h2 style={{ margin: 0, color: brand.ink, fontFamily: brand.font, fontSize: 72, lineHeight: .96, letterSpacing: -4, fontWeight: 760 }}>Tell us where you’re going.</h2><BrowserCard style={{ marginTop: 54, transform: `translateY(${(1 - enter) * 55}px)`, opacity: enter }}><div style={{ padding: "36px 34px 39px" }}><div style={{ color: brand.muted, fontFamily: brand.font, fontSize: 19, fontWeight: 800, letterSpacing: 1.7, textTransform: "uppercase" }}>Campaign goal</div><div style={{ marginTop: 27, color: brand.ink, minHeight: 135, fontFamily: brand.font, fontSize: 44, lineHeight: 1.1, letterSpacing: -1.8, fontWeight: 700 }}><Typewriter text={businessGoal} start={14} charsPerFrame={.82} /></div><div style={{ height: 12, marginTop: 30, background: "#EEEAE1", overflow: "hidden", borderRadius: 99 }}><div style={{ height: "100%", width: `${progress}%`, borderRadius: 99, background: brand.orange }} /></div><div style={{ marginTop: 20, color: brand.muted, fontFamily: brand.font, fontSize: 23, fontWeight: 700 }}>Building your campaign…</div></div></BrowserCard></SafeArea></>;
}
