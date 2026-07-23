import { AbsoluteFill, Audio, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { CSSProperties } from "react";
import type { ReelInput } from "../lib/brandforge/video/types";

const safe: CSSProperties = { left: 96, right: 96, top: 180, bottom: 220 };

function Scene({ scene, offset, input, index }: { scene: ReelInput["scenes"][number]; offset: number; input: ReelInput; index: number }) {
  const frame = useCurrentFrame() - offset;
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: input.motionStyle === "playful" ? 10 : 18, mass: 1 } });
  const opacity = interpolate(frame, [0, 10, scene.durationFrames - 10, scene.durationFrames], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const imageScale = interpolate(frame, [0, scene.durationFrames], [1.04, input.motionStyle === "minimal" ? 1.07 : 1.14], { extrapolateRight: "clamp" });
  if (frame < 0 || frame >= scene.durationFrames) return null;
  return <AbsoluteFill style={{ opacity, backgroundColor: input.brand.colours.background, overflow: "hidden" }}>
    {scene.imageUrl && <Img src={scene.imageUrl} style={{ width: "100%", height: "100%", objectFit: "cover", opacity: .52, transform: `scale(${imageScale}) translateX(${index % 2 ? -1 : 1}%)` }}/>}
    <AbsoluteFill style={{ background: `linear-gradient(180deg, transparent 0%, ${input.brand.colours.background}55 45%, ${input.brand.colours.background} 100%)` }}/>
    <div style={{ position: "absolute", width: 420, height: 420, borderRadius: 999, background: input.brand.colours.accent, opacity: input.motionStyle === "minimal" ? .12 : .22, right: -110, top: 150 + index * 35, transform: `scale(${.8 + enter * .2})` }}/>
    <div style={{ position: "absolute", ...safe, display: "flex", flexDirection: "column", justifyContent: "flex-end", transform: `translateY(${(1 - enter) * 64}px)` }}>
      <p style={{ margin: 0, color: input.brand.colours.accent, fontFamily: input.brand.fonts.body, fontWeight: 700, fontSize: 26, letterSpacing: 3, textTransform: "uppercase" }}>{input.brand.name}</p>
      <h1 style={{ margin: "34px 0 0", color: input.brand.colours.foreground, fontFamily: input.brand.fonts.heading, fontSize: scene.headline.length > 48 ? 74 : 94, letterSpacing: -4, lineHeight: .98, maxWidth: 880 }}>{scene.headline}</h1>
      {scene.body && <p style={{ margin: "32px 0 0", color: input.brand.colours.foreground, opacity: .78, fontFamily: input.brand.fonts.body, fontSize: 38, lineHeight: 1.25, maxWidth: 820 }}>{scene.body}</p>}
    </div>
  </AbsoluteFill>;
}

export function BrandForgeReel(input: ReelInput) {
  const offsets = input.scenes.map((_, index) => input.scenes.slice(0, index).reduce((total, scene) => total + scene.durationFrames, 0));
  const scenes = input.scenes.map((scene, index) => <Scene key={`${offsets[index]}-${scene.headline}`} scene={scene} offset={offsets[index]} input={input} index={index}/>);
  const duration = input.scenes.reduce((total, scene) => total + scene.durationFrames, 0);
  const frame = useCurrentFrame();
  const outroStart = Math.max(0, duration - Math.round(input.fps * 1.8));
  const outro = interpolate(frame, [outroStart, outroStart + 12], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return <AbsoluteFill style={{ backgroundColor: input.brand.colours.background }}>
    {scenes}
    {frame >= outroStart && <AbsoluteFill style={{ backgroundColor: input.brand.colours.background, opacity: outro, alignItems: "center", justifyContent: "center", padding: 100 }}>
      {input.brand.logoUrl ? <Img src={input.brand.logoUrl} style={{ maxWidth: 360, maxHeight: 180, objectFit: "contain" }}/> : <p style={{ color: input.brand.colours.foreground, fontFamily: input.brand.fonts.heading, fontSize: 58, fontWeight: 800 }}>{input.brand.name}</p>}
      <p style={{ color: input.brand.colours.accent, fontFamily: input.brand.fonts.body, fontSize: 40, fontWeight: 750, marginTop: 44, textAlign: "center" }}>{input.callToAction}</p>
    </AbsoluteFill>}
    {input.audioUrl && <Audio src={input.audioUrl} volume={input.audioVolume}/>}
  </AbsoluteFill>;
}
