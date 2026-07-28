import type { CSSProperties, ReactNode } from "react";
import { safeArea } from "../brand";

export function SafeArea({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div style={{ position: "absolute", left: safeArea.left, right: safeArea.right, top: safeArea.top, bottom: safeArea.bottom, ...style }}>{children}</div>;
}
