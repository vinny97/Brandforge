import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { ChannelPlan } from "../types";
import { brand } from "../brand";
import { BrandBackground } from "../components/BrandBackground";
import { BrowserCard } from "../components/BrowserCard";
import { CampaignLane } from "../components/CampaignLane";
import { ChannelBadge } from "../components/ChannelBadge";
import { SafeArea } from "../components/SafeArea";
import { SocialPostCard } from "../components/SocialPostCard";

function Heading({ name, strategy }: { name: string; strategy: string }) {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig(); const intro = spring({ frame, fps, config: { damping: 18 } });
  return <div style={{ opacity: intro, transform: `translateY(${(1 - intro) * 35}px)` }}><ChannelBadge name={name} /><h2 style={{ margin: "26px 0 0", color: brand.ink, fontFamily: brand.font, fontSize: 75, lineHeight: .93, letterSpacing: -4.5, fontWeight: 760 }}>{strategy}</h2></div>;
}

export function TikTokScene({ plan }: { plan: ChannelPlan }) {
  return <><BrandBackground warm /><SafeArea style={{ display: "flex", flexDirection: "column" }}><Heading name="TikTok" strategy={plan.strategy} /><div style={{ marginTop: 47, display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 17 }}>{plan.examples.map((example, index) => <SocialPostCard key={example} label={example} index={index} color={index === 1 ? "#F8E4DA" : "#FFF0EB"} />)}</div><div style={{ marginTop: "auto" }}><CampaignLane name="TikTok" strategy="Founder-story slideshows" footer={plan.footer} /></div></SafeArea></>;
}

export function InstagramScene({ plan }: { plan: ChannelPlan }) {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig();
  return <><BrandBackground /><SafeArea style={{ display: "flex", flexDirection: "column" }}><Heading name="Instagram" strategy={plan.strategy} /><BrowserCard style={{ marginTop: 45 }}><div style={{ padding: 25, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 15 }}>{plan.examples.map((item, index) => { const enter = spring({ frame: frame - 10 - index * 9, fps, config: { damping: 18 } }); return <div key={item} style={{ minHeight: 174, padding: 19, borderRadius: 18, background: index === 1 ? brand.ink : index === 2 ? brand.orange : "#F2EFE8", color: index === 1 ? brand.cream : brand.ink, transform: `scale(${interpolate(enter, [0, 1], [.82, 1])})`, opacity: enter }}><div style={{ width: 34, height: 7, borderRadius: 6, background: index === 1 ? brand.orange : brand.orange, marginBottom: 49 }} /><div style={{ fontFamily: brand.font, fontWeight: 770, fontSize: 24, lineHeight: 1.08, letterSpacing: -.7 }}>{item}</div></div>; })}</div></BrowserCard><div style={{ marginTop: "auto" }}><CampaignLane name="Instagram" strategy="Product visuals, made for the feed" footer={plan.footer} /></div></SafeArea></>;
}

export function XScene({ plan }: { plan: ChannelPlan }) {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig();
  return <><BrandBackground warm /><SafeArea style={{ display: "flex", flexDirection: "column" }}><Heading name="X" strategy={plan.strategy} /><div style={{ marginTop: 46, display: "flex", flexDirection: "column", gap: 15 }}>{plan.examples.map((post, index) => { const enter = spring({ frame: frame - 9 - index * 16, fps, config: { damping: 18 } }); return <div key={post} style={{ background: brand.surface, border: `2px solid ${brand.line}`, borderRadius: 22, padding: "20px 22px", display: "flex", gap: 15, opacity: enter, transform: `translateY(${(1 - enter) * 42}px)`, boxShadow: "0 10px 25px rgba(24,24,22,.06)" }}><span style={{ width: 39, height: 39, display: "grid", placeItems: "center", flexShrink: 0, background: brand.ink, color: brand.cream, fontFamily: brand.font, borderRadius: 13, fontSize: 24, fontWeight: 800 }}>×</span><div><div style={{ color: brand.ink, fontFamily: brand.font, fontSize: 24, lineHeight: 1.16, fontWeight: 700, letterSpacing: -.6 }}>{post}</div><div style={{ marginTop: 12, color: brand.muted, fontFamily: brand.font, fontSize: 17, fontWeight: 700 }}>BrandForge · building in public</div></div></div>; })}</div><div style={{ marginTop: "auto" }}><CampaignLane name="X" strategy="A daily record of what you’re building" footer={plan.footer} /></div></SafeArea></>;
}
