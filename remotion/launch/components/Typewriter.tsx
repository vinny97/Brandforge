import { interpolate, useCurrentFrame } from "remotion";

export function Typewriter({ text, start = 0, charsPerFrame = 1.05, style }: { text: string; start?: number; charsPerFrame?: number; style?: React.CSSProperties }) {
  const frame = useCurrentFrame();
  const count = Math.floor(interpolate(frame - start, [0, text.length / charsPerFrame], [0, text.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const cursor = frame > start && Math.floor((frame - start) / 9) % 2 === 0;
  return <span style={style}>{text.slice(0, count)}<span style={{ color: "#FF5C35", opacity: cursor ? 1 : 0 }}>|</span></span>;
}
