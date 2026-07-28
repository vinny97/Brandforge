import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { BrandForgeLaunchProps } from "../types";
import { brand } from "../brand";
import { BrandBackground } from "../components/BrandBackground";
import { CampaignLane } from "../components/CampaignLane";
import { SafeArea } from "../components/SafeArea";

export function CampaignOverviewScene({ businessGoal, tiktok, instagram, x }: Pick<BrandForgeLaunchProps, "businessGoal" | "tiktok" | "instagram" | "x">) {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig(); const goal = spring({ frame, fps, config: { damping: 18 } });
  const lanes = [{ name: "TikTok", plan: tiktok }, { name: "Instagram", plan: instagram }, { name: "X", plan: x }];
  return <><BrandBackground /><SafeArea style={{ display: "flex", flexDirection: "column", justifyContent: "center" }}><div style={{ fontFamily: brand.font, fontSize: 23, color: brand.orange, fontWeight: 850, textTransform: "uppercase", letterSpacing: 3 }}>Built around one goal</div><div style={{ marginTop: 20, padding: "23px 25px", borderRadius: 21, background: brand.ink, color: brand.cream, fontFamily: brand.font, fontSize: 31, lineHeight: 1.08, fontWeight: 730, letterSpacing: -.8, transform: `scale(${interpolate(goal, [0, 1], [.9, 1])})`, opacity: goal }}>{businessGoal}</div><div style={{ height: 32, width: 2, background: brand.orange, margin: "0 auto" }} /><div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 13 }}>{lanes.map(({ name, plan }, index) => { const enter = spring({ frame: frame - 12 - index * 9, fps, config: { damping: 18 } }); return <div key={name} style={{ opacity: enter, transform: `translateX(${(1 - enter) * 60}px)` }}><CampaignLane name={name} strategy={plan.strategy} footer={plan.footer} compact /></div>; })}</div><div style={{ marginTop: 34, color: brand.ink, fontFamily: brand.font, fontSize: 49, lineHeight: 1.02, letterSpacing: -2.8, fontWeight: 770 }}>One goal.<br /><span style={{ color: brand.orange }}>A different strategy for every channel.</span></div></SafeArea></>;
}
