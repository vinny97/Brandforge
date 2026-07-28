import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { brand } from "../brand";
import { BrandBackground } from "../components/BrandBackground";
import { SafeArea } from "../components/SafeArea";

const tasks = ["Draft launch post", "Film product demo", "Plan this week's content", "Reply to comments"];

export function ProblemScene() {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 18, stiffness: 85 } });
  return <><BrandBackground /><SafeArea style={{ display: "flex", flexDirection: "column" }}><div style={{ fontFamily: brand.font, color: brand.orange, fontSize: 24, fontWeight: 850, letterSpacing: 3, textTransform: "uppercase" }}>BrandForge</div><h1 style={{ margin: "34px 0 0", maxWidth: 820, color: brand.ink, fontFamily: brand.font, fontSize: 92, lineHeight: .93, letterSpacing: -5.5, fontWeight: 760, transform: `translateY(${(1 - enter) * 46}px)`, opacity: enter }}>Running a business is hard enough.</h1><p style={{ margin: "35px 0 0", maxWidth: 775, color: brand.muted, fontFamily: brand.font, fontSize: 34, lineHeight: 1.22, fontWeight: 500, opacity: interpolate(frame, [16, 35], [0, 1], { extrapolateRight: "clamp" }) }}>Keeping every social channel active shouldn’t be another job.</p><div style={{ marginTop: "auto", position: "relative", height: 570 }}><div style={{ position: "absolute", left: 6, top: 38, width: 730, height: 430, borderRadius: 30, background: "#EEEAE1", transform: "rotate(-5deg)", border: `2px solid ${brand.line}` }} />{tasks.map((task, index) => { const slide = spring({ frame: frame - 20 - index * 7, fps, config: { damping: 17 } }); return <div key={task} style={{ position: "absolute", left: index % 2 ? 135 : 45, top: index * 105, right: index % 2 ? 0 : 80, padding: "22px 25px", background: brand.surface, border: `2px solid ${brand.line}`, borderRadius: 21, fontFamily: brand.font, fontSize: 24, fontWeight: 720, color: brand.ink, boxShadow: "0 18px 32px rgba(24,24,22,.09)", transform: `translateX(${(1 - slide) * 180}px) rotate(${index % 2 ? 2 : -1}deg)`, opacity: slide }}><span style={{ color: brand.orange, marginRight: 14 }}>○</span>{task}</div>; })}</div></SafeArea></>;
}
