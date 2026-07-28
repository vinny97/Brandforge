import { brand } from "../brand";
import { ChannelBadge } from "./ChannelBadge";

export function CampaignLane({ name, strategy, footer, compact = false }: { name: string; strategy: string; footer: string; compact?: boolean }) {
  return <div style={{ border: `2px solid ${brand.line}`, borderRadius: compact ? 22 : 28, background: "rgba(255,255,255,.86)", padding: compact ? 20 : 28, boxShadow: "0 16px 35px rgba(24,24,22,.08)" }}><ChannelBadge name={name} compact={compact} /><div style={{ fontFamily: brand.font, marginTop: compact ? 19 : 25, fontSize: compact ? 29 : 39, lineHeight: 1.06, letterSpacing: -1.4, fontWeight: 750, color: brand.ink }}>{strategy}</div><div style={{ height: 1, background: brand.line, margin: compact ? "18px 0 13px" : "22px 0 17px" }} /><div style={{ fontFamily: brand.font, fontSize: compact ? 16 : 19, fontWeight: 700, color: brand.muted, letterSpacing: 0.1 }}>{footer}</div></div>;
}
