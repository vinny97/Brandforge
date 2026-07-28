import type { ReactNode } from "react";
import { brand } from "../brand";

export function BrowserCard({ children, style }: { children: ReactNode; style?: React.CSSProperties }) {
  return <div style={{ background: brand.surface, border: `2px solid ${brand.line}`, borderRadius: 30, overflow: "hidden", boxShadow: "0 26px 50px rgba(24,24,22,.12)", ...style }}><div style={{ height: 43, borderBottom: `2px solid ${brand.line}`, display: "flex", alignItems: "center", padding: "0 18px", gap: 8 }}><i style={{ width: 10, height: 10, borderRadius: 10, background: "#FFB7A4" }} /><i style={{ width: 10, height: 10, borderRadius: 10, background: "#F3D5A0" }} /><i style={{ width: 10, height: 10, borderRadius: 10, background: "#B5DEBE" }} /></div>{children}</div>;
}
