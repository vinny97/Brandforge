import { brand } from "../brand";
import { FaInstagram, FaTiktok } from "react-icons/fa";
import { FaXTwitter } from "react-icons/fa6";

export function ChannelBadge({ name, compact = false }: { name: string; compact?: boolean }) {
  const Icon = name === "TikTok" ? FaTiktok : name === "Instagram" ? FaInstagram : FaXTwitter;
  return <div style={{ display: "flex", alignItems: "center", gap: compact ? 9 : 13, fontFamily: brand.font, fontWeight: 800, fontSize: compact ? 23 : 30, color: brand.ink }}><span style={{ display: "grid", placeItems: "center", width: compact ? 31 : 42, height: compact ? 31 : 42, borderRadius: 12, background: brand.ink, color: brand.cream }}><Icon size={compact ? 17 : 23} /></span>{name}</div>;
}
