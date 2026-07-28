import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { brand } from "../brand";

export function BrandBackground({ warm = false }: { warm?: boolean }) {
  const frame = useCurrentFrame();
  const drift = interpolate(frame, [0, 810], [0, 75], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ backgroundColor: brand.cream, overflow: "hidden" }}>
      <div style={{ position: "absolute", width: 760, height: 760, borderRadius: "50%", background: warm ? "#FFD5C9" : "#F0E7D8", opacity: 0.72, top: -420 + drift * 0.2, right: -290 - drift * 0.18, filter: "blur(8px)" }} />
      <div style={{ position: "absolute", width: 540, height: 540, borderRadius: "50%", background: "#FFE7DE", opacity: 0.8, bottom: -300, left: -260 + drift * 0.14, filter: "blur(10px)" }} />
      <div style={{ position: "absolute", inset: 0, opacity: 0.28, backgroundImage: "linear-gradient(#dedbd140 1px, transparent 1px), linear-gradient(90deg, #dedbd140 1px, transparent 1px)", backgroundSize: "54px 54px" }} />
    </AbsoluteFill>
  );
}
