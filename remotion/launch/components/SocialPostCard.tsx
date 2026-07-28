import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { brand } from "../brand";

export function SocialPostCard({ label, index, color = brand.orangeSoft }: { label: string; index: number; color?: string }) {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig();
  const appear = spring({ frame: frame - index * 10, fps, config: { damping: 18, stiffness: 90 } });
  const y = interpolate(appear, [0, 1], [48, 0]);
  return <div style={{ background: brand.surface, border: `2px solid ${brand.line}`, borderRadius: 22, padding: 20, minHeight: 144, boxShadow: "0 12px 20px rgba(24,24,22,.07)", opacity: appear, transform: `translateY(${y}px)` }}><div style={{ height: 57, borderRadius: 13, background: color, display: "flex", alignItems: "center", padding: "0 14px", fontFamily: brand.font, fontWeight: 800, color: brand.ink, fontSize: 16 }}><span style={{ display: "inline-block", width: 10, height: 10, background: brand.orange, borderRadius: 10, marginRight: 8 }} />{index + 1} / 3</div><div style={{ marginTop: 15, fontFamily: brand.font, color: brand.ink, fontWeight: 750, fontSize: 22, lineHeight: 1.12, letterSpacing: -0.6 }}>{label}</div></div>;
}
