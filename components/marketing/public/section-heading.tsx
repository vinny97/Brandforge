import type { ReactNode } from "react";

export function SectionHeading({
  badge,
  title,
  subtitle,
  align = "center",
  className = "",
}: {
  badge?: string;
  title: ReactNode;
  subtitle?: string;
  align?: "center" | "left";
  className?: string;
}) {
  return (
    <div
      className={`${align === "center" ? "mx-auto text-center" : "text-left"} max-w-3xl ${className}`.trim()}
    >
      {badge ? <span className="pub-badge">{badge}</span> : null}
      <h2 className={`pub-section-title ${badge ? "mt-4" : ""}`}>{title}</h2>
      {subtitle ? <p className={`pub-section-sub ${align === "center" ? "mx-auto" : ""}`}>{subtitle}</p> : null}
    </div>
  );
}
