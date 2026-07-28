import { brand } from "../brand";

export function ChannelBadge({ name, compact = false }: { name: string; compact?: boolean }) {
  const symbols: Record<string, string> = { TikTok: "◒", Instagram: "◎", X: "×" };
  return <div style={{ display: "flex", alignItems: "center", gap: compact ? 9 : 13, fontFamily: brand.font, fontWeight: 800, fontSize: compact ? 23 : 30, color: brand.ink }}><span style={{ display: "grid", placeItems: "center", width: compact ? 31 : 42, height: compact ? 31 : 42, borderRadius: 12, background: brand.ink, color: brand.cream, fontSize: compact ? 19 : 26 }}>{symbols[name] ?? "•"}</span>{name}</div>;
}
