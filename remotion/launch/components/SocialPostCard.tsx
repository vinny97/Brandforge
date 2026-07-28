import { Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { brand } from "../brand";

export function SocialPostCard({ label, index, asset, color = brand.orangeSoft }: { label: string; index: number; asset?: string; color?: string }) {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig();
  const appear = spring({ frame: frame - index * 10, fps, config: { damping: 18, stiffness: 90 } });
  const y = interpolate(appear, [0, 1], [48, 0]);
  return <div style={{ background: brand.surface, border: `2px solid ${brand.line}`, borderRadius: 22, padding: 12, minHeight: 214, boxShadow: "0 12px 20px rgba(24,24,22,.07)", opacity: appear, transform: `translateY(${y}px)` }}>{asset ? <Img src={staticFile(asset)} style={{ display: "block", width: "100%", height: 114, objectFit: "cover", borderRadius: 13 }} /> : <div style={{ height: 76, borderRadius: 13, background: color }} />}<div style={{ marginTop: 13, fontFamily: brand.font, color: brand.ink, fontWeight: 750, fontSize: 20, lineHeight: 1.1, letterSpacing: -0.6 }}>{label}</div></div>;
}
